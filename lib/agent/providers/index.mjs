// Picks the model connection for Code mode from the server's settings.
//
// Normally the models come from lib/models.mjs: every provider whose key is
// set, tried in order, starting with the one the visitor picked.
//
// For trying a model that is not in that list yet (see scripts/check-model.mjs
// and scripts/agent-cli.mjs), these settings force one connection instead:
//
//   AGENT_PROVIDER   "gemini" or "openai" (any OpenAI-compatible service)
//   AGENT_MODEL      model name
//   OPENAI_API_KEY   key for the OpenAI-compatible service (not needed for Ollama)
//   OPENAI_BASE_URL  e.g. http://localhost:11434/v1 for Ollama

import { AUTO_MODEL, modelChain } from "../../models.mjs";
import { createChainProvider } from "./chain.mjs";
import { createGeminiProvider } from "./gemini.mjs";
import { createOpenAiProvider } from "./openai.mjs";

export class ConfigError extends Error {}

export function providerFromEnv(env = process.env, options = {}) {
  if (env.AGENT_PROVIDER === "gemini") {
    if (!env.GEMINI_API_KEY) throw new ConfigError("GEMINI_API_KEY is not set on the server.");
    return createGeminiProvider({
      apiKey: env.GEMINI_API_KEY,
      onFallback: options.onFallback,
      fallbackModels: [],
      ...(env.AGENT_MODEL ? { model: env.AGENT_MODEL } : {}),
    });
  }
  if (env.AGENT_PROVIDER === "openai") {
    if (!env.AGENT_MODEL) throw new ConfigError("AGENT_MODEL must be set when AGENT_PROVIDER is openai.");
    return createOpenAiProvider({
      apiKey: env.OPENAI_API_KEY,
      model: env.AGENT_MODEL,
      ...(env.OPENAI_BASE_URL ? { baseUrl: env.OPENAI_BASE_URL } : {}),
    });
  }
  if (env.AGENT_PROVIDER) {
    throw new ConfigError(`Unknown AGENT_PROVIDER "${env.AGENT_PROVIDER}". Use "gemini" or "openai".`);
  }

  const chain = modelChain(env, "code", options.model || AUTO_MODEL);
  if (!chain.length) {
    throw new ConfigError("No model is set up for Code mode. Add GEMINI_API_KEY to the server settings.");
  }
  return createChainProvider(chain, options);
}
