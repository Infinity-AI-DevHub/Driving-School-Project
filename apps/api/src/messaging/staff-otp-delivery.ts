import { staffOtpEmail } from './email-templates';
import { Injectable, ServiceUnavailableException } from '@nestjs/common';
import { SmsService } from './messaging.module';
import { MailService } from './mail';

@Injectable()
export class StaffOtpDelivery {
  constructor(private readonly sms:SmsService,private readonly mail:MailService) {}

  get enabled() { return this.mail.enabled && this.sms.enabled; }

  async send(email:string,mobile:string,code:string,purpose:'signin'|'reset'='signin') {
    if (!this.enabled) throw new ServiceUnavailableException('Staff verification is temporarily unavailable.');
    const message=`Ruwansiri Driving School ${purpose === 'reset' ? 'password reset' : 'sign-in'} code: ${code}. Expires in 5 minutes. Never share this code.`;
    const emailMessage=staffOtpEmail(code,purpose);
    const [mail,sms]=await Promise.allSettled([
      this.mail.send(email,emailMessage.subject,emailMessage.text,emailMessage.html),
      this.sms.getGateway().send(mobile,message),
    ]);
    if (mail.status!=='fulfilled' || mail.value!=='accepted' || sms.status!=='fulfilled' || sms.value.status!=='accepted') {
      throw new ServiceUnavailableException('Staff verification is temporarily unavailable.');
    }
  }
}
