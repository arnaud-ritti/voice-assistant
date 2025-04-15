export default () => ({
  port: parseInt(process.env.PORT ?? '3000', 10),
  openai: {
    api_key: process.env.OPENAI_API_KEY,
    model: process.env.OPENAI_MODEL,
    voice: process.env.OPENAI_VOICE || "ash",
  },
  qdrant: {
    url: process.env.QDRANT_URL,
    api_key: process.env.QDRANT_API_KEY,
    collection_name: process.env.QDRANT_COLLECTION_NAME || "langchain",
  },
  ollama: {
    base_url: process.env.OLLAMA_API_URL,
    embeddings_model: process.env.OLLAMA_EMBEDDINGS_MODEL,
  }
});
