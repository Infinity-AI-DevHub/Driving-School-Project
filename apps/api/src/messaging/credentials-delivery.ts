import { credentialEmail } from './email-templates';
import { Injectable } from '@nestjs/common';
import { config } from '../infrastructure/config';
import { MailService } from './mail';
import { SmsService } from './messaging.module';
import { studentLogin } from './sms-templates';

@Injectable()
export class CredentialsDelivery {
  constructor(private readonly sms:SmsService,private readonly mail:MailService) {}

  private async deliver(email:string|null,mobile:string,emailMessage:{subject:string;text:string;html:string},message:string) {
    const [smsStatus,emailStatus]=await Promise.all([
      this.sms.enabled ? this.sms.getGateway().send(mobile,message).then(result=>result.status).catch(()=> 'unknown' as const) : Promise.resolve('disabled' as const),
      this.mail.send(email,emailMessage.subject,emailMessage.text,emailMessage.html),
    ]);
    return {smsStatus,emailStatus};
  }

  staff(email:string,mobile:string,password:string) {
    const portal=new URL('/login',config.WEB_ORIGIN).href;
    const message=[`Welcome to Ruwansiri Driving School.`,portal,`Email: ${email}`,`Mobile: 0${mobile.slice(2)}`,`Temporary password: ${password}`,'Sign in with your email, verify the code, change your password and sign in again.'].join('\n');
    return this.deliver(email,mobile,credentialEmail('staff','en',portal,email,'0'+mobile.slice(2),password),message);
  }

  student(email:string|null,mobile:string,medium:unknown,password:string) {
    const loginUrl=config.STUDENT_LOGIN_URL ?? new URL('/login',config.WEB_ORIGIN).href;
    const message=studentLogin(medium,loginUrl,'0'+mobile.slice(2),password);
    return this.deliver(email,mobile,credentialEmail('student',medium,loginUrl,email,'0'+mobile.slice(2),password),message);
  }
}
