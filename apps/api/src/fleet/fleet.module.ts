import { Body, Controller, ForbiddenException, Get, Header, Module, Param, Post, Req } from '@nestjs/common';
import { z } from 'zod';
import type { IncomingMessage } from 'node:http';
import { PricingModule } from '../pricing/pricing.module';
import { PricingRepository } from '../pricing/repository';
import { StaffAuth } from '../staff/auth';
import { parse, sessionToken, verifyOrigin } from '../staff/http';
import { StaffModule } from '../staff/staff.module';
import { fleetId, fuelSchema, maintenanceSchema, maintenanceUpdateSchema, vehicleSchema } from './contracts';
import { VehicleHandover, VehicleHandoverController } from './handover';
import { FleetRepository } from './repository';

@Controller('branches/:branchId/fleet')
class FleetController {
  constructor(private readonly auth: StaffAuth, private readonly fleet: FleetRepository, private readonly pricing: PricingRepository) {}

  @Get()
  @Header('Cache-Control', 'no-store')
  async list(@Req() request: IncomingMessage, @Param('branchId') branchId: string) {
    if (branchId === 'unassigned') {
      await this.owner(request);
      return this.fleet.list(null);
    }
    await this.access(request, branchId, false);
    return this.fleet.list(branchId);
  }

  @Post()
  @Header('Cache-Control', 'no-store')
  async create(@Req() request: IncomingMessage, @Param('branchId') branchId: string, @Body() body: unknown) {
    verifyOrigin(request);
    const actor = await this.owner(request);
    const input = parse(vehicleSchema, body);
    await this.pricing.assertActiveClass(input.vehicleClass);
    return this.fleet.create(branchId === 'unassigned' ? null : parse(fleetId,branchId), actor.id, input);
  }

  @Post(':vehicleId/details')
  async edit(@Req() request: IncomingMessage, @Param('branchId') branchId: string, @Param('vehicleId') vehicleId: string, @Body() body: unknown) {
    verifyOrigin(request);
    const actor = await this.owner(request);
    const { branch, vehicle } = parse(z.object({ branch: fleetId.nullable(), vehicle: vehicleSchema }).strict(), body);
    if (vehicle.id !== parse(fleetId,vehicleId)) throw new ForbiddenException('Vehicle does not match the request.');
    await this.pricing.assertActiveClass(vehicle.vehicleClass);
    return this.fleet.edit(branchId === 'unassigned' ? null : parse(fleetId,branchId),branch,actor.id,vehicle);
  }

  @Post(':vehicleId/delete')
  @Header('Cache-Control', 'no-store')
  async remove(@Req() request: IncomingMessage, @Param('branchId') branchId: string, @Param('vehicleId') vehicleId: string) {
    verifyOrigin(request);
    const actor = await this.owner(request);
    return this.fleet.remove(branchId === 'unassigned' ? null : parse(fleetId, branchId), parse(fleetId, vehicleId), actor.id);
  }

  private async owner(request: IncomingMessage) {
    const actor = await this.auth.getIdentity(sessionToken(request));
    if (actor.role !== 'owner') throw new ForbiddenException('Only the owner can manage vehicle details.');
    return actor;
  }

  @Get(':vehicleId')
  @Header('Cache-Control', 'no-store')
  async history(@Req() request: IncomingMessage, @Param('branchId') branchId: string, @Param('vehicleId') vehicleId: string) {
    await this.access(request, branchId, false);
    return this.fleet.history(branchId, parse(fleetId, vehicleId));
  }

  @Post(':vehicleId/maintenance')
  @Header('Cache-Control', 'no-store')
  async schedule(@Req() request: IncomingMessage, @Param('branchId') branchId: string, @Param('vehicleId') vehicleId: string, @Body() body: unknown) {
    const actor = await this.access(request, branchId, true);
    return this.fleet.addMaintenance(branchId, parse(fleetId, vehicleId), actor.id, parse(maintenanceSchema, body));
  }

  @Post(':vehicleId/maintenance/:entryId')
  @Header('Cache-Control', 'no-store')
  async update(@Req() request: IncomingMessage, @Param('branchId') branchId: string, @Param('vehicleId') vehicleId: string,
    @Param('entryId') entryId: string, @Body() body: unknown) {
    const actor = await this.access(request, branchId, true);
    return this.fleet.updateMaintenance(branchId, parse(fleetId, vehicleId), parse(fleetId, entryId), actor.id, parse(maintenanceUpdateSchema, body));
  }

  @Post(':vehicleId/fuel')
  @Header('Cache-Control', 'no-store')
  async fuel(@Req() request: IncomingMessage, @Param('branchId') branchId: string, @Param('vehicleId') vehicleId: string, @Body() body: unknown) {
    const actor = await this.access(request, branchId, true);
    return this.fleet.addFuel(branchId, parse(fleetId, vehicleId), actor.id, parse(fuelSchema, body));
  }

  private async access(request: IncomingMessage, branchId: string, write: boolean) {
    if (write) verifyOrigin(request);
    const actor = await this.auth.getIdentity(sessionToken(request));
    parse(fleetId, branchId);
    if (actor.role === 'owner') return actor;
    if (!actor.branchIds.includes(branchId) || actor.role === 'instructor' || (write && actor.role !== 'front_desk')) {
      throw new ForbiddenException('You do not have access to this branch operation');
    }
    return actor;
  }
}

@Module({ imports: [StaffModule, PricingModule], controllers: [FleetController, VehicleHandoverController], providers: [FleetRepository, VehicleHandover], exports: [FleetRepository] })
export class FleetModule {}
