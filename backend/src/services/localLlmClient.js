const OpenAI = require('openai');
const config = require('../config');

class LocalLlmClient {
  constructor() {
    this.enabled = config.localLLM.enabled;
    this.model = config.localLLM.model;
    this.client = new OpenAI({
      baseURL: config.localLLM.baseUrl,
      apiKey: config.localLLM.apiKey,
    });
  }

  /**
   * Chat with tool support using OpenAI-compatible API (Ollama)
   * @param {Array} messages - [{ role: 'user'|'assistant'|'system'|'tool', content, name? }]
   * @param {Array} tools - OpenAI tools schema
   */
  async chat(messages, tools = []) {
    if (!this.enabled) {
      throw new Error('Local LLM disabled');
    }

    const response = await this.client.chat.completions.create({
      model: this.model,
      messages,
      tools: tools.length > 0 ? tools : undefined,
      tool_choice: 'auto',
    });

    return response;
  }
}

module.exports = new LocalLlmClient();

