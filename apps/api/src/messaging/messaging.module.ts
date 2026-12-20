import { MailService } from './mail';
import { Injectable, Module, ServiceUnavailableException } from '@nestjs/common';
import { config } from '../infrastructure/config';
import { TextLkGateway } from './textlk';

@Injectable()
export class SmsService {
  private readonly gateway = config.SMS_PROVIDER === 'textlk' && config.TEXTLK_API_TOKEN && config.TEXTLK_SENDER_ID
    ? new TextLkGateway(config.TEXTLK_API_TOKEN, config.TEXTLK_SENDER_ID)
    : null;

  get enabled() {
    return this.gateway !== null;
  }

  getGateway() {
    if (!this.gateway) throw new ServiceUnavailableException('SMS sending is disabled');
    return this.gateway;
  }
}

@Module({ providers: [SmsService,MailService], exports: [SmsService,MailService] })
export class MessagingModule {}
