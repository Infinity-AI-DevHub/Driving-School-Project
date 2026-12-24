import { Body, Controller, ForbiddenException, Get, Header, HttpCode, Module, Param, Post, Query, Req } from '@nestjs/common';
import type { IncomingMessage } from 'node:http';
import { z } from 'zod';
import { LearningModule } from '../learning/learning';
import { registrationIdSchema } from '../registration/contracts';
import { StaffAuth } from '../staff/auth';
import { parse, sessionToken, verifyOrigin } from '../staff/http';
import { StaffModule } from '../staff/staff.module';
import { assignmentSchema, creditSchema, drivingActionSchema, manualSessionSchema, moveSlotSchema, scanSchema, slotSchema } from './contracts';
import { catalogueUpdate, curriculumClass, curriculumUpdate, PracticalCurriculum } from './curriculum';
import { TrainingService } from './training.service';

@Controller('staff/training')
class TrainingController {
  constructor(private readonly auth: StaffAuth, private readonly training: TrainingService, private readonly curriculum: PracticalCurriculum) {}

  @Get()
  @Header('Cache-Control', 'no-store')
  async view(@Req() request: IncomingMessage, @Query('branch') branch: unknown) {
    const view = await this.training.staffView(await this.identity(request), parse(z.uuid(), branch));
    const curriculum = await this.curriculum.list();
    return { ...view, topicsByClass: Object.fromEntries(curriculum.map(({ code, topics }) => [code, topics])), topicGroupsByClass:Object.fromEntries(curriculum.map(({code,groups})=>[code,groups])) };
  }

  @Get('curriculum')
  @Header('Cache-Control', 'no-store')
  async curricula(@Req() request: IncomingMessage) {
    await this.owner(request);
    return this.curriculum.catalogue();
  }

  @Post('curriculum')
  @HttpCode(204)
  async saveCatalogue(@Req() request: IncomingMessage,@Body() body:unknown) {
    verifyOrigin(request);
    const actor=await this.owner(request);
    await this.curriculum.saveCatalogue(actor.id,parse(catalogueUpdate,body));
  }

  @Post('curriculum/:code')
  @HttpCode(204)
  async saveCurriculum(@Req() request: IncomingMessage, @Param('code') code: string, @Body() body: unknown) {
    verifyOrigin(request);
    const actor = await this.owner(request);
    await this.curriculum.save(parse(curriculumClass,code),actor.id,parse(curriculumUpdate,body));
  }

  private async owner(request: IncomingMessage) {
    const actor = await this.identity(request);
    if (actor.role !== 'owner') throw new ForbiddenException('Only owners can manage practical curricula.');
    return actor;
  }

  @Get('plan/:id')
  @Header('Cache-Control', 'no-store')
  async plan(@Req() request: IncomingMessage, @Query('branch') branch: unknown, @Param('id') id: string) {
    return this.training.office(await this.identity(request), parse(z.uuid(), branch), parse(registrationIdSchema, id));
  }

  @Post('assignments')
  @HttpCode(204)
  async assign(@Req() request: IncomingMessage, @Body() body: unknown) {
    verifyOrigin(request);
    await this.training.assign(await this.identity(request), parse(assignmentSchema, body));
  }

  @Post('credits')
  @HttpCode(204)
  async credit(@Req() request: IncomingMessage, @Body() body: unknown) {
    verifyOrigin(request);
    await this.training.credit(await this.identity(request), parse(creditSchema, body));
  }

  @Post('slots')
  @HttpCode(204)
  async slot(@Req() request: IncomingMessage, @Body() body: unknown) {
    verifyOrigin(request);
    await this.training.slot(await this.identity(request), parse(slotSchema, body));
  }

  @Post('slots/:id/withdraw')
  @HttpCode(204)
  async withdraw(@Req() request: IncomingMessage, @Param('id') id: string) {
    verifyOrigin(request);
    await this.training.withdraw(await this.identity(request), parse(z.uuid(), id));
  }

  @Post('slots/:id/cancel')
  @HttpCode(204)
  async cancel(@Req() request: IncomingMessage, @Param('id') id: string) {
    verifyOrigin(request);
    await this.training.changeSlot(await this.identity(request), parse(z.uuid(), id));
  }

  @Post('slots/:id/reschedule')
  @HttpCode(204)
  async move(@Req() request: IncomingMessage, @Param('id') id: string, @Body() body: unknown) {
    verifyOrigin(request);
    await this.training.changeSlot(await this.identity(request), parse(z.uuid(), id), parse(moveSlotSchema, body));
  }

  @Post('notebook')
  @HttpCode(204)
  async notebook(@Req() request:IncomingMessage,@Body() body:unknown) {
    verifyOrigin(request);
    await this.training.recordManual(await this.identity(request),parse(manualSessionSchema,body));
  }

  @Post('bookings/:id/topic')
  @HttpCode(204)
  async planTopic(@Req() request:IncomingMessage,@Param('id') id:string,@Body() body:unknown) {
    verifyOrigin(request);
    const {topic}=parse(z.object({topic:z.string().trim().min(1).max(180).nullable()}).strict(),body);
    await this.training.planTopic(await this.identity(request),parse(z.uuid(),id),topic);
  }

  @Post('bookings/:id/driving')
  @HttpCode(204)
  async driving(@Req() request: IncomingMessage, @Param('id') id: string, @Body() body: unknown) {
    verifyOrigin(request);
    await this.training.driving(await this.identity(request), parse(z.uuid(), id), parse(drivingActionSchema, body));
  }

  @Post('bookings/:id/scan')
  @HttpCode(204)
  async scan(@Req() request: IncomingMessage, @Param('id') id: string, @Body() body: unknown) {
    verifyOrigin(request);
    await this.training.scan(await this.identity(request), parse(z.uuid(), id), parse(scanSchema, body));
  }

  private identity(request: IncomingMessage) {
    return this.auth.getIdentity(sessionToken(request));
  }
}

@Module({
  imports: [LearningModule, StaffModule], controllers: [TrainingController],
  providers: [TrainingService, PracticalCurriculum], exports: [TrainingService],
})
export class TrainingModule {}
