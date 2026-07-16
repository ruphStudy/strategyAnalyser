import { WebSocketGateway, WebSocketServer } from '@nestjs/websockets';
import { Server } from 'socket.io';
import { MarketStateSnapshot } from './market-state.service';

@WebSocketGateway({
  cors: {
    origin: 'http://localhost:5173',
    credentials: true,
  },
})
export class MarketGateway {
  @WebSocketServer()
  private server: Server;

  broadcastMarketState(snapshot: MarketStateSnapshot): void {
    this.server?.emit('market:state', snapshot);
  }
}