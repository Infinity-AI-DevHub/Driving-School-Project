import { Module } from '@nestjs/common';
import { HealthController } from './health/health.controller';
import { Connections } from './infrastructure/connections';
import { InfrastructureGateway } from './realtime/infrastructure.gateway';

@Module({
  controllers: [HealthController],
  providers: [Connections, InfrastructureGateway],
})
export class AppModule {}
