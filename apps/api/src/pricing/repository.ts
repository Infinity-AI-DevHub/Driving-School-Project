import { BadRequestException, ConflictException, Injectable } from '@nestjs/common';
import type { PoolConnection, ResultSetHeader, RowDataPacket } from 'mysql2/promise';
import { Connections } from '../infrastructure/connections';
import type { ClassInput, HourlyInput, PackageInput, PricingSnapshot } from './contracts';

type ClassRow = RowDataPacket & ClassInput & { code: string };
type HourlyRow = RowDataPacket & HourlyInput & { id: string };
type PackageRow = RowDataPacket & PackageInput & { id: string };

const packageColumns = 'id, label, lesson_plan AS lessons, training_charge AS trainingCharge, government_charge AS governmentCharge, discount, revision, active';

function packageView(row: PackageRow, vehicleClasses: ClassRow[]) {
  const classes = new Map(vehicleClasses.map((item) => [item.code, item]));
  return {
    ...row,
    active: Boolean(row.active),
    available: Boolean(row.active) && row.lessons.every(({ code }) => Boolean(classes.get(code)?.active)),
  };
}

@Injectable()
export class PricingRepository {
  constructor(private readonly connections: Connections) {}

  async catalog(admin: boolean) {
    const [[vehicleClasses], [packages], [hourly]] = await Promise.all([
      this.connections.mysql.query<ClassRow[]>('SELECT code, label, active FROM pricing_vehicle_classes ORDER BY code'),
      this.connections.mysql.query<PackageRow[]>(`SELECT ${packageColumns} FROM pricing_training_packages ORDER BY id`),
      this.connections.mysql.query<HourlyRow[]>('SELECT id, label, hourly_charge AS hourlyCharge, active FROM pricing_hourly_rates ORDER BY id'),
    ]);
    return {
      vehicleClasses: vehicleClasses.filter(({ active }) => admin || active).map((row) => ({ ...row, active: Boolean(row.active) })),
      packages: packages.map((row) => packageView(row, vehicleClasses)).filter(({ available }) => admin || available),
      hourly: hourly.filter(({ active }) => admin || active).map((row) => ({ ...row, active: Boolean(row.active) })),
    };
  }

  async assertActiveClass(code: string) {
    const [rows] = await this.connections.mysql.execute<ClassRow[]>(
      'SELECT code FROM pricing_vehicle_classes WHERE code = ? AND active = TRUE', [code],
    );
    if (rows[0]?.code !== code) throw new BadRequestException('Select an active vehicle class');
  }

  async quote(id: string, revision: number, discountRequested: boolean): Promise<PricingSnapshot> {
    const [[rows], [classes]] = await Promise.all([
      this.connections.mysql.execute<PackageRow[]>(`SELECT ${packageColumns} FROM pricing_training_packages WHERE id = ?`, [id]),
      this.connections.mysql.query<ClassRow[]>('SELECT code, label, active FROM pricing_vehicle_classes'),
    ]);
    const row = rows[0];
    if (!row || !packageView(row, classes).available || row.revision !== revision) {
      throw new ConflictException('This package has changed. Reopen the application and review the current prices.');
    }
    if (discountRequested && row.discount === 0) throw new BadRequestException('This package has no listed discount');
    const discount = discountRequested ? row.discount : 0;
    const labels = new Map(classes.map(({ code, label }) => [code, label]));
    return {
      packageId: id, revision, label: row.label,
      lessons: row.lessons.map((item) => ({ ...item, label: labels.get(item.code) ?? item.code })),
      trainingCharge: row.trainingCharge, governmentCharge: row.governmentCharge,
      discount, total: row.trainingCharge + row.governmentCharge - discount,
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
      const values = [input.label, JSON.stringify(input.lessons), input.trainingCharge, input.governmentCharge, input.discount, input.active];
      if (input.revision) {
        const [result] = await db.execute<ResultSetHeader>(
          `UPDATE pricing_training_packages SET label = ?, lesson_plan = ?, training_charge = ?, government_charge = ?,
           discount = ?, active = ?, revision = revision + 1 WHERE id = ? AND revision = ?`, [...values, id, input.revision],
        );
        if (result.affectedRows !== 1) throw new ConflictException('This package has changed. Reload the catalogue before editing.');
      } else {
        try {
          await db.execute(
            `INSERT INTO pricing_training_packages (id, label, lesson_plan, training_charge, government_charge, discount, active)
             VALUES (?, ?, ?, ?, ?, ?, ?)`, [id, ...values],
          );
        } catch (error) {
          if ((error as { code?: string } | null)?.code === 'ER_DUP_ENTRY') throw new ConflictException('This package already exists');
          throw error;
        }
      }
    });
  }

  private async change(actor: string, action: string, target: string, work: (db: PoolConnection) => Promise<void>) {
    const db = await this.connections.mysql.getConnection();
    try {
      await db.beginTransaction();
      await work(db);
      await db.execute(
        'INSERT INTO staff_audit (actor_id, action, target_id, occurred_at) VALUES (?, ?, ?, UTC_TIMESTAMP())',
        [actor, action, target],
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
