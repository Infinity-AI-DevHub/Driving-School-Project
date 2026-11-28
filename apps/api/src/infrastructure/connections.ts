import { Injectable, Logger, OnApplicationShutdown } from '@nestjs/common';
import { createPool } from 'mysql2/promise';
import { createClient } from 'redis';
import { config } from './config';

@Injectable()
export class Connections implements OnApplicationShutdown {
  private readonly logger = new Logger(Connections.name);
  private readonly mysql = createPool({
    uri: config.DATABASE_URL,
    connectionLimit: 10,
    connectTimeout: 2000,
    waitForConnections: false,
  });

  readonly publisher = createClient({
    url: config.REDIS_URL,
    disableOfflineQueue: true,
    socket: {
      connectTimeout: 2000,
      reconnectStrategy: (retries) => this.redisStarted ? Math.min(250 * (retries + 1), 3000) : false,
    },
  });

  readonly subscriber = this.publisher.duplicate();
  private redisStarted = false;

  constructor() {
    this.publisher.on('error', () => this.logger.warn('Redis publisher connection error'));
    this.subscriber.on('error', () => this.logger.warn('Redis subscriber connection error'));
  }

  async connectRedis() {
    await Promise.all([this.publisher.connect(), this.subscriber.connect()]);
    this.redisStarted = true;
  }

  async checkMysql() {
    await this.mysql.query({ sql: 'SELECT 1', timeout: 2000 });
  }

  async checkRedis() {
    if (!this.publisher.isReady || !this.subscriber.isReady) {
      throw new Error('Redis is unavailable');
    }
    await this.publisher.withCommandOptions({ abortSignal: AbortSignal.timeout(2000) }).ping();
  }

  async onApplicationShutdown() {
    if (this.subscriber.isOpen) this.subscriber.destroy();
    if (this.publisher.isOpen) this.publisher.destroy();
    await this.mysql.end();
  }
}
