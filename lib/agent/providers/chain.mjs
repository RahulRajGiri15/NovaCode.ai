// Several model connections behind one: when the model in use is busy, out
// of free requests or retired, the next one carries on with the same work.

import { COOL_DOWN_MS, canFallBack, healthyFirst, sharedHealth } from "../../models.mjs";
import { createGeminiProvider } from "./gemini.mjs";
import { createOpenAiProvider } from "./openai.mjs";

// A model that has a stand-in waiting is given up on sooner.
const IMPATIENT = { maxAttempts: 2, timeoutMs: 60_000 };
const PATIENT = { maxAttempts: 4, timeoutMs: 120_000 };

function connect(entry, retry, { fetchImpl, sleep }) {
  if (entry.provider === "gemini") {
    // Gemini's own format is used here: it carries the signatures Gemini
    // wants back with every tool call.
    return createGeminiProvider({ apiKey: entry.apiKey, model: entry.model, fallbackModels: [], retry, fetchImpl, sleep });
  }
  return createOpenAiProvider({ apiKey: entry.apiKey, model: entry.model, baseUrl: entry.baseUrl, retry, fetchImpl, sleep });
}

/**
 * @param chain  entries from modelChain(): { id, label, provider, model, baseUrl, apiKey }
 * @param onFallback  called with { from, to, reason } each time the next model takes over
 */
export function createChainProvider(
  chain,
  { onFallback = () => {}, health = sharedHealth, now = Date.now, fetchImpl = fetch, sleep } = {}
) {
  const order = healthyFirst(chain, health, now());
  if (!order.length) throw new Error("No model is available.");
  let active = 0;
  const connections = new Map();
  const connection = (index) => {
    if (!connections.has(index)) {
      const isLast = index === order.length - 1;
      connections.set(index, connect(order[index], isLast ? PATIENT : IMPATIENT, { fetchImpl, sleep }));
    }
    return connections.get(index);
  };

  return {
    name: "chain",
    get model() {
      return order[active].id;
    },
    get label() {
      return order[active].label;
    },
    async generate(request) {
      for (;;) {
        try {
          return await connection(active).generate(request);
        } catch (error) {
          const isLast = active === order.length - 1;
          if (isLast || request.signal?.aborted || !canFallBack(error)) throw error;
          health.set(order[active].id, now() + COOL_DOWN_MS);
          onFallback({ from: order[active].id, to: order[active + 1].id, label: order[active + 1].label, reason: error.message });
          active += 1;
        }
      }
    },
  };
}
