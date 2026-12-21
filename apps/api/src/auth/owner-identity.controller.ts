import { Body, Controller, ForbiddenException, Get, Header, HttpCode, Param, Post, Req } from '@nestjs/common';
import type { IncomingMessage } from 'node:http';
import { z } from 'zod';
import { Connections } from '../infrastructure/connections';
import { registrationIdSchema } from '../registration/contracts';
import { StaffAuth } from '../staff/auth';
import { parse, sessionToken, verifyOrigin } from '../staff/http';
import { StudentAuth } from '../student/student.module';
import { requestProfileRecapture } from './profile-photo';

const targetSchema = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('staff'), id: z.uuid() }).strict(),
  z.object({ kind: z.literal('student'), id: registrationIdSchema }).strict(),
]);
const batchSchema = z.object({ targets: z.array(targetSchema).min(1).max(50) }).strict()
  .refine(({ targets }) => new Set(targets.map(({ kind, id }) => `${kind}:${id.toLowerCase()}`)).size === targets.length);
type Target = z.infer<typeof targetSchema>;

@Controller('identity/owner')
export class OwnerIdentityController {
  constructor(private readonly staff: StaffAuth, private readonly students: StudentAuth, private readonly connections: Connections) {}

  @Get(':kind/:id')
  @Header('Cache-Control', 'no-store')
  async card(@Req() request: IncomingMessage, @Param('kind') kind: string, @Param('id') id: string) {
    const target = parse(targetSchema, { kind, id });
    const actor = await this.manager(request, [target]);
    const card = await this.load(target);
    await this.audit(actor.id, [target]);
    return card;
  }

  @Post(':kind/:id/recapture')
  @HttpCode(204)
  @Header('Cache-Control', 'no-store')
  async recapture(@Req() request: IncomingMessage, @Param('kind') kind: string, @Param('id') id: string) {
    verifyOrigin(request);
    const target = parse(targetSchema, { kind, id });
    const actor = await this.manager(request, [target]);
    await requestProfileRecapture(this.connections.mysql, target.kind, target.id, actor.id);
  }

  @Post('batch')
  @HttpCode(200)
  @Header('Cache-Control', 'no-store')
  async batch(@Req() request: IncomingMessage, @Body() body: unknown) {
    verifyOrigin(request);
    const { targets } = parse(batchSchema, body);
    const actor = await this.manager(request, targets);
    const cards = [];
    for (const target of targets) {
      cards.push({ ...target, card: await this.load(target) });
    }
    await this.audit(actor.id, targets);
    return { cards };
  }

  private async manager(request: IncomingMessage, targets: Target[]) {
    const actor = await this.staff.getIdentity(sessionToken(request));
    if (actor.role !== 'owner' && (actor.role !== 'main_office' || targets.some(target => target.kind !== 'student'))) throw new ForbiddenException('Account identity management access is required.');
    return actor;
  }

  private load({ kind, id }: Target) {
    return kind === 'staff' ? this.staff.digitalIdForAccount(id) : this.students.digitalIdForAccount(id);
  }

  private async audit(actor: string, targets: Target[]) {
    await this.connections.mysql.execute(
      `INSERT INTO staff_audit (actor_id,action,target_id,occurred_at) VALUES ${targets.map(() => '(?,?,?,UTC_TIMESTAMP())').join(',')}`,
      targets.flatMap(({ kind, id }) => [actor, `digital_id.${kind}.viewed`, id]));
  }
}
