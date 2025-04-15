import { Test, TestingModule } from '@nestjs/testing';
import { OpenAIGateway } from './open-ai.gateway';

describe('OpenAIGateway', () => {
  let gateway: OpenAIGateway;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [OpenAIGateway],
    }).compile();

    gateway = module.get<OpenAIGateway>(OpenAIGateway);
  });

  it('should be defined', () => {
    expect(gateway).toBeDefined();
  });
});
