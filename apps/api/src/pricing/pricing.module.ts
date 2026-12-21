import { z } from 'zod';
import { Body, Controller, ForbiddenException, Get, Header, Module, Param, Post, Query, Req } from '@nestjs/common';
import type { IncomingMessage } from 'node:http';
import { StaffAuth } from '../staff/auth';
import { parse, sessionToken, verifyOrigin } from '../staff/http';
import { StaffModule } from '../staff/staff.module';
import { branchHourlyInput, branchPackageInput, classCode, classInput, hourlyInput, packageId, packageInput } from './contracts';
import { PricingRepository } from './repository';

@Controller('pricing')
class PricingController {
  constructor(private readonly auth: StaffAuth, private readonly pricing: PricingRepository) {}

  @Get()
  @Header('Cache-Control', 'no-store')
  async catalog(@Req() request: IncomingMessage,@Query('branch') query:unknown) {
    const actor = await this.auth.getIdentity(sessionToken(request));
    const branch = query === undefined ? undefined : parse(z.uuid(),query);
    if (branch && actor.role !== 'owner' && actor.role !== 'main_office' && !actor.branchIds.includes(branch)) throw new ForbiddenException('This branch is outside your access.');
    if (branch) await this.pricing.assertBranch(branch);
    return this.pricing.catalog(actor.role === 'owner',branch);
  }

  @Post('classes/:code')
  async saveClass(@Req() request: IncomingMessage, @Param('code') code: string, @Body() body: unknown) {
    const actor = await this.admin(request);
    await this.pricing.saveClass(parse(classCode, code).toUpperCase().replace('(AUTO)', '(Auto)'), parse(classInput, body), actor.id);
    return this.pricing.catalog(true);
  }

  @Post('packages/:id')
  async savePackage(@Req() request: IncomingMessage, @Param('id') id: string, @Body() body: unknown) {
    const actor = await this.admin(request);
    await this.pricing.savePackage(parse(packageId, id), parse(packageInput, body), actor.id);
    return this.pricing.catalog(true);
  }

  @Post('hourly/:id')
  async saveHourly(@Req() request: IncomingMessage, @Param('id') id: string, @Body() body: unknown) {
    const actor = await this.admin(request);
    await this.pricing.saveHourly(parse(packageId.max(24), id), parse(hourlyInput, body), actor.id);
    return this.pricing.catalog(true);
  }

  @Post('branches/:branch/packages/:id')
  async branchPackage(@Req() request:IncomingMessage,@Param('branch') branch:string,@Param('id') id:string,@Body() body:unknown) {
    const actor = await this.admin(request);
    const branchId = parse(z.uuid(),branch);
    await this.pricing.saveBranchPackage(branchId,parse(packageId,id),parse(branchPackageInput,body),actor.id);
    return this.pricing.catalog(true,branchId);
  }

  @Post('branches/:branch/hourly/:id')
  async branchHourly(@Req() request:IncomingMessage,@Param('branch') branch:string,@Param('id') id:string,@Body() body:unknown) {
    const actor = await this.admin(request);
    const branchId = parse(z.uuid(),branch);
    const {hourlyCharge} = parse(branchHourlyInput,body);
    await this.pricing.saveBranchHourly(branchId,parse(packageId.max(24),id),hourlyCharge,actor.id);
    return this.pricing.catalog(true,branchId);
  }

  private async admin(request: IncomingMessage) {
    verifyOrigin(request);
    const actor = await this.auth.getIdentity(sessionToken(request));
    if (actor.role !== 'owner') throw new ForbiddenException('Owner access is required to change pricing');
    return actor;
  }
}

@Module({ imports: [StaffModule], controllers: [PricingController], providers: [PricingRepository], exports: [PricingRepository] })
export class PricingModule {}
