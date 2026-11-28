import { OnGatewayConnection, WebSocketGateway } from '@nestjs/websockets';
import type { Socket } from 'socket.io';

@WebSocketGateway({ namespace: '/infrastructure' })
export class InfrastructureGateway implements OnGatewayConnection {
  handleConnection(client: Socket) {
    client.emit('infrastructure:ready');
  }
}
