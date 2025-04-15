import { Module } from '@nestjs/common';
import { RAGService } from './rag.service';

const ragFactory = {
    provide: 'RAG',
    useFactory: async (ragProvider: RAGService) => {
      return await ragProvider.initialize();
    },
    inject: [RAGService],
};

@Module({
  providers: [ragFactory, RAGService],
  exports: ['RAG']
})
export class RAGModule {}
