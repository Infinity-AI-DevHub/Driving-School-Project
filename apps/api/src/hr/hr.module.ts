import { Body, Controller, ForbiddenException, Get, Header, HttpCode, Module, Param, Post, Req } from '@nestjs/common';
import type { IncomingMessage } from 'node:http';
import { z } from 'zod';
import { StaffAuth } from '../staff/auth';
import { parse, sessionToken, verifyOrigin } from '../staff/http';
import { StaffModule } from '../staff/staff.module';
import { draftSave, finalize, month, pay, policySave, profileSave } from './contracts';
import { HrRepository } from './repository';

@Controller('staff/hr')
class HrController {
  constructor(private readonly auth: StaffAuth, private readonly hr: HrRepository) {}

  @Get(':period')
  @Header('Cache-Control', 'no-store')
  async workspace(@Req() req: IncomingMessage, @Param('period') period: string) {
    await this.owner(req);
    return this.hr.workspace(parse(month, period));
  }

  @Post(':period/policy')
  @HttpCode(204)
  async policy(@Req() req: IncomingMessage, @Param('period') period: string, @Body() body: unknown) {
    const actor = await this.owner(req, true);
    const { revision, settings } = parse(policySave, body);
    await this.hr.savePolicy(parse(month, period), revision, settings, actor.id);
  }

  @Post(':period/employees/:id')
  @HttpCode(204)
  async employee(@Req() req: IncomingMessage, @Param('period') period: string, @Param('id') id: string, @Body() body: unknown) {
    const actor = await this.owner(req, true);
    const { revision, settings } = parse(profileSave, body);
    await this.hr.saveProfile(parse(month, period), parse(z.uuid(), id), revision, settings, actor.id);
  }

  @Post(':period/draft')
  @HttpCode(204)
  async draft(@Req() req: IncomingMessage, @Param('period') period: string, @Body() body: unknown) {
    const actor = await this.owner(req, true);
    const { revision, adjustments } = parse(draftSave, body);
    await this.hr.saveDraft(parse(month, period), revision, adjustments, actor.id);
  }

  @Post(':period/finalize')
  @HttpCode(204)
  async finalize(@Req() req: IncomingMessage, @Param('period') period: string, @Body() body: unknown) {
    const actor = await this.owner(req, true);
    const { revision } = parse(finalize, body);
    await this.hr.transition(parse(month, period), revision, actor.id);
  }

  @Post(':period/payment')
  @HttpCode(204)
  async payment(@Req() req: IncomingMessage, @Param('period') period: string, @Body() body: unknown) {
    const actor = await this.owner(req, true);
    const { revision, reference } = parse(pay, body);
    await this.hr.transition(parse(month, period), revision, actor.id, reference);
  }

  private async owner(req: IncomingMessage, mutate = false) {
    if (mutate) verifyOrigin(req);
    const actor = await this.auth.sessionIdentity(sessionToken(req));
    if (actor.role !== 'owner') throw new ForbiddenException('Owner access is required for HR and payroll.');
    return actor;
  }
}

@Module({ imports: [StaffModule], controllers: [HrController], providers: [HrRepository] })
export class HrModule {}
