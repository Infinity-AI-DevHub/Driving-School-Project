import { RegistrationChanges } from '../registration/record-changes';
import { CredentialsDelivery } from '../messaging/credentials-delivery';
import {
  BadRequestException, Body, ConflictException, Controller, ForbiddenException, Get, Header, HttpCode, Param, Post, Query, Req, Res,
} from '@nestjs/common';
import { z } from 'zod';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { staffLoginIdentifier } from '../auth/demo-logins';
import { captureSchema } from '../auth/profile-photo';
import { hashPassword } from '../auth/credentials';
import { StaffAuth, staffSessionDuration } from './auth';
import { branchSchema, instructorTitleSchema, loginSchema, staffEditSchema, staffOtpSchema, staffSchema, passwordSchema, temporaryStaffPasswordSchema, studentDirectorySchema, studentEditSchema } from './contracts';
import { parse, sessionCookie, sessionToken, verifyOrigin } from './http';
import { registrationIdSchema } from '../registration/contracts';
import { overviewQuery, StaffOverview } from './overview';
import { StaffRepository } from './repository';

function handleConflict(error: unknown): never {
  const code = (error as { code?: string } | null)?.code;
  if (code === 'ER_DUP_ENTRY') throw new ConflictException('This email, mobile number or branch name is already in use');
  if (code === 'ER_NO_REFERENCED_ROW_2') throw new BadRequestException('An assigned branch does not exist');
  throw error;
}

@Controller('staff')
export class StaffController {
  constructor(private readonly auth: StaffAuth, private readonly repository: StaffRepository, private readonly overviewService: StaffOverview,private readonly credentials:CredentialsDelivery, private readonly registrationChanges:RegistrationChanges) {}

  @Post('login')
  @HttpCode(200)
  @Header('Cache-Control', 'no-store')
  async login(@Req() request: IncomingMessage, @Body() body: unknown) {
    verifyOrigin(request);
    const raw = parse(z.object({ email: z.string().min(1).max(254), password: z.string().min(1).max(128) }).strict(), body);
    const { email, password } = parse(loginSchema, { ...raw, email: staffLoginIdentifier(raw.email) });
    return this.auth.signIn(email,password,request.socket.remoteAddress ?? 'unknown');
  }

  @Post('login/resend')
  @HttpCode(200)
  @Header('Cache-Control','no-store')
  async resendLogin(@Req() request:IncomingMessage,@Body() body:unknown) {
    verifyOrigin(request);
    const {challenge}=parse(staffOtpSchema.pick({challenge:true}),body);
    return this.auth.resendSignIn(challenge,request.socket.remoteAddress ?? 'unknown');
  }

  @Post('login/verify')
  @HttpCode(204)
  @Header('Cache-Control','no-store')
  async verifyLogin(@Req() request:IncomingMessage,@Res({passthrough:true}) response:ServerResponse,@Body() body:unknown) {
    verifyOrigin(request);
    const {challenge,code}=parse(staffOtpSchema,body);
    const token=await this.auth.verifySignIn(challenge,code,request.socket.remoteAddress ?? 'unknown');
    response.setHeader('Set-Cookie',sessionCookie(token,staffSessionDuration));
  }

  @Get('password-status')
  @Header('Cache-Control','no-store')
  passwordStatus(@Req() request:IncomingMessage) {
    return this.auth.passwordStatus(sessionToken(request));
  }

  @Post('first-password')
  @HttpCode(204)
  @Header('Cache-Control','no-store')
  async changeFirstPassword(@Req() request:IncomingMessage,@Res({passthrough:true}) response:ServerResponse,@Body() body:unknown) {
    verifyOrigin(request);
    const {password}=parse(z.object({password:passwordSchema}).strict(),body);
    await this.auth.changeFirstPassword(sessionToken(request),password);
    response.setHeader('Set-Cookie',sessionCookie('',0));
  }

  @Post('logout')
  @HttpCode(204)
  @Header('Cache-Control', 'no-store')
  async logout(@Req() request: IncomingMessage, @Res({ passthrough: true }) response: ServerResponse) {
    verifyOrigin(request);
    await this.auth.signOut(sessionToken(request));
    response.setHeader('Set-Cookie', sessionCookie('', 0));
  }

  @Get('me')
  @Header('Cache-Control', 'no-store')
  me(@Req() request: IncomingMessage) {
    return this.auth.getIdentity(sessionToken(request));
  }

  @Get('profile-photo')
  @Header('Cache-Control', 'no-store')
  photoStatus(@Req() request: IncomingMessage) {
    return this.auth.photoStatus(sessionToken(request));
  }

  @Post('profile-photo')
  @Header('Cache-Control', 'no-store')
  @HttpCode(204)
  async savePhoto(@Req() request: IncomingMessage, @Body() body: unknown) {
    verifyOrigin(request);
    await this.auth.savePhoto(sessionToken(request), parse(captureSchema, body).jpeg);
  }

  @Get('digital-id')
  @Header('Cache-Control', 'no-store')
  digitalId(@Req() request: IncomingMessage) {
    return this.auth.digitalId(sessionToken(request));
  }

  @Get('branches')
  @Header('Cache-Control', 'no-store')
  async branches(@Req() request: IncomingMessage) {
    return this.repository.listBranches(await this.me(request));
  }

  @Get('student-branches')
  @Header('Cache-Control', 'no-store')
  async studentBranches(@Req() request: IncomingMessage) {
    const actor = await this.me(request);
    if (actor.role === 'instructor') throw new ForbiddenException('Office access is required.');
    return this.repository.listBranches(actor, true);
  }

  @Get('overview')
  @Header('Cache-Control', 'no-store')
  async overview(@Req() request: IncomingMessage, @Query() query: unknown) {
    return this.overviewService.read(await this.me(request), parse(overviewQuery, query));
  }

  @Get('accounts')
  @Header('Cache-Control', 'no-store')
  async accounts(@Req() request: IncomingMessage) {
    await this.owner(request);
    return this.repository.listStaff();
  }

  @Get('instructor-vehicle-classes')
  @Header('Cache-Control','no-store')
  async instructorVehicleClasses(@Req() request:IncomingMessage) {
    await this.owner(request);
    return this.repository.listVehicleClasses();
  }

  @Post('branches')
  @Header('Cache-Control', 'no-store')
  async createBranch(@Req() request: IncomingMessage, @Body() body: unknown) {
    verifyOrigin(request);
    const actor = await this.owner(request);
    const { name } = parse(branchSchema, body);
    try {
      return await this.repository.createBranch(name, actor.id);
    } catch (error) {
      handleConflict(error);
    }
  }

  @Post('accounts')
  @Header('Cache-Control', 'no-store')
  async createAccount(@Req() request: IncomingMessage, @Body() body: unknown) {
    verifyOrigin(request);
    const actor = await this.owner(request);
    const { password, ...input } = parse(staffSchema, body);
    try {
      const staff=await this.repository.createStaff(input,await hashPassword(password),actor.id);
      return {...staff,delivery:await this.credentials.staff(input.email,input.mobile,password)};
    } catch (error) {
      handleConflict(error);
    }
  }

  @Post('accounts/:id/temporary-password')
  @Header('Cache-Control','no-store')
  async replaceTemporaryPassword(@Req() request:IncomingMessage,@Param('id') id:string,@Body() body:unknown) {
    verifyOrigin(request);
    const actor=await this.owner(request);
    const {password}=parse(z.object({password:temporaryStaffPasswordSchema}).strict(),body);
    const contact=await this.repository.replaceTemporaryPassword(parse(z.uuid(),id),await hashPassword(password),actor.id);
    return this.credentials.staff(contact.email,contact.mobile,password);
  }

  @Post('accounts/:id')
  async updateAccount(@Req() request: IncomingMessage, @Param('id') id: string, @Body() body: unknown) {
    verifyOrigin(request);
    const actor = await this.owner(request);
    try {
      return await this.repository.updateStaff(parse(z.uuid(), id), parse(staffEditSchema, body), actor.id);
    } catch (error) {
      handleConflict(error);
    }
  }

  @Get('students')
  @Header('Cache-Control', 'no-store')
  async students(@Req() request: IncomingMessage, @Query() query: unknown) {
    await this.studentManager(request);
    return this.repository.listStudents(parse(studentDirectorySchema, query));
  }

  @Post('students/:id')
  @Header('Cache-Control', 'no-store')
  async updateStudent(@Req() request: IncomingMessage, @Param('id') id: string, @Body() body: unknown) {
    verifyOrigin(request);
    const actor = await this.studentManager(request);
    try {
      const input=parse(studentEditSchema,body);
      const result=await this.registrationChanges.submit(actor,parse(registrationIdSchema,id),{fullName:input.fullName,initialsName:input.initialsName,email:input.email,personalPhone:input.mobile});
      return {id,...input,...result};
    } catch (error) {
      if ((error as { code?: string }).code === 'ER_DUP_ENTRY') throw new ConflictException('This mobile number is already used by another student account.');
      throw error;
    }
  }

  @Post('accounts/:id/instructor-title')
  async updateInstructorTitle(@Req() request: IncomingMessage, @Param('id') id: string, @Body() body: unknown) {
    verifyOrigin(request);
    const actor = await this.owner(request);
    const { instructorTitle } = parse(z.object({ instructorTitle: instructorTitleSchema }).strict(), body);
    return this.repository.updateInstructorTitle(parse(z.uuid(), id), instructorTitle, actor.id);
  }

  private async studentManager(request: IncomingMessage) {
    const actor = await this.me(request);
    if (actor.role !== 'owner' && actor.role !== 'main_office') throw new ForbiddenException('Student management access is required.');
    return actor;
  }

  private async owner(request: IncomingMessage) {
    const actor = await this.me(request);
    if (actor.role !== 'owner') throw new ForbiddenException('Owner access is required');
    return actor;
  }
}
