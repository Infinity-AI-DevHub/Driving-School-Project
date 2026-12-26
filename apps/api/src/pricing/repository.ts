import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import type { PoolConnection, ResultSetHeader, RowDataPacket } from 'mysql2/promise';
import { Connections } from '../infrastructure/connections';
import type { z } from 'zod';
import type { branchPackageInput, ClassInput, HourlyInput, PackageInput, PricingSnapshot } from './contracts';

type ClassRow = RowDataPacket & ClassInput & { code: string };
type HourlyRow = RowDataPacket & HourlyInput & { id: string; branchOverride?:number };
type PackageRow = RowDataPacket & Omit<PackageInput,'discountPercent'> & { id: string; discountPercent:string|null; branchOverride:number };

const packageQuery = `SELECT p.id,p.label,p.lesson_plan AS lessons,p.active,p.revision,
  COALESCE(o.training_charge,p.training_charge) AS trainingCharge,
  COALESCE(o.government_charge,p.government_charge) AS governmentCharge,
  COALESCE(o.discount,p.discount) AS discount,
  IF(o.package_id IS NULL,p.discount_percent,o.discount_percent) AS discountPercent,
  o.package_id IS NOT NULL AS branchOverride
  FROM pricing_training_packages p LEFT JOIN pricing_branch_packages o ON o.package_id=p.id AND o.branch_id=?`;

function packageView(row: PackageRow, vehicleClasses: ClassRow[]) {
  const classes = new Map(vehicleClasses.map((item) => [item.code, item]));
  const lessons = typeof row.lessons === 'string' ? JSON.parse(row.lessons) as PackageInput['lessons'] : row.lessons;
  const discountPercent = row.discountPercent == null ? null : Number(row.discountPercent);
  return {
    ...row,
    lessons,
    discountPercent,
    discount: discountPercent === null ? row.discount : Math.round(row.trainingCharge * Math.round(discountPercent*100)/10_000),
    branchOverride:Boolean(row.branchOverride),
    active: Boolean(row.active),
    available: Boolean(row.active) && lessons.every(({ code }) => Boolean(classes.get(code)?.active)),
  };
}

@Injectable()
export class PricingRepository {
  constructor(private readonly connections: Connections) {}

  async catalog(admin: boolean, branch?: string) {
    const [[vehicleClasses], [packages], [hourly]] = await Promise.all([
      this.connections.mysql.query<ClassRow[]>('SELECT code, label, active FROM pricing_vehicle_classes ORDER BY code'),
      this.connections.mysql.execute<PackageRow[]>(`${packageQuery} ORDER BY p.id`,[branch ?? null]),
      this.connections.mysql.execute<HourlyRow[]>(`SELECT p.id,p.label,p.active,COALESCE(o.hourly_charge,p.hourly_charge) AS hourlyCharge,
        o.rate_id IS NOT NULL AS branchOverride FROM pricing_hourly_rates p
        LEFT JOIN pricing_branch_hourly o ON o.rate_id=p.id AND o.branch_id=? ORDER BY p.id`,[branch ?? null]),
    ]);
    return {
      vehicleClasses: vehicleClasses.filter(({ active }) => admin || active).map((row) => ({ ...row, active: Boolean(row.active) })),
      packages: packages.map((row) => packageView(row, vehicleClasses)).filter(({ available }) => admin || available),
      hourly: hourly.filter(({ active }) => admin || active).map((row) => ({ ...row, active: Boolean(row.active),branchOverride:Boolean(row.branchOverride) })),
    };
  }

  async assertActiveClass(code: string) {
    const [rows] = await this.connections.mysql.execute<ClassRow[]>(
      'SELECT code FROM pricing_vehicle_classes WHERE code = ? AND active = TRUE', [code],
    );
    if (rows[0]?.code !== code) throw new BadRequestException('Select an active vehicle class');
  }

  async quote(id:string,revision:number,discountRequested:boolean,branch?:string,db?:PoolConnection):Promise<PricingSnapshot> {
    const source = db ?? this.connections.mysql;
    const lock = db ? ' LOCK IN SHARE MODE' : '';
    const [[rows],[classes]] = await Promise.all([
      source.execute<PackageRow[]>(`${packageQuery} WHERE p.id=?${lock}`,[branch ?? null,id]),
      source.query<ClassRow[]>(`SELECT code, label, active FROM pricing_vehicle_classes${lock}`),
    ]);
    const row = rows[0] && packageView(rows[0],classes);
    if (!row || !row.available || row.revision !== revision) {
      throw new ConflictException('This package has changed. Reopen the application and review the current prices.');
    }
    if (discountRequested && row.discount === 0) throw new BadRequestException('This package has no listed discount');
    const discount = discountRequested ? row.discount : 0;
    const labels = new Map(classes.map(({ code, label }) => [code, label]));
    return {
      packageId: id, revision, label: row.label,
      lessons: row.lessons.map((item) => ({ ...item, label: labels.get(item.code) ?? item.code })),
      trainingCharge: row.trainingCharge, governmentCharge: row.governmentCharge,
      discount, ...(discountRequested && row.discountPercent !== null && { discountPercent:row.discountPercent }), total: row.trainingCharge + row.governmentCharge - discount,
    };
  }

  async saveClass(code: string, input: ClassInput, actor: string) {
    await this.change(actor, 'pricing.class.saved', code, async (db) => {
      await db.execute(
        `INSERT INTO pricing_vehicle_classes (code, label, active) VALUES (?, ?, ?) AS incoming
         ON DUPLICATE KEY UPDATE label = incoming.label, active = incoming.active`, [code, input.label, input.active],
      );
    });
  }

  async saveHourly(id: string, input: HourlyInput, actor: string) {
    await this.change(actor, 'pricing.hourly.saved', id, async (db) => {
      await db.execute(
        `INSERT INTO pricing_hourly_rates (id, label, hourly_charge, active) VALUES (?, ?, ?, ?) AS incoming
         ON DUPLICATE KEY UPDATE label = incoming.label, hourly_charge = incoming.hourly_charge, active = incoming.active`,
        [id, input.label, input.hourlyCharge, input.active],
      );
    });
  }

  async savePackage(id: string, input: PackageInput, actor: string) {
    await this.change(actor, 'pricing.package.saved', id, async (db) => {
      const [classes] = await db.query<ClassRow[]>('SELECT code FROM pricing_vehicle_classes');
      const known = new Set(classes.map(({ code }) => code));
      if (input.lessons.some(({ code }) => !known.has(code))) throw new BadRequestException('Select registered vehicle classes');
      const values = [input.label, JSON.stringify(input.lessons), input.trainingCharge, input.governmentCharge, input.discount,input.discountPercent ?? null, input.active];
      if (input.revision) {
        const [result] = await db.execute<ResultSetHeader>(
          `UPDATE pricing_training_packages SET label = ?, lesson_plan = ?, training_charge = ?, government_charge = ?,
           discount = ?, discount_percent=?, active = ?, revision = revision + 1 WHERE id = ? AND revision = ?`, [...values, id, input.revision],
        );
        if (result.affectedRows !== 1) throw new ConflictException('This package has changed. Reload the catalogue before editing.');
      } else {
        try {
          await db.execute(
            `INSERT INTO pricing_training_packages (id, label, lesson_plan, training_charge, government_charge, discount, discount_percent, active)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?)`, [id, ...values],
          );
        } catch (error) {
          if ((error as { code?: string } | null)?.code === 'ER_DUP_ENTRY') throw new ConflictException('This package already exists');
          throw error;
        }
      }
    });
  }

  async assertBranch(branch:string) {
    const [[row]] = await this.connections.mysql.execute<RowDataPacket[]>('SELECT id FROM branches WHERE id=?',[branch]);
    if (!row) throw new NotFoundException('Branch not found.');
  }

  async saveBranchPackage(branch:string,id:string,{price,revision}:z.infer<typeof branchPackageInput>,actor:string) {
    await this.assertBranch(branch);
    await this.change(actor,'pricing.branch.package',id,async (db) => {
      // A shared revision invalidates any registration form that could have loaded the previous price.
      const [result] = await db.execute<ResultSetHeader>(
        'UPDATE pricing_training_packages SET revision=revision+1 WHERE id=? AND revision=?',[id,revision]);
      if (result.affectedRows!==1) throw new ConflictException('This package has changed. Reload the catalogue before editing.');
      if (!price) {
        await db.execute('DELETE FROM pricing_branch_packages WHERE branch_id=? AND package_id=?',[branch,id]);
        return;
      }
      await db.execute(`INSERT INTO pricing_branch_packages
        (branch_id,package_id,training_charge,government_charge,discount,discount_percent)
        VALUES (?,?,?,?,?,?) AS incoming ON DUPLICATE KEY UPDATE training_charge=incoming.training_charge,
        government_charge=incoming.government_charge,discount=incoming.discount,discount_percent=incoming.discount_percent`,
        [branch,id,price.trainingCharge,price.governmentCharge,price.discount,price.discountPercent ?? null]);
    },branch);
  }

  async saveBranchHourly(branch:string,id:string,hourlyCharge:number|null,actor:string) {
    await this.assertBranch(branch);
    await this.change(actor,'pricing.branch.hourly',id,async (db) => {
      const [[rate]] = await db.execute<RowDataPacket[]>('SELECT id FROM pricing_hourly_rates WHERE id=? FOR SHARE',[id]);
      if (!rate) throw new NotFoundException('Hourly rate not found.');
      if (hourlyCharge === null) {
        await db.execute('DELETE FROM pricing_branch_hourly WHERE branch_id=? AND rate_id=?',[branch,id]);
        return;
      }
      await db.execute(`INSERT INTO pricing_branch_hourly (branch_id,rate_id,hourly_charge) VALUES (?,?,?) AS incoming
        ON DUPLICATE KEY UPDATE hourly_charge=incoming.hourly_charge`,[branch,id,hourlyCharge]);
    },branch);
  }

  private async change(actor: string, action: string, target: string, work: (db: PoolConnection) => Promise<void>, branch?:string) {
    const db = await this.connections.mysql.getConnection();
    try {
      await db.beginTransaction();
      await work(db);
      await db.execute(
        'INSERT INTO staff_audit (actor_id, action, target_id, occurred_at, details) VALUES (?, ?, ?, UTC_TIMESTAMP(),?)',
        [actor, action, target,branch ? JSON.stringify({ branch }) : null],
      );
      await db.commit();
    } catch (error) {
      await db.rollback();
      throw error;
    } finally {
      db.release();
    }
  }
}
