import { AttendanceController, EmployeeAttendance } from './attendance';
import { Module } from '@nestjs/common';
import { StaffAuth } from './auth';
import { StaffController } from './controller';
import { StaffOverview } from './overview';
import { StaffRepository } from './repository';

@Module({
  controllers: [StaffController, AttendanceController],
  providers: [EmployeeAttendance, StaffAuth, StaffRepository, StaffOverview],
  exports: [StaffAuth],
})
export class StaffModule {}
