import { Body, Controller, ForbiddenException, Get, Header, Post, Query, Req, ServiceUnavailableException } from '@nestjs/common';
import type { IncomingMessage } from 'node:http';
import type { RowDataPacket } from 'mysql2/promise';
import { z } from 'zod';
import { config } from '../infrastructure/config';
import { Connections } from '../infrastructure/connections';
import { StaffAuth } from '../staff/auth';
import { parse, sessionToken, verifyOrigin } from '../staff/http';

import { searchLocalLocations } from './location-search';
import { locationPin } from './location-pin';

const filters = z.object({ branch: z.uuid().optional(), from: z.iso.date().optional(), to: z.iso.date().optional() })
  .strict().refine(({ from, to }) => !from || !to || from <= to);
const candidate = z.object({
  geometry: z.object({ type: z.literal('Point'), coordinates: z.tuple([z.number(), z.number()]) }),
  properties: z.object({ geocoding: z.object({ type: z.enum(['house', 'street']), label: z.string().max(500) }) }),
});
export function preciseCandidates(data: unknown) {
  const parsed = z.object({ features: z.array(z.unknown()).max(10) }).safeParse(data);
  return (parsed.data?.features ?? []).flatMap((feature) => {
    const result = candidate.safeParse(feature);
    if (!result.success) return [];
    const [lng, lat] = result.data.geometry.coordinates;
    const pin = locationPin.safeParse({ lat, lng });
    return pin.success ? [{ ...pin.data, label: result.data.properties.geocoding.label }] : [];
  });
}

@Controller('staff/learner-locations')
export class LearnerLocationsController {
  constructor(private readonly auth: StaffAuth, private readonly connections: Connections) {}

  @Post('suggest')
  @Header('Cache-Control', 'no-store')
  async suggest(@Req() request: IncomingMessage, @Body() body: unknown) {
    verifyOrigin(request);
    const actor = await this.auth.getIdentity(sessionToken(request));
    const { branch, address } = parse(z.object({ branch: z.uuid(), address: z.string().trim().min(3).max(800) }).strict(), body);
    if (actor.role === 'instructor' || (actor.role !== 'owner' && actor.role !== 'main_office' && !actor.branchIds.includes(branch))) throw new ForbiddenException();
    if (!config.PRIVATE_GEOCODER_SEARCH_URL) return searchLocalLocations(this.connections.mysql,address);
    const url = new URL(config.PRIVATE_GEOCODER_SEARCH_URL);
    for (const [key,value] of Object.entries({ q:address, countrycodes:'lk', format:'geocodejson', limit:'5' })) url.searchParams.set(key,value);
    try {
      const response = await fetch(url, { signal:AbortSignal.timeout(4500), redirect:'error', headers:{ Accept:'application/json' } });
      if (!response.ok) throw new Error('Search failed');
      return { enabled:true, candidates:preciseCandidates(await response.json()) };
    } catch {
      throw new ServiceUnavailableException('Location lookup is unavailable. You can place the pin manually.');
    }
  }

  @Get()
  @Header('Cache-Control', 'no-store')
  async list(@Req() request: IncomingMessage, @Query() query: unknown) {
    const actor = await this.auth.sessionIdentity(sessionToken(request));
    if (actor.role !== 'owner') throw new ForbiddenException();
    const { branch, from, to } = parse(filters,query);
    const clauses: string[] = [];
    const params: string[] = [];
    if (branch) { clauses.push('r.branch_id=?'); params.push(branch); }
    if (from) { clauses.push('r.registered_on>=?'); params.push(from); }
    if (to) { clauses.push('r.registered_on<=?'); params.push(to); }
    const [rows] = await this.connections.mysql.execute<RowDataPacket[]>(`
      SELECT b.name AS branch, DATE_FORMAT(r.registered_on,'%Y-%m') AS month, l.latitude AS lat,l.longitude AS lng
      FROM learner_marketing_locations l JOIN learner_registrations r ON r.id=l.registration_id
      JOIN branches b ON b.id=r.branch_id
      ${clauses.length ? 'WHERE '+clauses.join(' AND ') : ''} ORDER BY r.id DESC LIMIT 10001`,params);
    if (rows.length > 10000) throw new ServiceUnavailableException('Choose a narrower date range to see all confirmed locations.');
    return rows.map(({ lat,lng,branch,month }) => ({ lat:Number(lat),lng:Number(lng),branch,month }));
  }
}
