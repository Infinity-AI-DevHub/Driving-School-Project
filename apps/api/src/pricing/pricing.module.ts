import { Body, Controller, ForbiddenException, Get, Header, Module, Param, Post, Req } from '@nestjs/common';
import type { IncomingMessage } from 'node:http';
import { StaffAuth } from '../staff/auth';
import { parse, sessionToken, verifyOrigin } from '../staff/http';
import { StaffModule } from '../staff/staff.module';
import { classCode, classInput, hourlyInput, packageId, packageInput } from './contracts';
import { PricingRepository } from './repository';

@Controller('pricing')
class PricingController {
  constructor(private readonly auth: StaffAuth, private readonly pricing: PricingRepository) {}

  @Get()
  @Header('Cache-Control', 'no-store')
  async catalog(@Req() request: IncomingMessage) {
    const actor = await this.auth.getIdentity(sessionToken(request));
    return this.pricing.catalog(actor.role === 'owner');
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

  private async admin(request: IncomingMessage) {
    verifyOrigin(request);
    const actor = await this.auth.getIdentity(sessionToken(request));
    if (actor.role !== 'owner') throw new ForbiddenException('Owner access is required to change pricing');
    return actor;
  }
}

@Module({ imports: [StaffModule], controllers: [PricingController], providers: [PricingRepository], exports: [PricingRepository] })
export class PricingModule {}
