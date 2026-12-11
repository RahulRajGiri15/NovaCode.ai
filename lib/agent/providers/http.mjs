// One shared way to call a model's web API: JSON in, JSON out, and a few
// patient retries when the service is busy or rate-limited.

const RETRY_STATUSES = new Set([429, 500, 502, 503, 504]);
const MAX_ATTEMPTS = 4;
const MAX_WAIT_MS = 40_000;

const defaultSleep = (ms, signal) =>
  new Promise((resolve, reject) => {
    const timer = setTimeout(resolve, ms);
    signal?.addEventListener(
      "abort",
      () => {
        clearTimeout(timer);
        reject(signal.reason);
      },
      { once: true }
    );
  });

// Services say how long to wait in different places; look in all of them.
function suggestedWaitMs(response, data) {
  const header = Number(response.headers?.get?.("retry-after"));
  if (Number.isFinite(header) && header > 0) return header * 1000;
  for (const detail of data?.error?.details || []) {
    const match = /^(\d+(?:\.\d+)?)s$/.exec(detail?.retryDelay || "");
    if (match) return Number(match[1]) * 1000;
  }
  return null;
}

/**
 * An error from here has `retryable: true` when the cause was temporary
 * (busy, rate-limited, timed out, unreachable), so a caller can try another
 * model instead of giving up.
 */
export async function fetchWithRetry(
  url,
  init,
  { fetchImpl = fetch, sleep = defaultSleep, label = "The model", maxAttempts = MAX_ATTEMPTS, timeoutMs = 120_000 } = {}
) {
  let lastError;
  for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
    let response;
    let raw;
    try {
      const timeout = AbortSignal.timeout(timeoutMs);
      const signal = init.signal ? AbortSignal.any([init.signal, timeout]) : timeout;
      response = await fetchImpl(url, { ...init, signal });
      raw = await response.text();
    } catch (error) {
      if (init.signal?.aborted) throw error;
      const timedOut = error?.name === "TimeoutError";
      lastError = new Error(
        timedOut
          ? `${label} did not answer within ${Math.round(timeoutMs / 1000)} seconds.`
          : `${label} could not be reached: ${error.message}`
      );
      lastError.retryable = true;
      // A timeout already cost a long wait; let the caller move on.
      if (timedOut) break;
      if (attempt < maxAttempts) await sleep(1000 * attempt, init.signal);
      continue;
    }
    let data = null;
    try {
      data = raw ? JSON.parse(raw) : null;
    } catch {
      data = null;
    }
    if (response.ok && data) return data;

    const detail = data?.error?.message || raw.slice(0, 300) || "no details";
    lastError = new Error(`${label} returned an error (${response.status}): ${detail.split("\n")[0]}`);
    lastError.status = response.status;
    lastError.retryable = RETRY_STATUSES.has(response.status);
    // 404 means the model itself is gone (retired). Trying again is useless,
    // but another model can still do the job.
    lastError.modelGone = response.status === 404;
    if (!lastError.retryable || attempt === maxAttempts) break;
    const wait = suggestedWaitMs(response, data) ?? 2000 * 2 ** (attempt - 1);
    if (wait > MAX_WAIT_MS) break;
    await sleep(wait, init.signal);
  }
  throw lastError;
}
