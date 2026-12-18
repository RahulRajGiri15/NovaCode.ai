// The list of AI models the site offers, and the order they are tried in.
//
// Every provider here is a free service that speaks the OpenAI
// "chat completions" format. A provider is only offered when its key is set
// on the server:
//
//   GROQ_API_KEY                                   Groq
//   CLOUDFLARE_ACCOUNT_ID + CLOUDFLARE_API_TOKEN   Cloudflare Workers AI
//   GEMINI_API_KEY                                 Google Gemini
//
// The free allowances belong to the whole site, not to one visitor, so any
// model can run out during the day. When one is busy or used up, the next
// one in the list answers instead.

export const PROVIDERS = {
  groq: {
    label: "Groq",
    apiKey: (env) => env.GROQ_API_KEY || null,
    baseUrl: () => "https://api.groq.com/openai/v1",
  },
  cloudflare: {
    label: "Cloudflare Workers AI",
    apiKey: (env) => (env.CLOUDFLARE_ACCOUNT_ID && env.CLOUDFLARE_API_TOKEN ? env.CLOUDFLARE_API_TOKEN : null),
    baseUrl: (env) =>
      `https://api.cloudflare.com/client/v4/accounts/${encodeURIComponent(env.CLOUDFLARE_ACCOUNT_ID)}/ai/v1`,
  },
  gemini: {
    label: "Google Gemini",
    apiKey: (env) => env.GEMINI_API_KEY || null,
    baseUrl: () => "https://generativelanguage.googleapis.com/v1beta/openai",
  },
};

// The order is the fallback order. `code: true` is only set after the model
// passed `node scripts/check-model.mjs <id>`: Code mode needs a model that
// calls tools reliably for twenty steps in a row, and many do not.
export const MODELS = [
  {
    id: "groq-gpt-oss-120b",
    provider: "groq",
    model: "openai/gpt-oss-120b",
    label: "GPT-OSS 120B",
    hint: "Large open model, very fast",
    chat: true,
    code: false,
  },
  {
    id: "groq-gpt-oss-20b",
    provider: "groq",
    model: "openai/gpt-oss-20b",
    label: "GPT-OSS 20B",
    hint: "Small and quick",
    chat: true,
    code: false,
  },
  {
    id: "cf-gpt-oss-120b",
    provider: "cloudflare",
    model: "@cf/openai/gpt-oss-120b",
    label: "GPT-OSS 120B",
    hint: "Large open model",
    chat: true,
    code: false,
  },
  {
    id: "cf-glm-4.7-flash",
    provider: "cloudflare",
    model: "@cf/zai-org/glm-4.7-flash",
    label: "GLM 4.7 Flash",
    hint: "Quick everyday model",
    chat: true,
    code: false,
  },
  {
    id: "gemini-flash",
    provider: "gemini",
    model: "gemini-flash-latest",
    label: "Gemini Flash",
    hint: "Google's balanced model",
    chat: true,
    code: true,
  },
  {
    id: "gemini-flash-lite",
    provider: "gemini",
    model: "gemini-flash-lite-latest",
    label: "Gemini Flash-Lite",
    hint: "Google's lightest model",
    chat: true,
    code: true,
  },
];

export const AUTO_MODEL = "auto";

/** The models a visitor may pick in a mode ("chat" or "code"), given the keys that are set. */
export function availableModels(env = process.env, mode = "chat") {
  return MODELS.filter((entry) => entry[mode] && PROVIDERS[entry.provider].apiKey(env));
}

/** What the browser is told about a model: never a key or an address. */
export function publicModel(entry) {
  return { id: entry.id, label: entry.label, hint: entry.hint, provider: PROVIDERS[entry.provider].label };
}

/**
 * The models to try for one request, in order: the chosen one first, then
 * the others. `chosen` may be "auto" or missing, which means list order.
 * An unknown or unavailable choice is treated like "auto".
 */
export function modelChain(env = process.env, mode = "chat", chosen = AUTO_MODEL) {
  const usable = availableModels(env, mode);
  const first = usable.find((entry) => entry.id === chosen);
  const ordered = first ? [first, ...usable.filter((entry) => entry !== first)] : usable;
  return ordered.map((entry) => {
    const provider = PROVIDERS[entry.provider];
    return {
      id: entry.id,
      label: entry.label,
      provider: entry.provider,
      providerLabel: provider.label,
      model: entry.model,
      baseUrl: provider.baseUrl(env),
      apiKey: provider.apiKey(env),
    };
  });
}

// A model that just failed is skipped for a while, so the next visitor does
// not wait on it again. Shared by every request this server process handles.
export const COOL_DOWN_MS = 3 * 60 * 1000;
export const sharedHealth = new Map();

/** Moves models that failed recently to the back, keeping the order otherwise. */
export function healthyFirst(chain, health = sharedHealth, now = Date.now()) {
  const resting = (entry) => health.get(entry.id) > now;
  return [...chain.filter((entry) => !resting(entry)), ...chain.filter(resting)];
}

/**
 * Whether a failure is the kind another model can make up for: busy,
 * out of free requests, timed out, unreachable, retired, or a key problem
 * on that one provider.
 */
export function canFallBack(error) {
  if (!error) return false;
  if (error.retryable || error.modelGone) return true;
  return [401, 403, 404, 408, 410, 413, 429].includes(error.status) || error.status >= 500;
}
