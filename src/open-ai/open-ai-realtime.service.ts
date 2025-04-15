import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { WebSocket } from 'ws';

export type VOICES = 'alloy' | 'echo' | 'fable' | 'onyx' | 'nova' | 'shimmer';

@Injectable()
export class OpenAIRealtimeService {

  private readonly logger = new Logger(OpenAIRealtimeService.name);
  private VOICE: VOICES;

  private ws: WebSocket;

  constructor(private configService: ConfigService) {
    this.VOICE = configService.get<VOICES>('openai.voice') || 'shimmer';
  }

  public initialize(): void {
    const API_KEY = this.configService.get<string>('openai.api_key');
    const MODEL = this.configService.get<string>('openai.model');
    
    this.ws = new WebSocket(`wss://api.openai.com/v1/realtime?model=${MODEL}`, {
        headers: {
            Authorization: `Bearer ${API_KEY}`,
            "OpenAI-Beta": "realtime=v1"
        }
    });
    this.ws.on('close', () => {
        this.logger.log('Disconnected from the OpenAI Realtime API');
    });
  
    this.ws.on('error', (error) => {
        this.logger.error('Error in the OpenAI WebSocket:', error);
    });
    return this.ws;
  }

  public async getSession(instructions: string): Promise<Response> {
    return await fetch('https://api.openai.com/v1/realtime/sessions', {
        method: 'POST',
        headers: {
            Authorization: `Bearer ${this.configService.get<string>('openai.api_key')}`,
            'Content-Type': 'application/json'
        },
        body: JSON.stringify({
            voice: this.VOICE,
            model: this.configService.get<string>('openai.model'),
            instructions,
            temperature: 0.8,
            turn_detection: { type: 'server_vad' }
        })
    })
  }

  public websocket() {
    return this.ws;
  }

  public getVoice() {
    return this.VOICE;
  }

  public setVoice(voice: VOICES) {
    this.VOICE = voice;
  }
}
