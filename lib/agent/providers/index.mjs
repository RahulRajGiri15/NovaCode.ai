// Picks the model connection from the server's settings.
//
//   AGENT_PROVIDER   "gemini" or "openai" (any OpenAI-compatible service).
//                    Optional: chosen from whichever key is present.
//   AGENT_MODEL      model name. Optional for Gemini, required for "openai".
//   AGENT_FALLBACK_MODELS  Gemini only: comma-separated models to try when the
//                    main one is busy. Empty turns the fallback off.
//   GEMINI_API_KEY   Gemini key (NEXT_PUBLIC_GEMINI_API_KEY is still read so
//                    the existing deployment keeps working).
//   OPENAI_API_KEY   key for the OpenAI-compatible service (not needed for Ollama).
//   OPENAI_BASE_URL  e.g. http://localhost:11434/v1 for Ollama.

import { createGeminiProvider } from "./gemini.mjs";
import { createOpenAiProvider } from "./openai.mjs";

export class ConfigError extends Error {}

export function providerFromEnv(env = process.env, options = {}) {
  const geminiKey = env.GEMINI_API_KEY || env.NEXT_PUBLIC_GEMINI_API_KEY;
  const chosen =
    env.AGENT_PROVIDER ||
    (geminiKey ? "gemini" : env.OPENAI_API_KEY || env.OPENAI_BASE_URL ? "openai" : null);

  if (chosen === "gemini") {
    if (!geminiKey) throw new ConfigError("GEMINI_API_KEY is not set on the server.");
    return createGeminiProvider({
      apiKey: geminiKey,
      onFallback: options.onFallback,
      ...(env.AGENT_MODEL ? { model: env.AGENT_MODEL } : {}),
      ...(env.AGENT_FALLBACK_MODELS !== undefined
        ? { fallbackModels: env.AGENT_FALLBACK_MODELS.split(",").map((name) => name.trim()).filter(Boolean) }
        : {}),
    });
  }
  if (chosen === "openai") {
    if (!env.AGENT_MODEL) throw new ConfigError("AGENT_MODEL must be set when AGENT_PROVIDER is openai.");
    return createOpenAiProvider({
      apiKey: env.OPENAI_API_KEY,
      model: env.AGENT_MODEL,
      ...(env.OPENAI_BASE_URL ? { baseUrl: env.OPENAI_BASE_URL } : {}),
    });
  }
  if (chosen) throw new ConfigError(`Unknown AGENT_PROVIDER "${chosen}". Use "gemini" or "openai".`);
  throw new ConfigError("No model is set up. Add GEMINI_API_KEY to the server settings.");
}
