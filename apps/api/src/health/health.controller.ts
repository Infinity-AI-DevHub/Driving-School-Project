import { Controller, Get, ServiceUnavailableException } from '@nestjs/common';
import { Connections } from '../infrastructure/connections';

@Controller('health')
export class HealthController {
  constructor(private readonly connections: Connections) {}

  @Get('live')
  live() {
    return { status: 'ok' };
  }

  @Get('ready')
  async ready() {
    const results = await Promise.allSettled([
      this.connections.checkMysql(),
      this.connections.checkRedis(),
    ]);

    if (results.some((result) => result.status === 'rejected')) {
      throw new ServiceUnavailableException();
    }

    return { status: 'ok' };
  }
}
