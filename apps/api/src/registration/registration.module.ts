import { CredentialsDelivery } from '../messaging/credentials-delivery';
import { Module } from '@nestjs/common';
import { MessagingModule } from '../messaging/messaging.module';
import { ExamSms } from './exam-sms';
import { LearningModule } from '../learning/learning';
import { PricingModule } from '../pricing/pricing.module';
import { StaffModule } from '../staff/staff.module';
import { RegistrationController } from './controller';
import { FrontDeskController, FrontDeskRecords } from './front-desk';
import { LearnerLocationsController } from './locations';
import { DmtUpdates } from './dmt-updates';
import { DmtCases } from './dmt-case';
import { DmtRepository } from './dmt-repository';
import { RegistrationRepository } from './repository';

@Module({
  imports: [StaffModule, MessagingModule, PricingModule, LearningModule],
  controllers: [RegistrationController, FrontDeskController, LearnerLocationsController],
  exports: [RegistrationRepository, DmtRepository],
  providers: [RegistrationRepository, DmtRepository, ExamSms, FrontDeskRecords, DmtCases,DmtUpdates, CredentialsDelivery],
})
export class RegistrationModule {}
