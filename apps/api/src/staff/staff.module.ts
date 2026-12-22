import { RegistrationChanges } from '../registration/record-changes';
import { CredentialsDelivery } from '../messaging/credentials-delivery';
import { StaffOtp } from './otp';
import { StaffOtpDelivery } from '../messaging/staff-otp-delivery';
import { MessagingModule } from '../messaging/messaging.module';
import { AttendanceController, EmployeeAttendance } from './attendance';
import { Module } from '@nestjs/common';
import { StaffAuth } from './auth';
import { StaffController } from './controller';
import { StaffOverview } from './overview';
import { StaffRepository } from './repository';

@Module({
  imports: [MessagingModule],
  controllers: [StaffController, AttendanceController],
  providers: [RegistrationChanges, EmployeeAttendance, StaffAuth, StaffRepository, StaffOverview, StaffOtp, StaffOtpDelivery, CredentialsDelivery],
  exports: [StaffAuth, RegistrationChanges],
})
export class StaffModule {}
