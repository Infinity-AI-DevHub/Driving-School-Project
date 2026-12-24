import { GpsModule } from '../gps/gps.module';
import { StudentReport } from './student-report';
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
  imports: [GpsModule, StaffModule, MessagingModule, PricingModule, LearningModule],
  controllers: [RegistrationController, FrontDeskController, LearnerLocationsController],
  exports: [StudentReport, RegistrationRepository, DmtRepository],
  providers: [StudentReport, RegistrationRepository, DmtRepository, ExamSms, FrontDeskRecords, DmtCases,DmtUpdates, CredentialsDelivery],
})
export class RegistrationModule {}
