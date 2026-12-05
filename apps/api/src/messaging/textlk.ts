import { z } from 'zod';

const sendUrl = 'https://app.text.lk/api/v3/sms/send';
const success = z.object({
  status: z.literal('success'),
  data: z.object({ uid: z.string().min(1).max(128) }),
});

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
      if (response.ok && accepted.success) {
        return { status: 'accepted', providerReference: accepted.data.data.uid };
      }
      if ((response.status >= 400 && response.status < 500 && response.status !== 408) ||
          (response.ok && z.object({ status: z.literal('error') }).safeParse(body).success)) {
        return { status: 'rejected' };
      }
      return { status: 'unknown' };
    } catch {
      return { status: 'unknown' };
    }
  }
}
