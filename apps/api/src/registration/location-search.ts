import type { RowDataPacket } from 'mysql2/promise';
import type { Connections } from '../infrastructure/connections';

export function normalizePlaceName(value: string) {
  return value.normalize('NFKC').toLowerCase().replace(/[\u200c\u200d]/g,'').replace(/[^\p{L}\p{M}\p{N}]+/gu,' ').trim()
    .replace(/\brd\b/g,'road').replace(/\bln\b/g,'lane').replace(/\bjct\b/g,'junction');
}

export function addressPhrases(address: string) {
  const words = normalizePlaceName(address).split(' ').slice(0,60);
  const phrases = new Set<string>();
  for (let start = 0; start < words.length; start++) {
    for (let end = start + 1; end <= Math.min(words.length,start + 10); end++) {
      const phrase = words.slice(start,end).join(' ');
      if (phrase.length >= 3 && phrase.length <= 180 && /\p{L}/u.test(phrase)) phrases.add(phrase);
    }
  }
  return [...phrases];
}

type IndexedLocation = RowDataPacket & {
  name:string; label:string; locality:string; kind:'house'|'street'|'landmark'; lat:string; lng:string;
};

export async function searchLocalLocations(db: Connections['mysql'], address: string) {
  const phrases = addressPhrases(address);
  if (!phrases.length) return { enabled:true, candidates:[] };
  const [rows] = await db.execute<IndexedLocation[]>(`SELECT search_name AS name,label,locality,kind,latitude AS lat,longitude AS lng
    FROM sri_lanka_location_index WHERE search_name IN (${phrases.map(() => '?').join(',')})
    ORDER BY CHAR_LENGTH(search_name) DESC, search_name,latitude,longitude LIMIT 500`,phrases);
  if (!rows.length) {
    const [[status]] = await db.query<RowDataPacket[]>('SELECT EXISTS(SELECT 1 FROM sri_lanka_location_index) AS enabled');
    return { enabled:Boolean(status.enabled), candidates:[] };
  }
  const addressMatches = new Set(phrases);
  const score = (row:IndexedLocation) => 4 * row.name.split(' ').length + (row.kind === 'house' ? 12 : 0)
    + (row.locality.split('|').some((name) => normalizePlaceName(name) !== row.name && addressMatches.has(normalizePlaceName(name))) ? 20 : 0);
  const candidates: { lat:number; lng:number; label:string }[] = [];
  for (const row of rows.sort((a,b) => score(b) - score(a))) {
    const lat = Number(row.lat), lng = Number(row.lng);
    if (candidates.some((point) => Math.hypot(point.lat-lat,point.lng-lng) < (row.kind === 'street' ? .0012 : .00015))) continue;
    candidates.push({ lat,lng,label:row.locality ? row.label+' · '+row.locality.split('|')[0] : row.label });
    if (candidates.length === 5) break;
  }
  return { enabled:true,candidates };
}
