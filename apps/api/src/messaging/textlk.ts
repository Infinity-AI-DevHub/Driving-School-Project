import { z } from 'zod';

const sendUrl = 'https://app.text.lk/api/v3/sms/send';
const success = z.object({
  status: z.literal('success'),
  data: z.object({ uid: z.string().min(1).max(128) }),
});

type GatewayIssue = 'authentication' | 'recharge' | 'sender' | 'rate-limit' | 'provider' | 'connection' | 'response' | 'rejected';
type Balance = { state:'ready'; units:number | null; expires:string | null } | { state:GatewayIssue };

function issueFor(status: number, body: unknown): GatewayIssue {
  const { message } = z.object({ message:z.string().optional() }).safeParse(body).data ?? {};
  if (status === 401 || status === 403 || /credentials|unauthenticated|invalid.*token/i.test(message ?? '')) return 'authentication';
  if (status === 402 || /balance|insufficient credit|expired/i.test(message ?? '')) return 'recharge';
  if (/sender/i.test(message ?? '')) return 'sender';
  if (status === 429) return 'rate-limit';
  if (status >= 500) return 'provider';
  if (status === 408) return 'connection';
  return status >= 400 ? 'rejected' : 'response';
}

export type SmsResult =
  | { status: 'accepted'; providerReference: string }
  | { status: 'rejected' | 'unknown' };

export function sriLankanMobile(value: string) {
  const compact = value.trim().replace(/[ ()-]/g, '').replace(/^\+/, '');
  if (/^07\d{8}$/.test(compact)) return `94${compact.slice(1)}`;
  if (/^7\d{8}$/.test(compact)) return `94${compact}`;
  if (/^947\d{8}$/.test(compact)) return compact;
  if (/^00947\d{8}$/.test(compact)) return compact.slice(2);
  return null;
}

export class TextLkGateway {
  private pendingBalance?: Promise<Balance>;
  private cachedBalance?: { until:number; value:Balance };
  private lastFailure?: { issue:GatewayIssue; at:string; uncertain:boolean };

  async diagnostics() {
    if (!this.cachedBalance || this.cachedBalance.until <= Date.now()) {
      this.pendingBalance ??= this.readBalance().then((value) => {
        this.cachedBalance = { until:Date.now()+25_000,value };
        return value;
      }).finally(() => { this.pendingBalance = undefined; });
      await this.pendingBalance;
    }
    return { balance:this.cachedBalance?.value ?? { state:'response' }, lastFailure:this.lastFailure };
  }

  private async readBalance(): Promise<Balance> {
    try {
      const response = await this.request('https://app.text.lk/api/v3/balance', {
        redirect:'error', signal:AbortSignal.timeout(7000), headers:{ Authorization:`Bearer ${this.token}`, Accept:'application/json' },
      });
      const body:unknown = await response.json().catch(() => null);
      const parsed = z.object({ status:z.literal('success'), data:z.object({
        remaining_balance:z.union([z.number(),z.string()]), expired_on:z.string().max(100).nullish(),
      }) }).safeParse(body);
      if (!response.ok || !parsed.success) return { state:issueFor(response.status,body) };
      const raw = String(parsed.data.data.remaining_balance).trim();
      const units = /^\d+$|^\d{1,3}(?:,\d{3})+$/.test(raw) ? Number(raw.replaceAll(',','')) : NaN;
      if (!Number.isSafeInteger(units) && raw.toLowerCase() !== 'unlimited') return { state:'response' };
      return { state:'ready', units:Number.isSafeInteger(units) ? units : null, expires:parsed.data.data.expired_on ?? null };
    } catch { return { state:'connection' }; }
  }

  constructor(private readonly token: string, private readonly sender: string, private readonly request = fetch) {}

  async send(recipient: string, message: string): Promise<SmsResult> {
    try {
      const response = await this.request(sendUrl, {
        method: 'POST',
        redirect: 'error',
        signal: AbortSignal.timeout(7000),
        headers: {
          Authorization: `Bearer ${this.token}`,
          Accept: 'application/json',
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ recipient, sender_id: this.sender, type: 'plain', message }),
      });
      const body: unknown = await response.json().catch(() => null);
      const accepted = success.safeParse(body);
      const queued = z.object({ status:z.literal(true), data:z.object({ sms_id:z.string().min(1).max(128) }) }).safeParse(body);
      if (response.ok && (accepted.success || queued.success)) {
        this.lastFailure = undefined;
        this.cachedBalance = undefined;
        return { status: 'accepted', providerReference: accepted.success ? accepted.data.data.uid : queued.data!.data.sms_id };
      }
      const rejected = (response.status >= 400 && response.status < 500 && response.status !== 408) ||
          (response.ok && z.object({ status: z.union([z.literal('error'),z.literal(false)]) }).safeParse(body).success);
      const issue = issueFor(response.status,body);
      this.lastFailure = { issue:rejected && issue==='response' ? 'rejected' : issue, at:new Date().toISOString(), uncertain:!rejected };
      if (issue === 'recharge') this.cachedBalance = undefined;
      return { status:rejected ? 'rejected' : 'unknown' };
    } catch {
      this.lastFailure = { issue:'connection', at:new Date().toISOString(), uncertain:true };
      return { status: 'unknown' };
    }
  }
}
