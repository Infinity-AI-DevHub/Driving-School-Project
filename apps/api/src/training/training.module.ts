import { Body, Controller, Get, Header, HttpCode, Module, Param, Post, Query, Req } from '@nestjs/common';
import type { IncomingMessage } from 'node:http';
import { z } from 'zod';
import { LearningModule } from '../learning/learning';
import { registrationIdSchema } from '../registration/contracts';
import { StaffAuth } from '../staff/auth';
import { parse, sessionToken, verifyOrigin } from '../staff/http';
import { StaffModule } from '../staff/staff.module';
import { assignmentSchema, creditSchema, scanSchema, slotSchema, topics } from './contracts';
import { TrainingService } from './training.service';

@Controller('staff/training')
class TrainingController {
  constructor(private readonly auth: StaffAuth, private readonly training: TrainingService) {}

  @Get()
  @Header('Cache-Control', 'no-store')
  async view(@Req() request: IncomingMessage, @Query('branch') branch: unknown) {
    return { ...await this.training.staffView(await this.identity(request), parse(z.uuid(), branch)), topics };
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
  providers: [TrainingService], exports: [TrainingService],
})
export class TrainingModule {}
