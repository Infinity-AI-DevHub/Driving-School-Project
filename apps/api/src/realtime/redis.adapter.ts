import { INestApplication } from '@nestjs/common';
import { IoAdapter } from '@nestjs/platform-socket.io';
import { createAdapter } from '@socket.io/redis-adapter';
import type { Server, ServerOptions } from 'socket.io';
import { config } from '../infrastructure/config';
import { Connections } from '../infrastructure/connections';

export class RedisSocketAdapter extends IoAdapter {
  constructor(app: INestApplication, private readonly connections: Connections) {
    super(app);
  }

  createIOServer(port: number, options?: ServerOptions): Server {
    const socketOptions: Partial<ServerOptions> = {
      ...options,
      transports: ['websocket'],
      maxHttpBufferSize: 16_384,
      allowRequest: (request, callback) => {
        callback(null, request.headers.origin === config.WEB_ORIGIN);
      },
    };
    const server: Server = super.createIOServer(port, socketOptions);
    server.adapter(createAdapter(this.connections.publisher, this.connections.subscriber));
    return server;
  }
}
