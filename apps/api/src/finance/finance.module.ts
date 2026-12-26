import { Body, Controller, ForbiddenException, Get, Header, HttpCode, Module, Param, Post, Query, Req, Res } from '@nestjs/common';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { z } from 'zod';
import { StaffAuth } from '../staff/auth';
import { parse, sessionToken, verifyOrigin } from '../staff/http';
import { StaffModule } from '../staff/staff.module';
import { account, bill, branchExpense, entry, match, newCategory, report, reverse, source, sourceId } from './contracts';
import { FinanceRepository } from './repository';

const identifier = z.uuid();
const scope = z.object({ branch: z.union([identifier,z.literal('central')]).optional() }).strict();
const revision = z.object({ revision:z.number().int().min(1).max(4294967294) }).strict();

function csv(value: unknown) {
  const raw = value == null ? '' : String(value);
  const text = typeof value === 'string' && (/^[\s]*[=+@-]/.test(raw) || /^[\t\r\n]/.test(raw)) ? "'" + raw : raw;
  return '"' + text.replaceAll('"','""') + '"';
}

@Controller('staff/finance')
class FinanceController {
  constructor(private readonly auth:StaffAuth,private readonly finance:FinanceRepository) {}

  @Get('settings')
  @Header('Cache-Control','no-store')
  async settings(@Req() req:IncomingMessage) {
    await this.owner(req);
    return this.finance.settings();
  }

  @Get('ledger')
  @Header('Cache-Control','no-store')
  async ledger(@Req() req:IncomingMessage,@Query() query:unknown) {
    await this.owner(req);
    return this.finance.ledger(parse(report,query));
  }

  @Get('export')
  @Header('Cache-Control','no-store')
  async export(@Req() req:IncomingMessage,@Query() query:unknown,@Res() response:ServerResponse) {
    await this.owner(req);
    const filters = parse(report,query);
    const { items } = await this.finance.ledger(filters,true);
    const columns = ['Date','Recorded date','Branch','Direction','Amount (LKR)','Account movement (LKR)','Settlement','Source','Source ID','Category','Account','Description','Reference','Staff','Statement reference','Reconciled date'];
    const rows = items.map((r) => [r.date,r.recordedOn,r.branchName,r.direction,Number(r.amount)/100,Number(r.amount)*r.polarity/100,r.settled?'Settled':'Awaiting confirmation',
      r.source,r.id,r.categoryName,r.accountName,r.description,r.reference,r.actor,r.statementReference,r.reconciledOn]);
    response.setHeader('Content-Type','text/csv; charset=utf-8');
    response.setHeader('Content-Disposition',`attachment; filename="finance-${filters.from}-${filters.to}.csv"`);
    response.end('\ufeff'+[columns,...rows].map((row) => row.map(csv).join(',')).join('\r\n'));
  }

  @Get('obligations')
  @Header('Cache-Control','no-store')
  async liabilities(@Req() req:IncomingMessage,@Query() query:unknown) {
    await this.owner(req);
    return this.finance.liabilities(parse(scope,query).branch);
  }

  @Post('accounts')
  @HttpCode(204)
  async addAccount(@Req() req:IncomingMessage,@Body() body:unknown) {
    const actor = await this.owner(req,true);
    await this.finance.addAccount(parse(account,body),actor);
  }

  @Post('categories')
  @HttpCode(204)
  async addCategory(@Req() req:IncomingMessage,@Body() body:unknown) {
    const actor = await this.owner(req,true);
    await this.finance.addCategory(parse(newCategory,body),actor);
  }

  @Post('bills')
  @HttpCode(204)
  async addBill(@Req() req:IncomingMessage,@Body() body:unknown) {
    const actor = await this.owner(req,true);
    await this.finance.addBill(parse(bill,body),actor);
  }

  @Post('bills/:id/void')
  @HttpCode(204)
  async voidBill(@Req() req:IncomingMessage,@Param('id') id:string) {
    const actor = await this.owner(req,true);
    await this.finance.voidBill(parse(identifier,id),actor);
  }

  @Post('entries')
  @HttpCode(204)
  async record(@Req() req:IncomingMessage,@Body() body:unknown) {
    const actor = await this.owner(req,true);
    await this.finance.record(parse(entry,body),actor);
  }

  @Post('entries/:id/reverse')
  @HttpCode(204)
  async reverse(@Req() req:IncomingMessage,@Param('id') id:string,@Body() body:unknown) {
    const actor = await this.owner(req,true);
    await this.finance.reverse(parse(identifier,id),parse(reverse,body),actor);
  }

  @Post('matches/:source/:id')
  @HttpCode(204)
  async reconcile(@Req() req:IncomingMessage,@Param('source') type:string,@Param('id') id:string,@Body() body:unknown) {
    const actor = await this.owner(req,true);
    await this.finance.reconcile(parse(source,type),parse(sourceId,id),parse(match,body),actor);
  }

  @Post('matches/:source/:id/remove')
  @HttpCode(204)
  async unmatch(@Req() req:IncomingMessage,@Param('source') type:string,@Param('id') id:string,@Body() body:unknown) {
    const actor = await this.owner(req,true);
    await this.finance.removeMatch(parse(source,type),parse(sourceId,id),parse(revision,body).revision,actor);
  }

  @Get('receipts/:source/:id')
  @Header('Cache-Control','no-store')
  async receipt(@Req() req:IncomingMessage,@Param('source') type:string,@Param('id') id:string) {
    await this.owner(req);
    return this.finance.receipt(parse(source,type),parse(sourceId,id));
  }

  @Get('branch-expenses/:branch')
  @Header('Cache-Control','no-store')
  async branchExpenseOptions(@Req() req:IncomingMessage,@Param('branch') value:string) {
    const branch=parse(identifier,value);
    await this.expenseActor(req,branch);
    return this.finance.branchExpenseOptions(branch);
  }

  @Post('branch-expenses/:branch')
  @HttpCode(204)
  @Header('Cache-Control','no-store')
  async recordBranchExpense(@Req() req:IncomingMessage,@Param('branch') value:string,@Body() body:unknown) {
    verifyOrigin(req);
    const branch=parse(identifier,value);
    const actor=await this.expenseActor(req,branch);
    await this.finance.recordBranchExpense(branch,parse(branchExpense,body),actor.id);
  }

  private async expenseActor(req:IncomingMessage,branch:string) {
    const actor=await this.auth.sessionIdentity(sessionToken(req));
    if (actor.role!=='owner' && (!(actor.role==='main_office' || actor.role==='front_desk') || !actor.branchIds.includes(branch))) {
      throw new ForbiddenException('Expense recording is limited to your assigned branch.');
    }
    return actor;
  }

  private async owner(req:IncomingMessage,write=false) {
    if (write) verifyOrigin(req);
    const actor = await this.auth.sessionIdentity(sessionToken(req));
    if (actor.role!=='owner') throw new ForbiddenException('Owner access is required for finance.');
    return actor.id;
  }
}

@Module({ imports:[StaffModule],controllers:[FinanceController],providers:[FinanceRepository] })
export class FinanceModule {}
