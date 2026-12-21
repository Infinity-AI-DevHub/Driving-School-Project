import { Body, Controller, ForbiddenException, Get, Header, HttpCode, Module, Param, Post, Query, Req, StreamableFile } from '@nestjs/common';
import type { IncomingMessage } from 'node:http';
import { z } from 'zod';
import { vehicleSchema } from '../fleet/contracts';
import { FleetModule } from '../fleet/fleet.module';
import { FleetRepository } from '../fleet/repository';
import { PricingModule } from '../pricing/pricing.module';
import { PricingRepository } from '../pricing/repository';
import { StaffAuth } from '../staff/auth';
import { parse, sessionToken, verifyOrigin } from '../staff/http';
import { StaffModule } from '../staff/staff.module';
import { FleetGps } from './gps.service';
import { GpsScheduledReports } from './scheduled-reports';
import { GpsStream } from './gps-stream';
import { providerId, WegaGps } from './wegagps';

@Controller('staff/gps')
class GpsController {
  constructor(private readonly auth: StaffAuth, private readonly gps: FleetGps,
    private readonly fleetRepository: FleetRepository, private readonly pricing: PricingRepository, private readonly schedule: GpsScheduledReports) {}

  @Get('fleet')
  @Header('Cache-Control','no-store')
  async fleet(@Req() req: IncomingMessage, @Query('branch') branch: unknown) {
    return this.gps.fleet(await this.actor(req),parse(z.uuid().optional(),branch));
  }

  @Get('trackers')
  @Header('Cache-Control','no-store')
  async trackers(@Req() req: IncomingMessage) {
    return this.gps.trackers(await this.actor(req));
  }

  @Post('import-vehicles')
  async importVehicles(@Req() req: IncomingMessage) {
    verifyOrigin(req);
    return this.gps.importVehicles(await this.actor(req));
  }

  @Get('zones')
  @Header('Cache-Control','no-store')
  async zones(@Req() req: IncomingMessage) {
    return this.gps.zones(await this.actor(req));
  }

  @Get('health')
  @Header('Cache-Control','no-store')
  async health(@Req() req: IncomingMessage) {
    return this.gps.trackerHealth(await this.actor(req));
  }

  @Get('audit')
  @Header('Cache-Control','no-store')
  async audit(@Req() req: IncomingMessage, @Query() query: unknown) {
    const { before } = parse(z.object({ before: z.string().regex(/^[1-9]\d{0,19}$/).optional() }).strict(),query);
    return this.gps.audit(await this.actor(req),before);
  }

  @Get('scheduled-reports')
  @Header('Cache-Control','no-store')
  async scheduled(@Req() req: IncomingMessage) {
    return this.schedule.read(await this.actor(req));
  }

  @Post('scheduled-reports')
  @HttpCode(204)
  async scheduleReports(@Req() req: IncomingMessage, @Body() body: unknown) {
    verifyOrigin(req);
    const { enabled } = parse(z.object({ enabled:z.boolean() }).strict(),body);
    await this.schedule.update(await this.actor(req),enabled);
  }

  @Get('trend')
  @Header('Cache-Control','no-store')
  async trend(@Req() req: IncomingMessage, @Query() query: unknown) {
    const { from, to, branch } = parse(z.object({ from: z.iso.datetime(), to: z.iso.datetime(), branch: z.uuid().optional() }).strict(),query);
    return this.gps.trend(await this.actor(req),from,to,branch);
  }

  @Get('activity')
  @Header('Cache-Control','no-store')
  async activity(@Req() req: IncomingMessage, @Query() query: unknown) {
    const { from, to, branch } = parse(z.object({ from: z.iso.datetime(), to: z.iso.datetime(), branch: z.uuid().optional() }).strict(),query);
    return this.gps.fleetActivity(await this.actor(req),from,to,branch);
  }

  @Get('trackers/:id/capabilities')
  @Header('Cache-Control','no-store')
  async capabilities(@Req() req: IncomingMessage, @Param('id') id: string) {
    return this.gps.capabilities(await this.actor(req),parse(providerId,id));
  }

  @Get('trackers/:id/report')
  @Header('Cache-Control','no-store')
  async trackerReport(@Req() req: IncomingMessage, @Param('id') id: string, @Query() query: unknown) {
    const { from, to } = parse(z.object({ from: z.iso.datetime(), to: z.iso.datetime() }).strict(),query);
    return this.gps.trackerReport(await this.actor(req),parse(providerId,id),from,to);
  }

  @Get('trackers/:id/export')
  @Header('Cache-Control','no-store')
  @Header('X-Content-Type-Options','nosniff')
  async export(@Req() req: IncomingMessage, @Param('id') id: string, @Query() query: unknown) {
    const { from, to, format } = parse(z.object({ from: z.iso.datetime(), to: z.iso.datetime(),
      format: z.enum(['csv','kml','gpx','xlsx']) }).strict(),query);
    const device = parse(providerId,id);
    const data = await this.gps.download(await this.actor(req),device,from,to,format);
    return new StreamableFile(data,{ type: 'application/octet-stream', disposition: `attachment; filename="wegagps-${device}.${format}"` });
  }

  @Post('vehicles/:id/tracker')
  @HttpCode(204)
  async tracker(@Req() req: IncomingMessage, @Param('id') id: string, @Body() body: unknown) {
    verifyOrigin(req);
    const { deviceId, expectedDeviceId } = parse(z.object({ deviceId: providerId.nullable(), expectedDeviceId: providerId.nullable().optional() }).strict(),body);
    await this.gps.link(await this.actor(req),parse(z.uuid(),id),deviceId,expectedDeviceId);
  }

  @Post('trackers/:id/register')
  async register(@Req() req: IncomingMessage, @Param('id') id: string, @Body() body: unknown) {
    verifyOrigin(req);
    const actor = await this.actor(req);
    if (actor.role !== 'owner') throw new ForbiddenException('Only owners can register vehicles.');
    const { branch, vehicle } = parse(z.object({ branch: z.uuid().nullable(), vehicle: vehicleSchema }).strict(), body);
    await this.pricing.assertActiveClass(vehicle.vehicleClass);
    return this.gps.registerTracker(actor, branch, parse(providerId,id), vehicle, this.fleetRepository);
  }

  @Get('vehicles/:id/report')
  @Header('Cache-Control','no-store')
  async vehicle(@Req() req: IncomingMessage, @Param('id') id: string, @Query() query: unknown) {
    const { from, to } = parse(z.object({ from: z.iso.datetime(),to: z.iso.datetime() }).strict(),query);
    return this.gps.vehicleReport(await this.actor(req),parse(z.uuid(),id),new Date(from).toISOString(),new Date(to).toISOString());
  }

  @Get('lessons')
  @Header('Cache-Control','no-store')
  async archive(@Req() req: IncomingMessage, @Query() query: unknown) {
    const { branch, before } = parse(z.object({ branch: z.uuid().optional(), before: z.uuid().optional() }).strict(),query);
    return this.gps.lessons(await this.actor(req),branch,before);
  }

  @Get('lessons/:id')
  @Header('Cache-Control','no-store')
  async lesson(@Req() req: IncomingMessage, @Param('id') id: string, @Query('period') period: unknown, @Query('topic') topic: unknown) {
    return this.gps.lessonReport(parse(z.uuid(),id),{ staff: await this.actor(req) },parse(z.uuid().optional(),period),parse(z.string().trim().min(1).max(255).optional(),topic));
  }

  private actor(req: IncomingMessage) { return this.auth.getIdentity(sessionToken(req)); }
}

@Module({ imports: [StaffModule, FleetModule, PricingModule], controllers: [GpsController], providers: [FleetGps,WegaGps,GpsStream,GpsScheduledReports], exports: [FleetGps] })
export class GpsModule {}
