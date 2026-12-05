import 'reflect-metadata';
import { Logger } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import helmet from 'helmet';
import { AppModule } from './app.module';
import { config } from './infrastructure/config';
import { Connections } from './infrastructure/connections';
import { RedisSocketAdapter } from './realtime/redis.adapter';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);
  try {
    const connections = app.get(Connections);
    await connections.connectRedis();

    app.setGlobalPrefix('api/v1');
    app.use(helmet());
    app.enableCors({ origin: config.WEB_ORIGIN, credentials: true });
    app.enableShutdownHooks();
    app.useWebSocketAdapter(new RedisSocketAdapter(app, connections));
    await app.listen(config.PORT, config.HOST);
  } catch {
    await app.close();
    throw new Error('API startup failed. Check Redis connectivity and the API listen address.');
  }
}

void bootstrap().catch((error: Error) => {
  Logger.error(error.message, undefined, 'Bootstrap');
  process.exitCode = 1;
});
