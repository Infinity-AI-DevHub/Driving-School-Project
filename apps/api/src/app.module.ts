import { Module } from '@nestjs/common';
import { FleetModule } from './fleet/fleet.module';
import { HealthController } from './health/health.controller';
import { InfrastructureModule } from './infrastructure/infrastructure.module';
import { PaymentsModule } from './payments/payments.module';
import { PricingModule } from './pricing/pricing.module';
import { RegistrationModule } from './registration/registration.module';
import { StudentModule } from './student/student.module';
import { StaffModule } from './staff/staff.module';
import { InfrastructureGateway } from './realtime/infrastructure.gateway';

@Module({
  imports: [InfrastructureModule, StaffModule, RegistrationModule, PaymentsModule, StudentModule, FleetModule, PricingModule],
  controllers: [HealthController],
  providers: [InfrastructureGateway],
})
export class AppModule {}
