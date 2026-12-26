import { PasswordRecoveryModule } from './auth/password-recovery';
import { Module } from '@nestjs/common';
import { OwnerIdentityController } from './auth/owner-identity.controller';
import { SettingsModule } from './auth/account-settings';
import { GpsModule } from './gps/gps.module';
import { SmsCenterModule } from './messaging/sms-center';
import { FeedbackModule } from './feedback/feedback.module';
import { FinanceModule } from './finance/finance.module';
import { FleetModule } from './fleet/fleet.module';
import { HrModule } from './hr/hr.module';
import { HealthController } from './health/health.controller';
import { InfrastructureModule } from './infrastructure/infrastructure.module';
import { PaymentsModule } from './payments/payments.module';
import { PricingModule } from './pricing/pricing.module';
import { RegistrationModule } from './registration/registration.module';
import { StudentModule } from './student/student.module';
import { StaffModule } from './staff/staff.module';
import { InfrastructureGateway } from './realtime/infrastructure.gateway';

@Module({
  imports: [InfrastructureModule, PasswordRecoveryModule, StaffModule, RegistrationModule, PaymentsModule, StudentModule, FleetModule, PricingModule, SettingsModule, GpsModule, SmsCenterModule, HrModule, FinanceModule, FeedbackModule],
  controllers: [HealthController, OwnerIdentityController],
  providers: [InfrastructureGateway],
})
export class AppModule {}
