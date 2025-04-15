import { Test, TestingModule } from '@nestjs/testing';
import { OpenAIRealtimeService } from './open-ai-realtime.service';

describe('OpenAirealtimeService', () => {
  let service: OpenAIRealtimeService;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [OpenAIRealtimeService],
    }).compile();

    service = module.get<OpenAIRealtimeService>(OpenAIRealtimeService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });
});
