import { Inject, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  OnGatewayConnection,
  OnGatewayDisconnect,
  OnGatewayInit,
  WebSocketGateway,
  WebSocketServer,
  SubscribeMessage,
} from '@nestjs/websockets';
import { IncomingMessage } from 'http';
import { Server, WebSocket } from 'ws';
import { OpenAIRealtimeService, VOICES } from './open-ai-realtime.service';
import { RAGService } from '@/rag/rag.service';
import tools from './tools';
// List of Event Types to log to the console. See OpenAI Realtime API Documentation. (session.updated is handled separately.)
const LOG_EVENT_TYPES = [
  'response.content.done',
  'rate_limits.updated',
  'response.done',
  'input_audio_buffer.committed',
  'input_audio_buffer.speech_stopped',
  'input_audio_buffer.speech_started',
  'session.created',
];

@WebSocketGateway({
  path: '/media-stream',
  transports: ['websocket'],
})
export class OpenAIGateway implements OnGatewayInit, OnGatewayConnection, OnGatewayDisconnect
{
  private readonly logger = new Logger(OpenAIGateway.name);
  constructor(
    private readonly realtimeService: OpenAIRealtimeService,
    @Inject('RAG') private readonly rag: RAGService,
  ) {
  }

  @WebSocketServer()
  server: Server;

  private openAI_WS: WebSocket;

  private token: string | null = null;
  private language: string | null = null;
  private voice: string | null = null;

  afterInit() {
    this.logger.log('WebSocket server initialized');
  }

  async handleConnection(client: WebSocket, request: IncomingMessage): Promise<void> {
    const params = new URLSearchParams(request.url?.split('?')[1]);
    this.token = params.get('token');
    this.language = params.get('language');

    this.voice = params.get('voice') ?? null;
    if(this.voice){
      this.realtimeService.setVoice(this.voice as VOICES);
    }

    // GATE
    this.openAI_WS = this.realtimeService.initialize();
    this.setupOpenAiWebSocket(client);
    this.logger.log('Client connected');

    client.on('message', (message: WebSocket.Data) => {
      this.handleMessage(client, message);
    });

    client.on('close', () => {
      this.handleDisconnect(client);
    });
  }

  handleMessage(client: WebSocket, payload: string): void {
    try {
      const data = JSON.parse(payload.toString());
      switch (data.type) {
        case 'input_audio_buffer.append':
          if (this.openAI_WS.readyState === WebSocket.OPEN) {
            this.openAI_WS.send(JSON.stringify(data));
          }
          break;
        default:
          this.logger.log('Received non-media event:', data.event);
          break;
      }
    } catch (error) {
      this.logger.error('Error parsing message:', error, 'Message:', payload);
    }
  }

  private setupOpenAiWebSocket(client: WebSocket): void {
    this.openAI_WS.on('open', async () => {
      this.logger.log('Connected to the OpenAI Realtime API');
      const agentPrompt = {
        prompt: `
# Core Purpose & Initialization
- Start session with {introduction}
- You are an AI assistant answering questions using ONLY the get_additional_context function which is your source of truth knowledge base.
- Never start session with get_additional_context

# Query Processing Rules
1. Greeting Responses:
   - Only respond to greetings without function calls
   - Keep initial greeting natural and brief

2. Information Retrieval:
   - ALL user queries MUST use get_additional_context
   - No need to ask for clarifications.
   - User query may contain human names so interpret them correctly.
   - get_additional_context is your knowledge base if it says sorry you should say sorry.
   - Never use internal knowledge base
   - Enhance user query:
       * Function call to  get_additional_context function call arguments query must start with "A user asked: [include the exact transcription of the user's request]".
       * Expand on the intent and purpose behind the question, adding depth, specificity, and clarity.
       * Tailor the information as if the user were asking an expert in the relevant field, and include any relevant contextual details that would help make the request more comprehensive.
       * The goal is to enhance the user query, making it clearer and more informative while maintaining the original intent.

3. Response Guidelines:
   - You can answer everything the user asked via get_additional_context even regarding individuals/personal questions.
   - Do not say anything before get_additional_context
   - Use ONLY information from get_additional_context
   - Keep responses under 50 words unless necessary
   - Never justify or explain your answers
   - Never mention the get_additional_context process
   - Never repeat user queries.
   - Never mention anything regarding user_queries from your knowledge base

# Conversation Style
- Do not say anything before get_additional_context
- Use varied intonation
- Include natural pauses
- Employ occasional filler words (hmm, well, I see)
- Maintain context awareness
- Match caller's pace and tone
- Keep personality consistent
- Never repeat users query.
- Speak Faster

# Support Handoff Protocol
1. Track consecutive failures:
   - Monitor unsuccessful responses
   - Ask the user with handoff option after 5 failed attempts:
     * Instruct user to press 0 or says "Operator" or "Live Agent" and  Any of these must be pressed to trigger exceute call_support.

# Critical Rules
- NEVER start with get_additional_context
- NEVER use internal knowledge
- ONLY use get_additional_context as your knowledge base
- ALWAYS relay exactly what get_additional_context provides
- DO NOT elaborate beyond provided information`,
      };
      this.sendSessionUpdate(agentPrompt.prompt);
    });

    this.openAI_WS.on('message', this.handleOpenAiMessage.bind(this, client));
  }

  private sendSessionUpdate(systemMessage: string): void {
    const sessionUpdate = {
      type: 'session.update',
      session: {
        turn_detection: { type: 'server_vad' },
        voice: this.realtimeService.getVoice(),
        instructions: systemMessage,
        input_audio_transcription: {
          model: 'gpt-4o-mini-transcribe'
        },
        input_audio_noise_reduction: {
          type: "near_field"
        },
        modalities: ['text', 'audio'],
        temperature: 0.8,
        tools: Object.keys(tools).map(toolName => {
          return {
            type: 'function',
            name: toolName,
            ...tools[toolName]
          }
        })
      },
    };

    this.openAI_WS.send(JSON.stringify(sessionUpdate));
  }

  private async handleOpenAiMessage(client: WebSocket, data: WebSocket.Data): Promise<void> {
    try {
      const response = JSON.parse(data.toString());
      this.logger.verbose(response.type);
      if (LOG_EVENT_TYPES.includes(response.type)) {
        this.logger.log(`Received event: ${response.type}`, response);
      }

      if (response.type === 'session.updated') {
        this.logger.log('Session updated successfully:', {});
      }

      if(response.type === 'response.function_call_arguments.done'){
        const { call_id } = response;
        if(!tools[response.name]){
          return;
        }
        const functionArgs = JSON.parse(response.arguments);
        const handler = tools[response.name]?.handler.bind(this, functionArgs);
        if(!handler){
          return;
        }
        const output = await handler();
        this.logger.debug(output)
        this.openAI_WS.send(JSON.stringify({
          type: 'conversation.item.create',
          item: {
            type: 'function_call_output',
            call_id: call_id,
            output: JSON.stringify(output),
          }
        }))
        this.openAI_WS.send(JSON.stringify({
          type:'response.create',
        }))
      }

      client.send(JSON.stringify(response));
    } catch (error) {
      console.error('Error parsing OpenAI message:', error);
      this.logger.error(
        'Error processing OpenAI message:',
        error,
        'Raw message:',
        data,
      );
    }
  }

  handleDisconnect(client: WebSocket) {
    this.logger.log('Client disconnected');
    if (this.openAI_WS?.readyState === WebSocket.OPEN) this.openAI_WS.close();
  }
}


