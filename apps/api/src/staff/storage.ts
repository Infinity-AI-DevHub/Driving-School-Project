import { execFile } from 'node:child_process';
import { resolve } from 'node:path';
import { promisify } from 'node:util';
import type { RowDataPacket } from 'mysql2/promise';
import type { Connections } from '../infrastructure/connections';

const du = promisify(execFile);
const limitBytes = 50_000_000_000;

export class StorageUsage {
  private reading?: Promise<{usedBytes:number|null;limitBytes:number}>;
  private expires = 0;

  read(db: Connections['mysql']) {
    if (!this.reading || Date.now() >= this.expires) {
      this.expires = Date.now() + 300_000;
      this.reading = this.measure(db).catch(() => ({usedBytes:null,limitBytes}));
    }
    return this.reading;
  }

  private async measure(db: Connections['mysql']) {
    const root = resolve(__dirname, '../../../..');
    const [{stdout}, [[row]]] = await Promise.all([
      du('du',['-sk',root],{timeout:20_000}),
      db.execute<(RowDataPacket & {bytes:string|number})[]>(`SELECT COALESCE(SUM(DATA_LENGTH+INDEX_LENGTH),0) AS bytes
        FROM information_schema.TABLES WHERE TABLE_SCHEMA=DATABASE()`),
    ]);
    const usedBytes = Number(stdout.trim().split(/\s+/)[0])*1024 + Number(row.bytes);
    return {usedBytes:Number.isFinite(usedBytes)?usedBytes:null,limitBytes};
  }
}
