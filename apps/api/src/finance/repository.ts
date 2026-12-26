import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { createHash } from 'node:crypto';
import type { PoolConnection, RowDataPacket } from 'mysql2/promise';
import { expenseEvidence } from './expense-evidence';
import { vehicleAtBranch } from '../fleet/branch-availability';
import { restrictedExpenseCategories, vehicleExpenseCategories, type branchExpense } from './contracts';
import type { z } from 'zod';
import { Connections } from '../infrastructure/connections';
import type { account, bill, entry, match, newCategory, report, reverse } from './contracts';

type Report = z.infer<typeof report>;
type Entry = z.infer<typeof entry>;
type MovementRow = RowDataPacket & {
  source: string; id: string; recordedOn: string; date: string; branch: string | null; branchName: string | null;
  direction: 'in' | 'out' | 'transfer'; categoryName: string | null; amount: number | string; description: string;
  reference: string; actor: string; category: string | null; account: string | null; polarity: number; revision: number;
  method: string | null; bill: string | null; reverses: string | null; refundReceipt: string | null; relatedId: string | null; vehicle: string | null; accountName: string | null; statementReference: string | null; reconciledOn: string | null;
};
type Database = Pick<PoolConnection, 'execute'>;
const pageSize = 30;
const localToday = () => new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Colombo', year: 'numeric', month: '2-digit', day: '2-digit' }).format();
const hash = (value: unknown) => createHash('sha256').update(JSON.stringify(value)).digest('hex');

const movementFields = `m.source,m.source_id AS id,DATE_FORMAT(m.entry_date,'%Y-%m-%d') AS recordedOn,
  DATE_FORMAT(m.effective_date,'%Y-%m-%d') AS date,m.branch_id AS branch,b.name AS branchName,m.direction,m.category,
  c.name AS categoryName,m.amount_cents AS amount,m.description,m.reference,m.method,s.display_name AS actor,
  m.account_id AS account,a.name AS accountName,m.polarity,m.settled,m.statement_reference AS statementReference,
  DATE_FORMAT(m.reconciled_on,'%Y-%m-%d') AS reconciledOn,m.revision,m.matched,m.bill_id AS bill,m.reverses_id AS reverses,m.reversed,
  CAST(m.refund_receipt AS CHAR) AS refundReceipt,m.related_id AS relatedId,COALESCE(m.vehicle_id,manual_entry.expense_vehicle_id) AS vehicle,
  m.manual_receipt IS NOT NULL OR m.receipt_expense IS NOT NULL OR fuel.receipt_jpeg IS NOT NULL OR maintenance.receipt_jpeg IS NOT NULL AS hasReceipt`;
const movementJoins = `FROM finance_movements m LEFT JOIN branches b ON b.id=m.branch_id
  LEFT JOIN finance_categories c ON c.code=m.category LEFT JOIN finance_accounts a ON a.id=m.account_id
  JOIN staff_accounts s ON s.id=m.actor
  LEFT JOIN finance_entries manual_entry ON BINARY m.source='manual' AND manual_entry.id=BINARY m.source_id
  LEFT JOIN fleet_fuel fuel ON BINARY m.source='fuel' AND fuel.id=BINARY m.source_id
  LEFT JOIN fleet_maintenance maintenance ON BINARY m.source='maintenance' AND maintenance.id=BINARY m.source_id`;
const outstanding = `SELECT CAST(r.id AS CHAR) AS id,r.full_name AS name,r.branch_id AS branch,b.name AS branchName,
    CAST(JSON_UNQUOTE(JSON_EXTRACT(r.application,'$.pricing.total')) AS DECIMAL(16,2))*100 AS total,
    COALESCE(pay.paid,0) AS paid
  FROM learner_registrations r JOIN branches b ON b.id=r.branch_id
  LEFT JOIN (SELECT registration_id,SUM(amount_cents) AS paid FROM learner_payments GROUP BY registration_id) pay ON pay.registration_id=r.id
  WHERE JSON_EXTRACT(r.application,'$.pricing.total') IS NOT NULL`;

function filters(query: Report) {
  const conditions = ['m.effective_date BETWEEN ? AND ?'];
  const values: (string | number)[] = [query.from, query.to];
  if (query.branch === 'central') conditions.push('m.branch_id IS NULL');
  else if (query.branch) { conditions.push('m.branch_id=?'); values.push(query.branch); }
  if (query.source) { conditions.push('m.source=?'); values.push(query.source); }
  if (query.direction) { conditions.push('m.direction=?'); values.push(query.direction); }
  if (query.account) { conditions.push('m.account_id=?'); values.push(query.account); }
  if (query.q) {
    conditions.push('(LOCATE(?,m.description)>0 OR LOCATE(?,m.reference)>0 OR m.source_id=?)');
    values.push(query.q, query.q, query.q);
  }
  const statuses = { pending: 'm.settled=0', settled: 'm.settled=1', unassigned: 'm.account_id IS NULL',
    unreconciled: 'm.account_id IS NOT NULL AND m.reconciled_on IS NULL', reconciled: 'm.reconciled_on IS NOT NULL' };
  if (query.status) conditions.push(statuses[query.status]);
  return { where: `WHERE ${conditions.join(' AND ')}`, values };
}

function normalize(rows: MovementRow[]) {
  return rows.map((row) => ({ ...row, amount: Number(row.amount), settled: Boolean(row.settled), hasReceipt: Boolean(row.hasReceipt), reversed: Boolean(row.reversed), matched: Boolean(row.matched) }));
}

@Injectable()
export class FinanceRepository {
  constructor(private readonly connections: Connections) {}

  async settings() {
    const [branches, categories, accounts] = await Promise.all([
      this.connections.mysql.execute<RowDataPacket[]>('SELECT id,name FROM branches ORDER BY name'),
      this.connections.mysql.execute<RowDataPacket[]>('SELECT code,name,direction FROM finance_categories ORDER BY direction,name'),
      this.connections.mysql.execute<RowDataPacket[]>(`SELECT a.id,a.name,a.kind,a.branch_id AS branch,b.name AS branchName,
        DATE_FORMAT(a.opened_on,'%Y-%m-%d') AS openedOn,a.opening_cents AS opening,
        a.opening_cents+COALESCE(SUM(IF(m.effective_date>=a.opened_on AND m.effective_date<=?,m.polarity*CAST(m.amount_cents AS SIGNED),0)),0) AS balance,
        SUM(IF(m.source IS NOT NULL AND m.reconciled_on IS NULL,1,0)) AS unmatched
        FROM finance_accounts a LEFT JOIN branches b ON b.id=a.branch_id LEFT JOIN finance_movements m ON m.account_id=a.id
        GROUP BY a.id,b.name ORDER BY a.name`, [localToday()]),
    ]);
    return { branches: branches[0], categories: categories[0], accounts: accounts[0].map((row) => ({
      ...row, opening: Number(row.opening), balance: Number(row.balance), unmatched: Number(row.unmatched),
    })) };
  }

  async ledger(query: Report, download = false) {
    const { where, values } = filters(query);
    const db = this.connections.mysql;
    const limit = download ? 20001 : pageSize + 1;
    const offset = download ? 0 : (query.page - 1) * pageSize;
    const movementQuery = db.execute<MovementRow[]>(`SELECT ${movementFields} ${movementJoins} ${where}
      ORDER BY m.effective_date DESC,m.source,m.source_id DESC LIMIT ? OFFSET ?`, [...values, limit, offset]);
    if (download) {
      const [rows] = await movementQuery;
      if (rows.length === limit) throw new BadRequestException('Narrow the date range or filters before exporting.');
      return { items: normalize(rows), hasMore: false, daily: [], categories: [] };
    }
    const [[rows], [daily], [categories]] = await Promise.all([
      movementQuery,
      db.execute<RowDataPacket[]>(`SELECT DATE_FORMAT(m.effective_date,'%Y-%m-%d') AS date,
        SUM(IF(m.direction='in' AND m.settled,m.amount_cents,0)) AS incoming,
        SUM(IF(m.direction='out' AND m.settled,m.amount_cents,0)) AS outgoing,
        SUM(IF(NOT m.settled,m.amount_cents,0)) AS pending,
        SUM(IF(m.settled AND m.account_id IS NULL,m.amount_cents,0)) AS unassigned
        FROM finance_movements m ${where} GROUP BY m.effective_date ORDER BY m.effective_date`, values),
      db.execute<RowDataPacket[]>(`SELECT m.category,c.name,m.direction,SUM(m.amount_cents) AS amount
        FROM finance_movements m LEFT JOIN finance_categories c ON c.code=m.category ${where}
        AND m.settled AND m.category IS NOT NULL GROUP BY m.category,c.name,m.direction ORDER BY amount DESC`, values),
    ]);
    return { items: normalize(rows.slice(0,pageSize)), hasMore: rows.length > pageSize,
      daily: daily.map(({ date, incoming, outgoing, pending, unassigned }) => ({ date, incoming: Number(incoming), outgoing: Number(outgoing), pending: Number(pending), unassigned: Number(unassigned) })),
      categories: categories.map(({ category, name, direction, amount }) => ({ category, name, direction, amount: Number(amount) })) };
  }

  async liabilities(branch?: string) {
    const db = this.connections.mysql;
    const billBranch = branch === 'central' ? 'AND v.branch_id IS NULL' : branch ? 'AND v.branch_id=?' : '';
    const receivableBranch = branch === 'central' ? 'AND 1=0' : branch ? 'AND branch=?' : '';
    const values = branch && branch !== 'central' ? [branch] : [];
    const [[bills], [payableTotals], [receivables], [receiveTotals], [audit]] = await Promise.all([
      db.execute<RowDataPacket[]>(`SELECT v.id,v.supplier,v.invoice,v.description,v.category,v.branch_id AS branch,b.name AS branchName,
        DATE_FORMAT(v.due_on,'%Y-%m-%d') AS dueOn,DATE_FORMAT(v.issued_on,'%Y-%m-%d') AS issuedOn,
        v.amount_cents AS amount,v.paid_cents AS paid,v.balance_cents AS balance,v.voided_at IS NOT NULL AS voided
        FROM finance_bill_balances v LEFT JOIN branches b ON b.id=v.branch_id WHERE 1=1 ${billBranch}
        ORDER BY v.voided_at IS NOT NULL,v.balance_cents>0 DESC,v.due_on,v.id LIMIT 150`, values),
      db.execute<RowDataPacket[]>(`SELECT COALESCE(SUM(v.balance_cents),0) AS payable,
        COALESCE(SUM(IF(v.due_on<? ,v.balance_cents,0)),0) AS overdue FROM finance_bill_balances v
        WHERE v.voided_at IS NULL ${billBranch}`, [localToday(), ...values]),
      db.execute<RowDataPacket[]>(`SELECT *,total-paid AS balance FROM (${outstanding}) balances WHERE total>paid ${receivableBranch} ORDER BY balance DESC,id LIMIT 150`, values),
      db.execute<RowDataPacket[]>(`SELECT COALESCE(SUM(total-paid),0) AS receivable FROM (${outstanding}) balances
        WHERE total>paid ${receivableBranch}`, values),
      db.execute<RowDataPacket[]>(`SELECT CAST(f.id AS CHAR) AS id,f.action,f.source,f.source_id AS target,s.display_name AS actor,
        DATE_FORMAT(f.occurred_at,'%Y-%m-%dT%H:%i:%sZ') AS at FROM finance_audit f
        JOIN staff_accounts s ON s.id=f.actor_id ORDER BY f.id DESC LIMIT 100`),
    ]);
    return { bills: bills.map((row) => ({ ...row, amount: Number(row.amount), paid: Number(row.paid), balance: Number(row.balance), voided: Boolean(row.voided) })),
      receivables: receivables.map((row) => ({ ...row, total: Number(row.total), paid: Number(row.paid), balance: Number(row.balance) })),
      payable: Number(payableTotals[0].payable), overdue: Number(payableTotals[0].overdue), receivable: Number(receiveTotals[0].receivable), audit };
  }

  async addAccount(input: z.infer<typeof account>, actor: string) {
    this.past(input.openedOn);
    await this.transaction(async (db) => {
      await this.branch(db,input.branch);
      await db.execute('INSERT INTO finance_accounts (id,name,kind,branch_id,opened_on,opening_cents,created_by) VALUES (?,?,?,?,?,?,?)',
        [input.id,input.name,input.kind,input.branch,input.openedOn,input.opening,actor]);
      await this.audit(db,actor,'account.created','account',input.id);
    });
  }

  async addCategory(input: z.infer<typeof newCategory>, actor: string) {
    await this.transaction(async (db) => {
      await db.execute('INSERT INTO finance_categories (code,name,direction) VALUES (?,?,?)',[input.code,input.name,input.direction]);
      await this.audit(db,actor,'category.created','category',input.code);
    });
  }

  async addBill(input: z.infer<typeof bill>, actor: string) {
    this.past(input.issuedOn);
    await this.transaction(async (db) => {
      await this.branch(db,input.branch);
      await this.category(db,input.category,'out');
      await db.execute(`INSERT INTO finance_bills (id,branch_id,category,supplier,invoice,description,issued_on,due_on,amount_cents,created_by)
        VALUES (?,?,?,?,?,?,?,?,?,?)`,[input.id,input.branch,input.category,input.supplier,input.invoice,input.description,input.issuedOn,input.dueOn,input.amount,actor]);
      await this.audit(db,actor,'bill.created','bill',input.id);
    });
  }

  async voidBill(id: string, actor: string) {
    await this.transaction(async (db) => {
      const row = await this.lockBill(db,id);
      if (row.voided_at) return;
      const [[{ count }]] = await db.execute<RowDataPacket[]>('SELECT COUNT(*) AS count FROM finance_entries WHERE bill_id=?',[id]);
      if (Number(count)>0) throw new ConflictException('This supplier bill has payment history.');
      await db.execute('UPDATE finance_bills SET voided_at=UTC_TIMESTAMP() WHERE id=?',[id]);
      await this.audit(db,actor,'bill.voided','bill',id);
    });
  }

  async branchExpenseOptions(branch:string) {
    const [[accounts],[categories],[vehicles]] = await Promise.all([
      this.connections.mysql.execute<RowDataPacket[]>(
        "SELECT id,name FROM finance_accounts WHERE branch_id=? AND kind IN ('cash','bank') AND opened_on<=? ORDER BY name",[branch,localToday()]),
      this.connections.mysql.query<(RowDataPacket & {code:string})[]>("SELECT code,name FROM finance_categories WHERE direction='out' ORDER BY name"),
      this.connections.mysql.execute<RowDataPacket[]>(`SELECT v.id,v.registration_plate AS plate FROM fleet_vehicles v
        WHERE v.archived_at IS NULL AND ${vehicleAtBranch('v','?')} ORDER BY v.registration_plate`,[branch]),
    ]);
    return {accounts,categories:categories.filter(item=>!restrictedExpenseCategories.includes(item.code)).map(item=>({
      ...item,requiresVehicle:vehicleExpenseCategories.includes(item.code),
    })),vehicles};
  }

  async recordBranchExpense(branch:string,input:z.infer<typeof branchExpense>,actor:string) {
    const {vehicle,...expense} = input;
    return this.record({...expense,branch,direction:'out',destination:null,bill:null,refundReceipt:null},actor,{vehicle});
  }

  async record(input: Entry, actor: string, branchExpense?:{vehicle:string|null}) {
    this.past(input.date);
    const digest = hash({ ...input, actor, ...(branchExpense && {vehicle:branchExpense.vehicle}) });
    const jpeg = input.receipt ? await expenseEvidence(input.receipt) : null;
    await this.transaction(async (db) => {
      if (await this.requestReuse(db,input.id,digest)) return;
      await this.branch(db,input.branch);
      await this.cashAccount(db,input.account,input.date,input.branch,input.direction==='transfer');
      if (branchExpense) {
        const [[account]] = await db.execute<RowDataPacket[]>(
          "SELECT id FROM finance_accounts WHERE id=? AND branch_id=? AND kind IN ('cash','bank') LOCK IN SHARE MODE",[input.account,input.branch]);
        if (!account || !jpeg) throw new BadRequestException('Choose a branch account and attach receipt evidence.');
        if (branchExpense.vehicle) {
          const [[vehicle]]=await db.execute<RowDataPacket[]>(`SELECT v.id FROM fleet_vehicles v
            WHERE v.id=? AND v.archived_at IS NULL AND ${vehicleAtBranch('v','?')} LOCK IN SHARE MODE`,[branchExpense.vehicle,input.branch]);
          if (!vehicle) throw new BadRequestException('Select a vehicle available at this branch.');
        }
      }
      if (input.destination) await this.cashAccount(db,input.destination,input.date,null,true);
      if (input.category) await this.category(db,input.category,input.direction);
      if (input.bill) {
        const supplierBill = await this.lockBill(db,input.bill);
        const [[balance]] = await db.execute<RowDataPacket[]>('SELECT balance_cents FROM finance_bill_balances WHERE id=?',[input.bill]);
        if (supplierBill.voided_at || input.category!==supplierBill.category || input.branch!==supplierBill.branch_id || input.amount>Number(balance.balance_cents)
          || input.date<supplierBill.issuedOn) throw new ConflictException('Review the supplier bill and outstanding balance before recording payment.');
      }
      if (input.refundReceipt) {
        const [[receipt]] = await db.execute<RowDataPacket[]>(`SELECT p.amount_cents,r.branch_id,DATE_FORMAT(DATE_ADD(p.recorded_at,INTERVAL 330 MINUTE),'%Y-%m-%d') AS paid_on
          FROM learner_payments p JOIN learner_registrations r ON r.id=p.registration_id WHERE p.receipt_number=? FOR UPDATE`,[input.refundReceipt]);
        const [[refunds]] = await db.execute<RowDataPacket[]>(`SELECT COALESCE(SUM(IF(direction='out',amount_cents,-CAST(amount_cents AS SIGNED))),0) AS refunded
          FROM finance_entries WHERE refund_receipt=?`,[input.refundReceipt]);
        if (!receipt || receipt.branch_id!==input.branch || input.date<receipt.paid_on || input.amount+Number(refunds.refunded)>Number(receipt.amount_cents)) {
          throw new ConflictException('The refund exceeds the receipt balance or belongs to another branch.');
        }
      }
      await db.execute(`INSERT INTO finance_entries (id,entry_date,branch_id,direction,category,account_id,destination_id,amount_cents,
        description,reference,counterparty,receipt_jpeg,request_hash,bill_id,refund_receipt,created_by,expense_vehicle_id,created_at)
        VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,UTC_TIMESTAMP())`,[input.id,input.date,input.branch,input.direction,input.category,input.account,input.destination,
        input.amount,input.description,input.reference,input.counterparty,jpeg,digest,input.bill,input.refundReceipt,actor,branchExpense?.vehicle ?? null]);
      await this.audit(db,actor,'entry.recorded','manual',input.id);
    });
  }

  async reverse(id: string, input: z.infer<typeof reverse>, actor: string) {
    this.past(input.date);
    const digest = hash({ ...input, id, actor });
    await this.transaction(async (db) => {
      if (await this.requestReuse(db,input.id,digest)) return;
      const [[row]] = await db.execute<RowDataPacket[]>(`SELECT *,DATE_FORMAT(entry_date,'%Y-%m-%d') AS date FROM finance_entries WHERE id=? FOR UPDATE`,[id]);
      if (!row) throw new NotFoundException('Finance entry not found.');
      if (row.reverses_id || input.date<row.date) throw new ConflictException('Use a reversal date on or after the original transaction.');
      if (row.bill_id) await this.lockBill(db,row.bill_id);
      if (row.refund_receipt) await db.execute('SELECT receipt_number FROM learner_payments WHERE receipt_number=? FOR UPDATE',[row.refund_receipt]);
      const direction = row.direction==='transfer' ? 'transfer' : row.direction==='in' ? 'out' : 'in';
      const account = direction==='transfer' ? row.destination_id : row.account_id;
      const destination = direction==='transfer' ? row.account_id : null;
      await db.execute(`INSERT INTO finance_entries (id,entry_date,branch_id,direction,category,account_id,destination_id,
        amount_cents,description,reference,counterparty,request_hash,bill_id,reverses_id,refund_receipt,created_by,created_at)
        VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,UTC_TIMESTAMP())`,[input.id,input.date,row.branch_id,direction,row.category,account,destination,
        row.amount_cents,'Reversal · '+input.reason,row.reference,row.counterparty,digest,row.bill_id,id,row.refund_receipt,actor]);
      await this.audit(db,actor,'entry.reversed','manual',id);
    });
  }

  async reconcile(source: string, id: string, input: z.infer<typeof match>, actor: string) {
    this.past(input.settledOn);
    if (input.reconciledOn) this.past(input.reconciledOn);
    await this.transaction(async (db) => {
      if (source==='handover') await db.execute('SELECT id FROM vehicle_handover_expenses WHERE id=? FOR UPDATE',[id]);
      const row = await this.movement(db,source,id);
      if (row.revision !== input.revision || Number(row.amount_cents)!==input.amount) {
        throw new ConflictException('The ledger entry changed. Reload the transaction.');
      }
      if ((source==='manual' && row.account_id!==input.account) || ((source==='manual' || row.received) && input.settledOn!==row.recordedOn)) {
        throw new ConflictException('Use the original account and date for this transaction.');
      }
      await this.cashAccount(db,input.account,input.settledOn,row.branch_id,source==='manual');
      if (input.revision>0) {
        const [result] = await db.execute('UPDATE finance_matches SET account_id=?,settled_on=?,statement_reference=?,reconciled_on=?,active=TRUE,revision=revision+1,updated_by=? WHERE source=? AND source_id=? AND revision=?',
          [input.account,input.settledOn,input.statementReference,input.reconciledOn,actor,source,id,input.revision]);
        if (!(result as {affectedRows:number}).affectedRows) throw new ConflictException('The reconciliation changed. Reload the transaction.');
      } else {
        await db.execute(`INSERT INTO finance_matches (source,source_id,account_id,settled_on,amount_cents,statement_reference,reconciled_on,updated_by)
          VALUES (?,?,?,?,?,?,?,?)`,[source,id,input.account,input.settledOn,input.amount,input.statementReference,input.reconciledOn,actor]);
      }
      await this.audit(db,actor,input.reconciledOn?'entry.reconciled':'entry.confirmed',source,id);
    });
  }

  async removeMatch(source: string, id: string, revision: number, actor: string) {
    await this.transaction(async (db) => {
      if (source==='handover') await db.execute('SELECT id FROM vehicle_handover_expenses WHERE id=? FOR UPDATE',[id]);
      const [result] = await db.execute(`UPDATE finance_matches SET active=FALSE,statement_reference=NULL,
        reconciled_on=NULL,revision=revision+1,updated_by=? WHERE source=? AND source_id=? AND revision=? AND active`,[actor,source,id,revision]);
      if (!(result as { affectedRows:number }).affectedRows) throw new ConflictException('The reconciliation changed. Reload the transaction.');
      await this.audit(db,actor,'match.removed',source,id);
    });
  }

  async receipt(source: string,id: string) {
    const [[row]] = await this.connections.mysql.execute<(RowDataPacket & { jpeg: Buffer })[]>(`SELECT COALESCE(e.receipt_jpeg,h.receipt_jpeg,fuel.receipt_jpeg,maintenance.receipt_jpeg) AS jpeg
      FROM finance_movements m LEFT JOIN finance_entries e ON e.id=m.manual_receipt
      LEFT JOIN vehicle_handover_expenses h ON h.id=m.receipt_expense
      LEFT JOIN fleet_fuel fuel ON BINARY m.source='fuel' AND fuel.id=BINARY m.source_id
      LEFT JOIN fleet_maintenance maintenance ON BINARY m.source='maintenance' AND maintenance.id=BINARY m.source_id WHERE BINARY m.source=? AND BINARY m.source_id=?`,[source,id]);
    if (!row?.jpeg) throw new NotFoundException('Receipt is unavailable.');
    return { jpeg: row.jpeg.toString('base64') };
  }

  private async movement(db: Database, source: string, id: string) {
    const [[row]] = await db.execute<RowDataPacket[]>(`SELECT m.*,DATE_FORMAT(m.entry_date,'%Y-%m-%d') AS recordedOn,o.received
      FROM finance_movements m LEFT JOIN finance_operational_movements o ON o.source=m.source AND o.source_id=m.source_id
      WHERE m.source=? AND m.source_id=?`,[source,id]);
    if (!row) throw new NotFoundException('Finance entry not found.');
    return row;
  }

  private async requestReuse(db: Database,id:string,digest:string) {
    const [[row]] = await db.execute<RowDataPacket[]>('SELECT request_hash FROM finance_entries WHERE id=? FOR UPDATE',[id]);
    if (!row) return false;
    if (row.request_hash!==digest) throw new ConflictException('This transaction submission was already used.');
    return true;
  }

  private async lockBill(db: Database,id:string) {
    const [[row]] = await db.execute<RowDataPacket[]>("SELECT *,DATE_FORMAT(issued_on,'%Y-%m-%d') AS issuedOn FROM finance_bills WHERE id=? FOR UPDATE",[id]);
    if (!row) throw new NotFoundException('Supplier bill not found.');
    return row;
  }

  private async cashAccount(db: Database,id:string,date:string,branch:string|null,allowAnyBranch:boolean) {
    const [[row]] = await db.execute<RowDataPacket[]>("SELECT branch_id,DATE_FORMAT(opened_on,'%Y-%m-%d') AS openedOn FROM finance_accounts WHERE id=?",[id]);
    if (!row || date<row.openedOn || (!allowAnyBranch && row.branch_id && branch!==row.branch_id)) {
      throw new BadRequestException('Choose an account open on the transaction date and available to the branch.');
    }
  }

  private async branch(db: Database,id:string|null) {
    if (id && !(await db.execute<RowDataPacket[]>('SELECT id FROM branches WHERE id=?',[id]))[0].length) throw new BadRequestException('Branch not found.');
  }

  private async category(db: Database,code:string,direction:string) {
    const [[row]] = await db.execute<RowDataPacket[]>('SELECT direction FROM finance_categories WHERE code=?',[code]);
    if (row?.direction!==direction) throw new BadRequestException('Choose a category that matches the transaction direction.');
  }

  private past(date:string) {
    if (date>localToday() || date<'2000-01-01') throw new BadRequestException('Choose a transaction date on or before today.');
  }

  private audit(db: Database,actor:string,action:string,source:string,id:string) {
    return db.execute('INSERT INTO finance_audit (actor_id,action,source,source_id,occurred_at) VALUES (?,?,?,?,UTC_TIMESTAMP())',[actor,action,source,id]);
  }

  private async transaction(work:(db:PoolConnection)=>Promise<void>) {
    const db = await this.connections.mysql.getConnection();
    try {
      await db.beginTransaction();
      await work(db);
      await db.commit();
    } catch (error) {
      await db.rollback();
      if (['ER_DUP_ENTRY','ER_LOCK_DEADLOCK','ER_LOCK_WAIT_TIMEOUT'].includes((error as {code?:string})?.code ?? '')) {
        throw new ConflictException('A matching finance record exists or changed. Reload and try again.');
      }
      throw error;
    } finally {
      db.release();
    }
  }
}
