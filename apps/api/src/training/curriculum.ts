import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import type { PoolConnection, RowDataPacket } from 'mysql2/promise';
import { z } from 'zod';
import { Connections } from '../infrastructure/connections';

export const practicalTopics = [
  'Vehicle Inspection (Exterior & Interior)',
  'Mechanism (Gears, clutch, turbo, air suspension, air brakes, retarder systems & accelerator)',
  'Engine Start and Stop',
  'Gas Filling',
  'Trailer Attachment and Detachment',
  'Trailer and Machine Leveling',
  'Loading and Unloading',
  'Drive and Brake',
  'Start and Enter the Road',
  'Drive and Parking',
  'Reverse (Straight)',
  'Reverse (LHS 90°)',
  'Roundabouts and City Driving',
  'Trial Test Route',
] as const;
const general = practicalTopics.filter((_, index) => index < 3 || index > 6);
type Revision = RowDataPacket & { revision: number; topics: string[] };
type ClassRow = RowDataPacket & { code: string; label: string; active: number; revision: number; topics: string[] | null };
export const topicSelection = z.array(z.string().trim().min(1).max(180)).min(1).max(40)
  .refine((items) => new Set(items.map((item) => item.toLowerCase())).size === items.length);
export const curriculumUpdate = z.object({ revision: z.number().int().min(0).max(4294967294), topics: topicSelection }).strict();
export const curriculumClass = z.string().trim().min(1).max(16);

@Injectable()
export class PracticalCurriculum {
  constructor(private readonly connections: Connections) {}

  async list() {
    const [rows] = await this.connections.mysql.execute<ClassRow[]>(
      `SELECT p.code,p.label,p.active,COALESCE(c.revision,0) AS revision,c.topics
       FROM pricing_vehicle_classes p LEFT JOIN practical_curricula c ON c.class_code=p.code
       AND c.revision=(SELECT MAX(revision) FROM practical_curricula WHERE class_code=p.code)
       ORDER BY p.active DESC,p.code`);
    return rows.map((row) => ({ ...row, topics: row.topics ?? this.defaults(row.code) }));
  }

  async topicsForCompletion(db: PoolConnection, code: string) {
    await db.execute('SELECT code FROM pricing_vehicle_classes WHERE code=? FOR SHARE', [code]);
    return (await this.latest(db, code))?.topics ?? this.defaults(code);
  }

  async save(code: string, actor: string, input: z.infer<typeof curriculumUpdate>) {
    const db = await this.connections.mysql.getConnection();
    try {
      await db.beginTransaction();
      const [[vehicleClass]] = await db.execute<RowDataPacket[]>('SELECT code FROM pricing_vehicle_classes WHERE code=? FOR UPDATE', [code]);
      if (!vehicleClass) throw new NotFoundException('Vehicle class not found.');
      const current = await this.latest(db, vehicleClass.code);
      if ((current?.revision ?? 0) !== input.revision) {
        throw new ConflictException('The curriculum changed. Reopen this vehicle class before saving.');
      }
      await db.execute('INSERT INTO practical_curricula (class_code,revision,topics,updated_by,updated_at) VALUES (?,?,?,?,UTC_TIMESTAMP())',
        [vehicleClass.code,input.revision+1,JSON.stringify(input.topics),actor]);
      await db.execute("INSERT INTO staff_audit (actor_id,action,target_id,occurred_at) VALUES (?,'training.curriculum_saved',?,UTC_TIMESTAMP())",
        [actor,vehicleClass.code]);
      await db.commit();
    } catch (error) {
      await db.rollback();
      throw error;
    } finally { db.release(); }
  }

  private async latest(db: PoolConnection, code: string) {
    const [[row]] = await db.execute<Revision[]>(
      'SELECT revision,topics FROM practical_curricula WHERE class_code=? ORDER BY revision DESC LIMIT 1', [code]);
    return row;
  }

  private defaults(code: string) {
    return code === 'CE' ? practicalTopics : general;
  }
}
