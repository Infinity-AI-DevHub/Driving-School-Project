const readline = require('node:readline');
const mysql = require('mysql2/promise');
const { normalizePlaceName } = require('../dist/registration/location-search');

async function run() {
  const db = await mysql.createConnection(process.env.DATABASE_URL);
  const stage = 'sri_lanka_location_import';
  let locked = false;
  try {
    const [[row]] = await db.query("SELECT GET_LOCK('ruwansiri-location-index-import',0) AS acquired");
    if (row.acquired !== 1) throw new Error('A location import is already running.');
    locked = true;
    await db.query('DROP TABLE IF EXISTS sri_lanka_location_import, sri_lanka_location_previous');
    await db.query(`CREATE TABLE ${stage} LIKE sri_lanka_location_index`);
    let batch = [];
    async function flush() {
      if (!batch.length) return;
      await db.query(`INSERT IGNORE INTO ${stage} (search_name,label,locality,kind,latitude,longitude) VALUES ?`, [batch]);
      batch = [];
    }
    for await (const line of readline.createInterface({ input:process.stdin, crlfDelay:Infinity })) {
      const [aliases, localities, kind, lat, lng] = JSON.parse(line);
      for (const alias of aliases) {
        const name = normalizePlaceName(alias);
        if (name.length < 3 || name.length > 180 || !/\p{L}/u.test(name)) continue;
        batch.push([name, aliases[0].slice(0,255), localities.join('|').slice(0,255), kind, lat, lng]);
      }
      if (batch.length >= 500) await flush();
    }
    await flush();
    const [[{count}]] = await db.query(`SELECT COUNT(*) AS count FROM ${stage}`);
    if (count < 1000) throw new Error('The location index is incomplete.');
    await db.query(`RENAME TABLE sri_lanka_location_index TO sri_lanka_location_previous, ${stage} TO sri_lanka_location_index`);
    await db.query('DROP TABLE sri_lanka_location_previous');
    console.log(`Imported ${count} location aliases.`);
  } finally {
    if (locked) await db.query('DROP TABLE IF EXISTS sri_lanka_location_import');
    await db.end();
  }
}

run().catch((error) => { console.error(error.code ?? error.message); process.exitCode = 1; });
