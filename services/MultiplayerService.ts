import { PlayerProfile } from '../types';

export type MessageType = 
  | 'JOIN_ROOM' 
  | 'ROOM_STATE' 
  | 'PLAYER_JOINED' 
  | 'PLAYER_LEFT'
  | 'PLAYER_UPDATE' 
  | 'START_GAME' 
  | 'HOST_STATE' 
  | 'UPDATE_PLAYER'
  | 'STATUS' 
  | 'ERROR' 
  | 'SERVER_INFO';

export interface MultiplayerMessage {
  type: MessageType;
  payload: any;
}

class MultiplayerService {
  private ws: WebSocket | null = null;
  private listeners: Map<MessageType, Function[]> = new Map();
  public playerId: string = '';
  public isHost: boolean = false;
  private NativeWebSocket: typeof WebSocket | null = null;
  public serverInstanceId: string = '';
  
  constructor() {
     this.initCleanSocket();
  }

  private initCleanSocket() {
      try {
          if (typeof window !== 'undefined') {
              // Create iframe attached to document element (root) to ensure it exists
              const iframe = document.createElement('iframe');
              iframe.style.display = 'none';
              const root = document.documentElement || document.body;
              if (root) {
                  root.appendChild(iframe);
                  // Grab the native WebSocket
                  this.NativeWebSocket = (iframe.contentWindow as any).WebSocket;
                  root.removeChild(iframe);
                  console.log('[Multiplayer] Acquired clean WebSocket.');
              }
          }
      } catch (e) {
          console.warn('[Multiplayer] Failed to acquire native WebSocket, using global.');
          this.NativeWebSocket = WebSocket;
      }
  }

  private getServerUrl() {
      const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const host = window.location.host;
      return `${protocol}//${host}/ws`;
  }

  connect(roomId: string, playerProfile: PlayerProfile) {
    this.disconnect();
    
    this.playerId = playerProfile.id;
    this.isHost = playerProfile.isHost;
    
    const url = this.getServerUrl();
    this.notify('STATUS', 'Connecting...');

    try {
        const SocketConstructor = this.NativeWebSocket || WebSocket;
        this.ws = new SocketConstructor(url);

        this.ws.onopen = () => {
            console.log('[WS] Connected');
            this.notify('STATUS', 'Connected');
            
            // Send Join Command immediately with full profile
            this.sendInternal({
                type: 'JOIN_ROOM',
                payload: { roomId, player: playerProfile }
            });
        };

        this.ws.onmessage = (event) => {
            try {
                const msg = JSON.parse(event.data) as MultiplayerMessage;
                
                if (msg.type === 'SERVER_INFO') {
                    this.serverInstanceId = msg.payload.instanceId;
                    this.notify('SERVER_INFO', msg.payload);
                } else {
                    this.notify(msg.type, msg.payload);
                }
            } catch (e) {
                console.error('[WS] Parse error', e);
            }
        };

        this.ws.onclose = (e) => {
            console.log(`[WS] Closed: ${e.code}`);
            this.notify('ERROR', 'Disconnected');
        };

        this.ws.onerror = (err) => {
            console.error('[WS] Error', err);
            this.notify('ERROR', 'Connection Error');
        };

    } catch (e) {
        console.error(e);
        this.notify('ERROR', 'Socket Init Failed');
    }
  }

  disconnect() {
    if (this.ws) {
        this.ws.close();
        this.ws = null;
    }
    this.listeners.clear();
  }

  private sendInternal(data: any) {
      if (this.ws && this.ws.readyState === 1) {
          this.ws.send(JSON.stringify(data));
      }
  }

  // Generic send
  send(type: MessageType, payload: any) {
    this.sendInternal({ type, payload });
  }

  updateMyProfile(payload: Partial<PlayerProfile>) {
      this.sendInternal({ type: 'UPDATE_PLAYER', payload });
  }

  on(type: MessageType, callback: Function) {
    if (!this.listeners.has(type)) {
      this.listeners.set(type, []);
    }
    this.listeners.get(type)?.push(callback);
  }
  
  off(type: MessageType, callback: Function) {
      const list = this.listeners.get(type);
      if (list) {
          this.listeners.set(type, list.filter(cb => cb !== callback));
      }
  }

  private notify(type: MessageType, payload: any) {
    this.listeners.get(type)?.forEach(cb => cb(payload));
  }
}

export const multiplayerService = new MultiplayerService();