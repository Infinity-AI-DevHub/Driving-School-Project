import { ForbiddenException, Injectable, Logger, type OnModuleDestroy, type OnModuleInit } from '@nestjs/common';
import type { RowDataPacket } from 'mysql2/promise';
import { Connections } from '../infrastructure/connections';
import type { StaffIdentity } from '../staff/repository';
import { FleetGps } from './gps.service';
import { WegaGps } from './wegagps';

const dayLength = 86_400_000;
const offset = 330 * 60_000;

@Injectable()
export class GpsScheduledReports implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(GpsScheduledReports.name);
  private timer?: NodeJS.Timeout;
  private running = false;

  constructor(private readonly connections: Connections, private readonly gps: FleetGps, private readonly provider: WegaGps) {}

  onModuleInit() {
    if (!this.provider.enabled) return;
    this.timer = setInterval(() => void this.run(),300_000).unref();
    void this.run();
  }

  onModuleDestroy() { clearInterval(this.timer); }

  private owner(actor: StaffIdentity) {
    if (actor.role !== 'owner') throw new ForbiddenException('Scheduled GPS reports require owner access.');
  }

  async read(actor: StaffIdentity) {
    this.owner(actor);
    const [[settings]] = await this.connections.mysql.execute<RowDataPacket[]>('SELECT enabled FROM gps_report_schedule WHERE id=1');
    const [items] = await this.connections.mysql.execute<RowDataPacket[]>(`SELECT DATE_FORMAT(report_day,'%Y-%m-%d') AS day,summary
      FROM gps_scheduled_reports ORDER BY report_day DESC LIMIT 14`);
    return { enabled:Boolean(settings?.enabled),items };
  }

  async update(actor: StaffIdentity, enabled: boolean) {
    this.owner(actor);
    const db = await this.connections.mysql.getConnection();
    try {
      await db.beginTransaction();
      await db.execute(`INSERT INTO gps_report_schedule (id,enabled,updated_by,updated_at) VALUES (1,?,?,UTC_TIMESTAMP())
        ON DUPLICATE KEY UPDATE enabled=?,updated_by=?,updated_at=UTC_TIMESTAMP()`,[enabled,actor.id,enabled,actor.id]);
      await db.execute(`INSERT INTO staff_audit (actor_id,action,target_id,occurred_at,details)
        VALUES (?,'fleet.gps_schedule_changed',?,UTC_TIMESTAMP(),?)`,[actor.id,actor.id,JSON.stringify({ enabled })]);
      await db.commit();
    } catch (error) { await db.rollback(); throw error; }
    finally { db.release(); }
    if (enabled && this.provider.enabled) void this.run();
  }

  private async run() {
    if (this.running) return;
    this.running = true;
    const lock = "CONCAT('ruwansiri:gps-daily:',LEFT(SHA2(DATABASE(),256),32))";
    try {
      const db = await this.connections.mysql.getConnection();
      try {
        const [[row]] = await db.execute<RowDataPacket[]>(`SELECT GET_LOCK(${lock},0) AS acquired`);
        if (!row.acquired) return;
        try {
          const [[settings]] = await db.execute<RowDataPacket[]>(`SELECT a.role FROM gps_report_schedule s
            JOIN staff_accounts a ON a.id=s.updated_by WHERE s.id=1 AND s.enabled=1 AND a.role='owner'`);
          if (!settings) return;
          const today = Math.floor((Date.now()+offset)/dayLength)*dayLength;
          const day = new Date(today-dayLength).toISOString().slice(0,10);
          const [[existing]] = await db.execute<RowDataPacket[]>('SELECT report_day FROM gps_scheduled_reports WHERE report_day=?',[day]);
          if (existing) return;
          const result = await this.gps.trend({ role:'owner' },new Date(today-dayLength-offset).toISOString(),new Date(today-offset).toISOString());
          if (result.items.some(({ unavailable }) => unavailable > 0)) return;
          await db.execute(`INSERT INTO gps_scheduled_reports (report_day,generated_at,summary)
            VALUES (?,UTC_TIMESTAMP(),?)`,[day,JSON.stringify(result.items[0])]);
        } finally { await db.execute(`SELECT RELEASE_LOCK(${lock})`); }
      } finally { db.release(); }
    } catch { this.logger.warn('Could not prepare the daily GPS report.'); }
    finally { this.running = false; }
  }
}
