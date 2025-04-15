import { Module } from '@nestjs/common';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { OpenAIGateway } from './open-ai/open-ai.gateway';
import { ConfigModule } from '@nestjs/config';
import { OpenAIRealtimeService } from '@/open-ai/open-ai-realtime.service';
import { RAGModule } from './rag/rag.module';
import configuration from '@/config/configuration';

@Module({
  imports: [
    ConfigModule.forRoot({
      load: [configuration],
      isGlobal: true,
    }),
    RAGModule
  ],
  controllers: [AppController],
  providers: [AppService, OpenAIGateway, OpenAIRealtimeService],
})
export class AppModule {}
