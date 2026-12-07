/**
 * Provider-neutral OpenAI-compatible LLM client (Groq, xAI, OpenAI, etc.).
 * Reads all configuration dynamically from process.env (never hard-coded keys).
 * Never throws to callers; returns { ok, text, error, source, model }.
 */

const SERVER_STARTED_AT = new Date().toISOString();

let customFetchImpl = null;
let dailyState = {
  date: new Date().toISOString().slice(0, 10),
  count: 0
};
let healthState = {
  lastSuccessAt: null,
  lastError: null
};

function sanitizeErrorText(msg) {
  return String(msg || 'LLM request failed')
    .replace(/(Bearer\s+)[A-Za-z0-9._-]+/gi, '$1***')
    .replace(/\b(gsk|xai|sk)_[A-Za-z0-9_-]{6,}/gi, '$1_***')
    .replace(/\b(xai)-[A-Za-z0-9_-]{6,}/gi, '$1-***')
    .slice(0, 180);
}

function getEnvConfig() {
  const provider = (process.env.LLM_PROVIDER || 'groq').trim() || 'groq';
  const apiKey = (process.env.LLM_API_KEY || '').trim();
  const baseUrl = (process.env.LLM_BASE_URL || 'https://api.groq.com/openai/v1').trim().replace(/\/+$/, '');
  const model = (process.env.LLM_MODEL || '').trim();
  const timeoutMs = Math.max(1000, parseInt(process.env.LLM_TIMEOUT_MS || '20000', 10) || 20000);
  const dailyCap = Math.max(1, parseInt(process.env.LLM_DAILY_CAP || '500', 10) || 500);
  return { provider, apiKey, baseUrl, model, timeoutMs, dailyCap };
}

function rolloverDailyCounterIfNeeded() {
  const today = new Date().toISOString().slice(0, 10);
  if (dailyState.date !== today) {
    dailyState = { date: today, count: 0 };
  }
}

function delay(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

export const llmService = {
  setFetchImpl(fn) {
    customFetchImpl = typeof fn === 'function' ? fn : null;
  },

  resetStateForTests() {
    customFetchImpl = null;
    dailyState = { date: new Date().toISOString().slice(0, 10), count: 0 };
    healthState = { lastSuccessAt: null, lastError: null };
  },

  getHealth() {
    rolloverDailyCounterIfNeeded();
    const cfg = getEnvConfig();
    return {
      configured: Boolean(cfg.apiKey && cfg.model && cfg.baseUrl),
      provider: cfg.provider,
      model: cfg.model || null,
      dailyCount: dailyState.count,
      dailyCap: cfg.dailyCap,
      startedAt: SERVER_STARTED_AT,
      lastSuccessAt: healthState.lastSuccessAt,
      lastError: healthState.lastError
    };
  },

  async ask({ messages = [], context = '', maxTokens = 400, temperature = 0.2, retryDelayMs = 250 } = {}) {
    try {
      rolloverDailyCounterIfNeeded();
      const cfg = getEnvConfig();

      if (!cfg.apiKey) {
        return { ok: false, text: '', error: 'api_key_missing', source: 'fallback', model: null };
      }
      if (!cfg.model) {
        return { ok: false, text: '', error: 'model_not_configured', source: 'fallback', model: null };
      }
      if (dailyState.count >= cfg.dailyCap) {
        healthState.lastError = 'daily_cap_exceeded';
        return { ok: false, text: '', error: 'daily_cap_exceeded', source: 'fallback', model: cfg.model };
      }

      const finalMessages = [];
      if (context && typeof context === 'string') {
        finalMessages.push({ role: 'system', content: context });
      }
      for (const m of Array.isArray(messages) ? messages : []) {
        if (m && (m.role === 'system' || m.role === 'user' || m.role === 'assistant') && typeof m.content === 'string') {
          finalMessages.push({ role: m.role, content: m.content });
        }
      }

      const fetchFn = customFetchImpl || globalThis.fetch;
      if (typeof fetchFn !== 'function') {
        healthState.lastError = 'fetch_unavailable';
        return { ok: false, text: '', error: 'fetch_unavailable', source: 'fallback', model: cfg.model };
      }

      const url = `${cfg.baseUrl}/chat/completions`;
      const payload = JSON.stringify({
        model: cfg.model,
        messages: finalMessages,
        temperature,
        max_tokens: maxTokens,
        stream: false
      });

      const maxAttempts = 2; // 1 initial + 1 retry on 429 or 5xx
      let lastErr = 'unknown_error';

      for (let attempt = 1; attempt <= maxAttempts; attempt++) {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), cfg.timeoutMs);

        try {
          dailyState.count += 1;
          const res = await fetchFn(url, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              'Authorization': `Bearer ${cfg.apiKey}`
            },
            body: payload,
            signal: controller.signal
          });
          clearTimeout(timer);

          if (res.status === 429 || res.status >= 500) {
            lastErr = `http_${res.status}`;
            if (attempt < maxAttempts) {
              await delay(retryDelayMs);
              continue;
            }
            healthState.lastError = lastErr;
            return { ok: false, text: '', error: lastErr, source: 'fallback', model: cfg.model };
          }

          if (!res.ok) {
            const errText = await res.text().catch(() => '');
            lastErr = sanitizeErrorText(`http_${res.status}${errText ? ': ' + errText : ''}`);
            healthState.lastError = lastErr;
            return { ok: false, text: '', error: lastErr, source: 'fallback', model: cfg.model };
          }

          let data;
          try {
            data = await res.json();
          } catch {
            lastErr = 'malformed_json';
            healthState.lastError = lastErr;
            return { ok: false, text: '', error: lastErr, source: 'fallback', model: cfg.model };
          }

          const content = data?.choices?.[0]?.message?.content;
          if (typeof content !== 'string' || !content.trim()) {
            lastErr = 'empty_completion';
            healthState.lastError = lastErr;
            return { ok: false, text: '', error: lastErr, source: 'fallback', model: cfg.model };
          }

          healthState.lastSuccessAt = new Date().toISOString();
          healthState.lastError = null;
          return {
            ok: true,
            text: content.trim(),
            error: null,
            source: 'llm',
            model: data?.model || cfg.model
          };
        } catch (err) {
          clearTimeout(timer);
          const isAbort = err && (err.name === 'AbortError' || String(err.message || '').toLowerCase().includes('abort'));
          lastErr = isAbort ? 'timeout' : sanitizeErrorText(err?.message || 'network_error');
          if (!isAbort && attempt < maxAttempts) {
            await delay(retryDelayMs);
            continue;
          }
          healthState.lastError = lastErr;
          return { ok: false, text: '', error: lastErr, source: 'fallback', model: cfg.model };
        }
      }

      healthState.lastError = lastErr;
      return { ok: false, text: '', error: lastErr, source: 'fallback', model: cfg.model };
    } catch (err) {
      const safeErr = sanitizeErrorText(err?.message || 'unexpected_error');
      healthState.lastError = safeErr;
      return { ok: false, text: '', error: safeErr, source: 'fallback', model: null };
    }
  }
};
