import { StudentReport } from './student-report';
import { RegistrationChanges, registrationChanges } from './record-changes';
import { BadRequestException, Body, Controller, ForbiddenException, Get, Header, Param, Post, Query, Req } from '@nestjs/common';
import { z } from 'zod';
import type { IncomingMessage } from 'node:http';
import { LearningService } from '../learning/learning';
import { StaffAuth } from '../staff/auth';
import { parse, sessionToken, verifyOrigin } from '../staff/http';
import { branchIdSchema, registrationIdSchema, registrationSchema } from './contracts';
import { DmtCases, dmtCaseSchema } from './dmt-case';
import { dmtUpdateSchema } from './dmt-contracts';
import { DmtUpdates,customDmtSchema } from './dmt-updates';
import { DmtRepository } from './dmt-repository';
import { ExamSms, examSmsSchema } from './exam-sms';
import { issuedCard } from './issued-card';
import { directoryFiltersSchema, registrationDraftSchema, RegistrationRepository } from './repository';

@Controller('branches/:branchId/registrations')
export class RegistrationController {
  constructor(
    private readonly auth: StaffAuth,
    private readonly registrations: RegistrationRepository,
    private readonly dmt: DmtRepository,
    private readonly examSms: ExamSms,
    private readonly cases: DmtCases,
    private readonly updates:DmtUpdates,
    private readonly learning: LearningService,
    private readonly changes: RegistrationChanges,
    private readonly reports:StudentReport,
  ) {}

  @Get()
  @Header('Cache-Control', 'no-store')
  async recent(@Req() request: IncomingMessage, @Param('branchId') branchId: string, @Query() query: unknown) {
    const actor = branchId === 'all' ? await this.auth.getIdentity(sessionToken(request)) : await this.authorize(request, branchId);
    if (branchId === 'all' && !['owner','main_office'].includes(actor.role)) throw new ForbiddenException('School-wide registration access is required.');
    const filters = parse(directoryFiltersSchema,query);
    if (filters.dmtQueue !== undefined && actor.role === 'front_desk') throw new ForbiddenException('The DMT queue is for main office staff.');
    return this.registrations.recent(branchId === 'all' ? null : branchId, filters.before, actor.role !== 'front_desk', filters.dmtQueue ?? 'all', filters);
  }

  @Get('draft')
  @Header('Cache-Control', 'no-store')
  async draft(@Req() request: IncomingMessage, @Param('branchId') branchId: string) {
    const actor = await this.authorize(request, branchId);
    return { draft: await this.registrations.draft(branchId,actor.id) };
  }

  @Post('draft')
  @Header('Cache-Control', 'no-store')
  async saveDraft(@Req() request: IncomingMessage, @Param('branchId') branchId: string, @Body() body: unknown) {
    verifyOrigin(request);
    const actor = await this.authorize(request, branchId);
    return this.registrations.saveDraft(branchId,actor.id, z.object({ discard:z.literal(true) }).strict().safeParse(body).success ? null : parse(registrationDraftSchema,body));
  }

  @Post()
  @Header('Cache-Control', 'no-store')
  async register(@Req() request: IncomingMessage, @Param('branchId') branchId: string, @Body() body: unknown) {
    verifyOrigin(request);
    const actor = await this.authorize(request, branchId);
    const parsed = registrationSchema.safeParse(body);
    if (!parsed.success) {
      throw new BadRequestException(parsed.error.issues.map((issue) => `${issue.path.join('.')}: ${issue.message}`));
    }
    return this.registrations.create(branchId, actor.id, parsed.data);
  }

  @Get('change-requests') @Header('Cache-Control','no-store')
  async pendingChanges(@Req() request:IncomingMessage,@Param('branchId') branch:string) {
    return this.changes.pending(await this.authorize(request,branch),branch);
  }

  @Post('change-requests/:requestId') @Header('Cache-Control','no-store')
  async reviewChange(@Req() request:IncomingMessage,@Param('branchId') branch:string,@Param('requestId') id:string,@Body() body:unknown) {
    verifyOrigin(request);
    return this.changes.review(await this.authorize(request,branch),branch,parse(z.uuid(),id),parse(z.object({approve:z.boolean()}).strict(),body).approve);
  }

  @Get(':id/details') @Header('Cache-Control','no-store')
  async details(@Req() request:IncomingMessage,@Param('branchId') branch:string,@Param('id') id:string) {
    return this.changes.read(await this.authorize(request,branch),branch,parse(registrationIdSchema,id));
  }

  @Post(':id/details') @Header('Cache-Control','no-store')
  async changeDetails(@Req() request:IncomingMessage,@Param('branchId') branch:string,@Param('id') id:string,@Body() body:unknown) {
    verifyOrigin(request);
    return this.changes.submit(await this.authorize(request,branch),parse(registrationIdSchema,id),parse(registrationChanges,body),branch);
  }

  @Post(':id/delete') @Header('Cache-Control','no-store')
  async deleteRegistration(@Req() request:IncomingMessage,@Param('branchId') branch:string,@Param('id') id:string) {
    verifyOrigin(request);
    return this.changes.remove(await this.authorize(request,branch),branch,parse(registrationIdSchema,id));
  }

  @Get(':id/report.pdf')
  @Header('Cache-Control','private, no-store')
  async report(@Req() request:IncomingMessage,@Param('branchId') branch:string,@Param('id') id:string) {
    const actor=await this.auth.getIdentity(sessionToken(request));
    const registrationId=parse(registrationIdSchema,id);
    const branchId=parse(branchIdSchema,branch);
    if(!['owner','main_office'].includes(actor.role) && !actor.branchIds.includes(branchId)) throw new ForbiddenException('This learner is outside your branch.');
    await this.registrations.assertRegistrationExists(branchId,registrationId);
    return this.reports.download(registrationId,actor);
  }

  @Get(':id/card')
  @Header('Cache-Control', 'no-store')
  async issuedCard(@Req() request: IncomingMessage, @Param('branchId') branchId: string, @Param('id') id: string) {
    await this.authorize(request, branchId);
    return issuedCard(this.registrations, this.dmt, branchId, parse(registrationIdSchema, id));
  }

  @Post(':id/card')
  @Header('Cache-Control', 'no-store')
  async issueCard(@Req() request: IncomingMessage, @Param('branchId') branchId: string, @Param('id') id: string) {
    verifyOrigin(request);
    const actor = await this.authorize(request, branchId, 'front_desk');
    return this.registrations.issueCard(branchId, parse(registrationIdSchema, id), actor.id);
  }

  @Get(':id/dmt')
  @Header('Cache-Control', 'no-store')
  async getDmt(@Req() request: IncomingMessage, @Param('branchId') branchId: string, @Param('id') id: string) {
    await this.authorize(request, branchId, 'main_office');
    const record = await this.dmt.get(branchId, parse(registrationIdSchema, id));
    return { ...record, smsEnabled: this.examSms.enabled };
  }

  @Post(':id/dmt')
  @Header('Cache-Control', 'no-store')
  async saveDmt(@Req() request: IncomingMessage, @Param('branchId') branchId: string, @Param('id') id: string, @Body() body: unknown) {
    verifyOrigin(request);
    const actor = await this.authorize(request, branchId, 'main_office');
    const parsed = dmtUpdateSchema.safeParse(body);
    if (!parsed.success) {
      throw new BadRequestException(parsed.error.issues.map((issue) => `${issue.path.join('.')}: ${issue.message}`));
    }
    return this.dmt.save(branchId, parse(registrationIdSchema, id), actor.id, parsed.data);
  }

  @Get(':id/dmt/case')
  @Header('Cache-Control', 'no-store')
  async getCase(@Req() request: IncomingMessage, @Param('branchId') branch: string, @Param('id') id: string) {
    await this.authorize(request, branch, 'main_office');
    return { ...await this.cases.get(branch, parse(registrationIdSchema, id)), smsEnabled: this.examSms.automaticEnabled };
  }

  @Post(':id/dmt/case')
  @Header('Cache-Control', 'no-store')
  async saveCase(@Req() request: IncomingMessage, @Param('branchId') branch: string, @Param('id') id: string, @Body() body: unknown) {
    verifyOrigin(request);
    const actor = await this.authorize(request, branch, 'main_office');
    return this.cases.save(branch, parse(registrationIdSchema, id), actor.id, parse(dmtCaseSchema, body));
  }

  @Get(':id/dmt/updates') @Header('Cache-Control','no-store')
  async updatesList(@Req() request:IncomingMessage,@Param('branchId') branch:string,@Param('id') id:string){
    await this.authorize(request,branch,'main_office');return this.updates.list(branch,parse(registrationIdSchema,id));
  }
  @Post(':id/dmt/updates') @Header('Cache-Control','no-store')
  async customUpdate(@Req() request:IncomingMessage,@Param('branchId') branch:string,@Param('id') id:string,@Body() body:unknown){
    verifyOrigin(request);const actor=await this.authorize(request,branch,'main_office');return this.updates.custom(branch,parse(registrationIdSchema,id),actor.id,parse(customDmtSchema,body));
  }
  @Get(':id/dmt/updates/:update/evidence/:page') @Header('Cache-Control','no-store')
  async evidencePage(@Req() request:IncomingMessage,@Param('branchId') branch:string,@Param('id') id:string,@Param('update') update:string,@Param('page') page:string){
    await this.authorize(request,branch,'main_office');return this.updates.page(branch,parse(registrationIdSchema,id),parse(z.uuid(),update),parse(z.coerce.number().int().min(1).max(3),page));
  }

  @Post(':id/dmt/sms')
  @Header('Cache-Control', 'no-store')
  async sendExamSms(@Req() request: IncomingMessage, @Param('branchId') branchId: string, @Param('id') id: string, @Body() body: unknown) {
    verifyOrigin(request);
    const actor = await this.authorize(request, branchId, 'main_office');
    return this.examSms.send(branchId, parse(registrationIdSchema, id), actor.id, parse(examSmsSchema, body));
  }

  @Get(':id/learning')
  @Header('Cache-Control', 'no-store')
  async learnerProgress(@Req() request: IncomingMessage, @Param('branchId') branchId: string, @Param('id') id: string) {
    await this.authorize(request, branchId);
    const registrationId = parse(registrationIdSchema, id);
    await this.registrations.assertRegistrationExists(branchId, registrationId);
    const [access, progress, requests] = await Promise.all([
      this.learning.access(registrationId), this.learning.progress(registrationId), this.learning.lessonRequests(registrationId),
    ]);
    return { ...access, ...progress, requests };
  }

  private async authorize(request: IncomingMessage, branchId: string, requiredRole?: 'front_desk' | 'main_office') {
    const actor = await this.auth.getIdentity(sessionToken(request));
    parse(branchIdSchema, branchId);
    if (actor.role === 'owner' || actor.role === 'main_office') {
      await this.registrations.assertBranchExists(branchId);
      return actor;
    }
    if (!actor.branchIds.includes(branchId) || actor.role === 'instructor' || (requiredRole && actor.role !== requiredRole)) {
      throw new ForbiddenException('You do not have access to this branch operation');
    }
    return actor;
  }
}
