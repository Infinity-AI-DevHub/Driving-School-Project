import { staffOtpEmail } from './email-templates';
import { Injectable, ServiceUnavailableException } from '@nestjs/common';
import { SmsService } from './messaging.module';
import { MailService } from './mail';

@Injectable()
export class StaffOtpDelivery {
  constructor(private readonly sms:SmsService,private readonly mail:MailService) {}

  async send(email:string,mobile:string,code:string) {
    if (!this.mail.enabled || !this.sms.enabled) throw new ServiceUnavailableException('Staff verification is temporarily unavailable.');
    const message=`Ruwansiri Driving School sign-in code: ${code}. Expires in 5 minutes. Never share this code.`;
    const emailMessage=staffOtpEmail(code);
    const [mail,sms]=await Promise.allSettled([
      this.mail.send(email,emailMessage.subject,emailMessage.text,emailMessage.html),
      this.sms.getGateway().send(mobile,message),
    ]);
    if (mail.status!=='fulfilled' || mail.value!=='accepted' || sms.status!=='fulfilled' || sms.value.status!=='accepted') {
      throw new ServiceUnavailableException('Staff verification is temporarily unavailable.');
    }
  }
}
