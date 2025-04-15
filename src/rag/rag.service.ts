import { Injectable, Logger } from '@nestjs/common';
import { QdrantVectorStore } from "@langchain/qdrant";
import { Document, DocumentInterface } from "@langchain/core/documents";
import { OllamaEmbeddings } from "@langchain/ollama";
import { ConfigService } from '@nestjs/config';
import { SitemapLoader } from "@langchain/community/document_loaders/web/sitemap";
import { RecursiveCharacterTextSplitter } from "@langchain/textsplitters";
import { MozillaReadabilityTransformer } from "@langchain/community/document_transformers/mozilla_readability";
import { CacheBackedEmbeddings } from "langchain/embeddings/cache_backed";
import { InMemoryStore } from "@langchain/core/stores";
import { HtmlToTextTransformer } from "@langchain/community/document_transformers/html_to_text";

@Injectable()
export class RAGService {
  private readonly logger = new Logger(RAGService.name);

  private vectorStore: QdrantVectorStore;
  private embeddings: OllamaEmbeddings;
  private cacheBackedEmbeddings: CacheBackedEmbeddings;
  

  constructor(private configService: ConfigService) {
  }

  async initialize(){
    this.embeddings = new OllamaEmbeddings({
      model: this.configService.get<string>('ollama.embeddings_model'),
      baseUrl: this.configService.get<string>('ollama.base_url'),
    });

    const inMemoryStore = new InMemoryStore();

    this.cacheBackedEmbeddings = CacheBackedEmbeddings.fromBytesStore(
      this.embeddings,
      inMemoryStore,
      {
        namespace: this.embeddings.model,
      }
    );

    this.vectorStore = await QdrantVectorStore.fromExistingCollection(this.cacheBackedEmbeddings, {
      url: this.configService.get<string>('qdrant.url'),
      apiKey: this.configService.get<string>('qdrant.api_key'),
      collectionName: this.configService.get<string>('qdrant.collection_name'),
    });

    return this;
  }

  async addDocuments(documents: Document[]) {
    await this.vectorStore.ensureCollection();
    await this.vectorStore.addDocuments(documents);
  }

  async addText(texts: string[]) {
    await this.addDocuments(texts.map((text) => new Document({ pageContent: text })));
  }

  async addSitemap(url: string) {
    const loader = new SitemapLoader(url);
    const docs = await loader.load()

    const splitter = RecursiveCharacterTextSplitter.fromLanguage("html", {
      chunkSize: 512,
      chunkOverlap: 50
    });
    const transformer = new MozillaReadabilityTransformer();
    const transformerHtml = new HtmlToTextTransformer();

    const sequence = transformer.pipe(splitter.pipe(transformerHtml));
    const newDocuments = await sequence.invoke(docs);
    
    // Chunk documents
    const chunkedDocuments: Document[][] = [];
    for (let i = 0; i < newDocuments.length; i += 10) {
      const chunk = newDocuments.slice(i, i + 10);
      chunkedDocuments.push(chunk);
    }

    // Add documents in chunks
    for (const chunk of chunkedDocuments) {
      await this.addDocuments(chunk);
    }
  }

  getVectorStore(){
    return this.vectorStore
  }

  getRetriever(options = {})  {
    return this.vectorStore.asRetriever(options);
  }
}
