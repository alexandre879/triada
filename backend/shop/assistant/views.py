"""POST /api/assistant/chat/ — one chat turn, streamed back as server-sent events.

Request:  {"messages": [{"role": "user"|"assistant", "text": "..."}, ...], "lang": "ka"|"en", "page": "/product/x"}
          (the whole conversation so far, oldest first, ending with the customer's new message — nothing is stored)
Response: text/event-stream, one JSON object per event:
          {"t": "text", "v": "..."}        a piece of the reply
          {"t": "products", "v": ["id"]}  product cards to show under the reply
          {"t": "error", "v": "busy" | "unavailable" | "refused"}
          {"t": "done"}
"""
import json
import logging
from functools import lru_cache

import anthropic
from django.conf import settings
from django.core.cache import cache
from django.http import JsonResponse, StreamingHttpResponse
from django.utils import timezone
from rest_framework.renderers import BaseRenderer, JSONRenderer
from rest_framework.throttling import ScopedRateThrottle
from rest_framework.views import APIView

from ..auth import current_customer
from .prompt import system_prompt
from .tools import TOOLS, run_tool

log = logging.getLogger('shop.assistant')

MAX_MESSAGES = 20          # older turns are dropped: the newest 20 are plenty of context for shop questions
MAX_USER_CHARS = 1500
MAX_ASSISTANT_CHARS = 6000
MAX_TOOL_ROUNDS = 4
# after a mid-output fallback only these blocks from before the switch are sent back (Claude API rule;
# thinking/tool_use from the model that declined must be left out). No server tools are used here.
_KEEP_BEFORE_FALLBACK = {'text', 'fallback'}


@lru_cache(maxsize=1)
def get_client() -> anthropic.Anthropic:
    return anthropic.Anthropic(api_key=settings.ASSISTANT['API_KEY'], max_retries=2, timeout=60)


def clean_messages(raw) -> list[dict] | None:
    """The browser's copy of the conversation → API messages; None if it isn't a valid conversation."""
    if not isinstance(raw, list) or not raw:
        return None
    raw = raw[-MAX_MESSAGES:]
    if isinstance(raw[0], dict) and raw[0].get('role') == 'assistant':
        raw = raw[1:]  # trimmed history must start with the customer
    out = []
    for i, m in enumerate(raw):
        if not isinstance(m, dict):
            return None
        role, text = m.get('role'), m.get('text')
        if role != ('user' if i % 2 == 0 else 'assistant') or not isinstance(text, str):
            return None
        text = text.strip()
        if not text or len(text) > (MAX_USER_CHARS if role == 'user' else MAX_ASSISTANT_CHARS):
            return None
        out.append({'role': role, 'content': text})
    return out if out and out[-1]['role'] == 'user' else None


def _context_note(lang: str, page: str, customer) -> str:
    """Per-request facts, sent as a system message after the customer's newest message (keeps the big
    system prompt cached). Stated as context; the instructions say what to do with it."""
    language = {'en': 'English', 'ru': 'Russian (русский)'}.get(lang, 'Georgian (ქართული)')
    parts = [f'The website language selected right now is {language}, so this reply is written in {language}.']
    if page:
        parts.append(f'The customer is on the page {page}.')
        if page.startswith('/product/'):
            parts.append(f'That is the product with id "{page.removeprefix("/product/").split("/")[0]}".')
    parts.append('The customer is signed in, so get_my_orders works.' if customer
                 else 'The customer is not signed in.')
    return ' '.join(parts)


def _echo(content) -> list:
    """The assistant turn as it must be sent back in the next tool round."""
    last_fb = max((i for i, b in enumerate(content) if b.type == 'fallback'), default=-1)
    if last_fb < 0:
        return list(content)
    return [b for i, b in enumerate(content) if i >= last_fb or b.type in _KEEP_BEFORE_FALLBACK]


def _over_daily_limit() -> bool:
    """A shop-wide cap on chat turns per day: bounds the API bill if someone scripts the chat."""
    key = f'assistant:turns:{timezone.localdate().isoformat()}'
    cache.add(key, 0, timeout=60 * 60 * 26)
    try:
        return cache.incr(key) > settings.ASSISTANT['DAILY_LIMIT']
    except ValueError:  # expired between add and incr
        cache.set(key, 1, timeout=60 * 60 * 26)
        return False


def _sse(event: dict) -> str:
    return f'data: {json.dumps(event, ensure_ascii=False)}\n\n'


def chat_events(messages: list, customer, lang: str):
    """Runs the conversation (with up to MAX_TOOL_ROUNDS tool calls) and yields SSE chunks."""
    cfg = settings.ASSISTANT
    system = [{'type': 'text', 'text': system_prompt(), 'cache_control': {'type': 'ephemeral', 'ttl': '1h'}}]
    wrote_text = False
    json_retries = 0
    rounds = 0
    try:
        while True:
            gap = wrote_text  # separate the text of a new round from what was already shown
            round_text = False
            try:
                with get_client().beta.messages.stream(
                    model=cfg['MODEL'],
                    max_tokens=cfg['MAX_TOKENS'],
                    system=system,
                    tools=TOOLS,
                    messages=messages,
                    output_config={'effort': cfg['EFFORT']},
                    cache_control={'type': 'ephemeral'},
                    betas=['server-side-fallback-2026-07-01'],
                    fallbacks='default',
                ) as stream:
                    for event in stream:
                        if event.type == 'text' and event.text:
                            yield _sse({'t': 'text', 'v': ('\n\n' if gap else '') + event.text})
                            gap = False
                            wrote_text = round_text = True
                    final = stream.get_final_message()
            except ValueError:
                # tool input JSON the SDK couldn't parse at all: re-ask once, unless reply text was already shown
                json_retries += 1
                if json_retries > 1 or round_text:
                    raise
                continue
            json_retries = 0
            rounds += 1
            u = final.usage
            log.info('assistant round %s: model=%s stop=%s in=%s cache_read=%s cache_write=%s out=%s', rounds,
                     final.model, final.stop_reason, u.input_tokens, u.cache_read_input_tokens,
                     u.cache_creation_input_tokens, u.output_tokens)

            if final.stop_reason == 'refusal':
                yield _sse({'t': 'error', 'v': 'refused'})
                break
            tool_uses = [b for b in final.content if b.type == 'tool_use']
            # a reply cut off by max_tokens may carry a truncated tool input: never run it
            if final.stop_reason != 'tool_use' or not tool_uses or rounds >= MAX_TOOL_ROUNDS:
                break
            results = []
            for block in tool_uses:
                result, ui = run_tool(block.name, block.input, customer, lang)
                if ui:
                    yield _sse(ui)
                results.append({'type': 'tool_result', 'tool_use_id': block.id,
                                'content': json.dumps(result, ensure_ascii=False), 'is_error': 'error' in result})
            messages = [*messages, {'role': 'assistant', 'content': _echo(final.content)},
                        {'role': 'user', 'content': results}]
    except anthropic.RateLimitError:
        log.warning('assistant: rate limited by the API')
        yield _sse({'t': 'error', 'v': 'busy'})
    except (anthropic.APIConnectionError, anthropic.APIStatusError, ValueError) as e:
        log.error('assistant: %s: %s', type(e).__name__, getattr(e, 'status_code', '') or e)
        yield _sse({'t': 'error', 'v': 'unavailable'})
    yield _sse({'t': 'done'})


class EventStreamRenderer(BaseRenderer):
    """Lets the browser ask for text/event-stream; DRF's own errors (throttling, …) still go out as JSON text."""
    media_type = 'text/event-stream'
    format = 'sse'
    charset = 'utf-8'

    def render(self, data, accepted_media_type=None, renderer_context=None):
        return json.dumps(data, ensure_ascii=False).encode()


class AssistantChatView(APIView):
    renderer_classes = [JSONRenderer, EventStreamRenderer]
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = 'assistant'

    def post(self, request):
        if not settings.ASSISTANT['ENABLED']:
            return JsonResponse({'error': 'assistant_off'}, status=503)
        data = request.data if isinstance(request.data, dict) else {}
        messages = clean_messages(data.get('messages'))
        if messages is None:
            return JsonResponse({'error': 'validation'}, status=400)
        lang = data.get('lang') if data.get('lang') in ('en', 'ru') else 'ka'
        page = data.get('page')
        page = page if isinstance(page, str) and page.startswith('/') and len(page) <= 200 else ''
        if _over_daily_limit():
            log.warning('assistant: daily limit of %s turns reached', settings.ASSISTANT['DAILY_LIMIT'])
            return JsonResponse({'error': 'busy'}, status=429)
        customer = current_customer(request)
        messages.append({'role': 'system', 'content': _context_note(lang, page, customer)})
        response = StreamingHttpResponse(chat_events(messages, customer, lang), content_type='text/event-stream; charset=utf-8')
        response['Cache-Control'] = 'no-cache, no-store'
        response['X-Accel-Buffering'] = 'no'  # proxies: pass each event through immediately
        return response
