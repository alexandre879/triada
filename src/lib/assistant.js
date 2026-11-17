/* Client for the AI assistant (POST /api/assistant/chat/, streamed back as server-sent events). */

const STORE_KEY = 'triada_ai';

export function loadChat() {
  try {
    const saved = JSON.parse(sessionStorage.getItem(STORE_KEY) || '[]');
    return Array.isArray(saved) ? saved.map(m => ({ ...m, pending: false })) : [];
  } catch {
    return [];
  }
}

export function saveChat(messages) {
  try { sessionStorage.setItem(STORE_KEY, JSON.stringify(messages.slice(-40))); } catch { /* storage unavailable */ }
}

/**
 * The conversation as the server expects it: alternating user/assistant text, starting with the customer.
 * A turn that failed (no reply text) is left out together with its question, so it isn't asked twice.
 */
export function toApi(messages) {
  const out = [];
  for (const m of messages) {
    const text = (m.text || '').trim();
    if (m.role === 'assistant' && !text) {
      if (out.at(-1)?.role === 'user') out.pop();
      continue;
    }
    if (!text) continue;
    const last = out.at(-1);
    if (last && last.role === m.role) last.text = `${last.text}\n\n${text}`;
    else out.push({ role: m.role, text });
  }
  while (out.length && out[0].role !== 'user') out.shift();
  return out.slice(-20).map(m => ({ role: m.role, text: m.text.slice(0, m.role === 'user' ? 1500 : 6000) }));
}

const fail = code => Object.assign(new Error(code), { code });

/** Sends one turn; calls onEvent({t, v}) for every event as it arrives. Rejects with .code on failure. */
export async function streamChat({ messages, lang, page, signal, onEvent }) {
  let res;
  try {
    res = await fetch('/api/assistant/chat/', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'text/event-stream' },
      body: JSON.stringify({ messages, lang, page }),
      signal
    });
  } catch (e) {
    if (e.name === 'AbortError') throw e;
    throw fail('network');
  }
  if (!res.ok) {
    const body = await res.json().catch(() => null);
    throw fail(res.status === 429 ? (body?.error === 'busy' ? 'busy' : 'limit') : 'unavailable');
  }
  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  try {
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      let cut;
      while ((cut = buffer.indexOf('\n\n')) >= 0) {
        const chunk = buffer.slice(0, cut);
        buffer = buffer.slice(cut + 2);
        for (const line of chunk.split('\n')) {
          if (!line.startsWith('data: ')) continue;
          let event;
          try { event = JSON.parse(line.slice(6)); } catch { continue; }
          onEvent(event);
        }
      }
    }
  } catch (e) {
    if (e.name === 'AbortError') throw e;
    throw fail('network');
  }
}
