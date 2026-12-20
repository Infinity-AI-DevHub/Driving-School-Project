import { Injectable } from '@nestjs/common';
import { resolve } from 'node:path';
import nodemailer from 'nodemailer';
import { z } from 'zod';
import { config } from '../infrastructure/config';

export type MailStatus='accepted'|'failed'|'disabled'|'missing';

@Injectable()
export class MailService {
  private readonly transport=config.STAFF_OTP_SMTP_PASSWORD ? nodemailer.createTransport({
    host:config.STAFF_OTP_SMTP_HOST,port:config.STAFF_OTP_SMTP_PORT,
    secure:config.STAFF_OTP_SMTP_PORT===465,requireTLS:config.STAFF_OTP_SMTP_PORT===587,
    auth:{user:config.STAFF_OTP_SMTP_USER,pass:config.STAFF_OTP_SMTP_PASSWORD},
    connectionTimeout:8000,greetingTimeout:8000,socketTimeout:12000,
    tls:{minVersion:'TLSv1.2',rejectUnauthorized:true},
  }) : null;

  get enabled() { return this.transport!==null; }

  async send(email:string|null|undefined,subject:string,text:string,html?:string):Promise<MailStatus> {
    if (!email || !z.email().safeParse(email).success) return 'missing';
    if (!this.transport) return 'disabled';
    try {
      const outcome=await this.transport.sendMail({from:{name:'Ruwansiri Driving School',address:config.STAFF_OTP_SMTP_USER},to:email,subject,text,html,
        ...(html?.includes('cid:ruwansiri-car') && {attachments:[{filename:'ruwansiri-car.png',path:resolve(__dirname,'../../src/messaging/email-car.png'),cid:'ruwansiri-car'}]})});
      return outcome.accepted.length===1 ? 'accepted' : 'failed';
    } catch { return 'failed'; }
  }
}
