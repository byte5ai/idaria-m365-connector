/**
 * Member display names for chats without a topic (0.13.1), looked up through
 * Graph JSON batching: `POST /$batch` with up to {@link BATCH_SIZE}
 * `GET /chats/{id}/members` requests each.
 *
 * WHY. Until 0.13.0 the names came from one `GET /chats/{id}/members` per
 * chat, at most 100 per listing. On idaria.byte5.net (about 4,560 chats, some
 * 900 without a topic) that left 815 chats without a name in the picker, and
 * a search by a colleague's name could not find them. Batching asks for 20
 * chats per round trip, so every untitled chat of such a tenant fits in the
 * listing's time budget, and the count bound is gone.
 *
 * THROTTLING. Graph evaluates each request of a batch on its own: the batch
 * can answer 200 while single requests inside it answer 429 with their own
 * `Retry-After`. Those are asked again after the longest hint of the round
 * (capped at {@link MAX_RETRY_AFTER_MS}), at most {@link MAX_ATTEMPTS} times.
 * A 429 of the batch request itself is retried by the shared http layer.
 *
 * PRIVACY. Only `displayName` is read, of chats the signed-in administrator
 * is a member of, under the scope the listing already holds
 * (`Chat.ReadBasic`). No e-mail addresses, no message previews.
 */

import { CHAT_READ_DELEGATED_SCOPE, type DelegatedTokenSet } from './delegatedAuth.js';
import { GRAPH_BASE } from './directory.js';
import type { ProvisioningHttp } from './http.js';
import { redactUnknown } from './redact.js';

const CHAT_MEMBERS_STEP = 'chats.members.batch';

/** Graph accepts at most 20 requests in one JSON batch. */
export const BATCH_SIZE = 20;
/** Batches in flight at once. */
const BATCH_CONCURRENCY = 3;
/** How often one chat is asked for before it stays unnamed. */
const MAX_ATTEMPTS = 3;
/** Longest wait for a throttled request inside a batch. */
const MAX_RETRY_AFTER_MS = 30_000;
/** Wait when a throttled request names no `Retry-After`. */
const DEFAULT_RETRY_AFTER_MS = 2_000;
/** A batch of 20 member listings takes longer than a single Graph verb. */
const BATCH_TIMEOUT_MS = 30_000;

/** Statuses of a single batched request that are worth asking again. */
const RETRYABLE: ReadonlySet<number> = new Set([429, 503, 504]);
/** Statuses that would repeat for every other chat: stop asking. */
const REPEATING: ReadonlySet<number> = new Set([401, 403]);

export interface MemberNameLookupOptions {
  readonly http: Pick<ProvisioningHttp, 'request'>;
  readonly tokens: DelegatedTokenSet;
  /** Wall clock after which no further batch is sent. */
  readonly deadline: number;
  readonly now: () => number;
  readonly sleep: (ms: number) => Promise<void>;
  readonly log: (msg: string) => void;
}

/** One batched request's outcome. */
type Outcome =
  | { readonly kind: 'names'; readonly names: readonly string[] }
  | { readonly kind: 'none' }
  | { readonly kind: 'retry'; readonly waitMs: number }
  | { readonly kind: 'stop'; readonly reason: string };

/**
 * Names by chat id for `chatIds`, in the given order of priority. Never
 * throws: a chat that cannot be named is absent from the map.
 */
export async function lookUpMemberNames(
  chatIds: readonly string[],
  opts: MemberNameLookupOptions,
): Promise<ReadonlyMap<string, readonly string[]>> {
  const names = new Map<string, readonly string[]>();
  const attempts = new Map<string, number>();
  let pending = [...chatIds];

  while (pending.length > 0) {
    if (opts.now() >= opts.deadline) {
      opts.log(
        `provisioner ${CHAT_MEMBERS_STEP}: time budget spent with ${String(pending.length)} chats not looked up`,
      );
      break;
    }
    const round = pending.slice(0, BATCH_SIZE * BATCH_CONCURRENCY);
    const rest = pending.slice(round.length);
    const batches = chunk(round, BATCH_SIZE);
    const results = await Promise.all(batches.map((ids) => sendBatch(ids, opts)));

    const retry: string[] = [];
    let waitMs = 0;
    let stop: string | undefined;
    results.forEach((outcomes, index) => {
      const ids = batches[index] ?? [];
      ids.forEach((chatId, position) => {
        const outcome = outcomes[position] ?? { kind: 'none' };
        if (outcome.kind === 'names') names.set(chatId, outcome.names);
        else if (outcome.kind === 'stop') stop ??= outcome.reason;
        else if (outcome.kind === 'retry') {
          const tried = (attempts.get(chatId) ?? 0) + 1;
          attempts.set(chatId, tried);
          if (tried < MAX_ATTEMPTS) {
            retry.push(chatId);
            waitMs = Math.max(waitMs, outcome.waitMs);
          }
        }
      });
    });

    if (stop !== undefined) {
      opts.log(`provisioner ${CHAT_MEMBERS_STEP}: stopped looking up members — ${stop}`);
      break;
    }
    pending = [...retry, ...rest];
    if (retry.length > 0 && opts.now() + waitMs >= opts.deadline) {
      opts.log(
        `provisioner ${CHAT_MEMBERS_STEP}: throttled past the time budget with ${String(pending.length)} chats not looked up`,
      );
      break;
    }
    if (retry.length > 0) {
      opts.log(
        `provisioner ${CHAT_MEMBERS_STEP}: ${String(retry.length)} lookups throttled, asking again in ${String(waitMs)}ms`,
      );
      await opts.sleep(waitMs);
    }
  }
  return names;
}

/** One `POST /$batch`; the outcomes in the order of `chatIds`. Never throws. */
async function sendBatch(
  chatIds: readonly string[],
  opts: MemberNameLookupOptions,
): Promise<readonly Outcome[]> {
  try {
    const response = await opts.http.request({
      resource: 'graph',
      method: 'POST',
      url: `${GRAPH_BASE}/$batch`,
      step: CHAT_MEMBERS_STEP,
      jsonBody: {
        requests: chatIds.map((chatId, index) => ({
          id: String(index),
          method: 'GET',
          url: `/chats/${encodeURIComponent(chatId)}/members`,
        })),
      },
      // SECRET — forwarded, never cached, never logged by the http layer.
      bearerToken: opts.tokens.accessToken,
      missingScopesOn403: [CHAT_READ_DELEGATED_SCOPE],
      timeoutMs: BATCH_TIMEOUT_MS,
    });
    if (response.kind !== 'ok') return chatIds.map(() => ({ kind: 'none' }));
    const byId = responsesById(response.json);
    return chatIds.map((_, index) => outcomeOf(byId.get(String(index))));
  } catch (err) {
    const reason = redactUnknown(err);
    return chatIds.map(() => ({ kind: 'stop', reason }));
  }
}

/** The `responses` of a batch answer, by request id. */
function responsesById(json: unknown): ReadonlyMap<string, Record<string, unknown>> {
  const byId = new Map<string, Record<string, unknown>>();
  if (json === null || typeof json !== 'object') return byId;
  const responses = (json as Record<string, unknown>)['responses'];
  if (!Array.isArray(responses)) return byId;
  for (const entry of responses) {
    if (entry === null || typeof entry !== 'object') continue;
    const record = entry as Record<string, unknown>;
    const id = record['id'];
    if (typeof id === 'string') byId.set(id, record);
  }
  return byId;
}

function outcomeOf(entry: Record<string, unknown> | undefined): Outcome {
  // A request the batch answer left out is treated like a throttled one.
  if (entry === undefined) return { kind: 'retry', waitMs: DEFAULT_RETRY_AFTER_MS };
  const status = typeof entry['status'] === 'number' ? entry['status'] : 0;
  if (status >= 200 && status < 300) {
    const body = entry['body'];
    const value =
      body !== null && typeof body === 'object'
        ? (body as Record<string, unknown>)['value']
        : undefined;
    const names = parseMemberNames(value);
    return names === undefined ? { kind: 'none' } : { kind: 'names', names };
  }
  if (RETRYABLE.has(status)) return { kind: 'retry', waitMs: retryAfterMs(entry['headers']) };
  if (REPEATING.has(status)) {
    return { kind: 'stop', reason: `a batched member lookup answered ${String(status)}` };
  }
  // 404 (chat gone) and anything else: this chat stays unnamed.
  return { kind: 'none' };
}

/** `Retry-After` (seconds) of a batched response, capped. */
function retryAfterMs(headers: unknown): number {
  if (headers === null || typeof headers !== 'object') return DEFAULT_RETRY_AFTER_MS;
  const entry = Object.entries(headers as Record<string, unknown>).find(
    ([name]) => name.toLowerCase() === 'retry-after',
  );
  const seconds = Number(entry?.[1]);
  if (!Number.isFinite(seconds) || seconds < 0) return DEFAULT_RETRY_AFTER_MS;
  return Math.min(seconds * 1000, MAX_RETRY_AFTER_MS);
}

/** A member collection → the display names, or `undefined` when there are none. */
export function parseMemberNames(value: unknown): readonly string[] | undefined {
  if (!Array.isArray(value)) return undefined;
  const names: string[] = [];
  for (const member of value) {
    if (member === null || typeof member !== 'object') continue;
    const displayName = (member as Record<string, unknown>)['displayName'];
    if (typeof displayName === 'string' && displayName.trim() !== '') {
      names.push(displayName);
    }
  }
  return names.length > 0 ? names : undefined;
}

function chunk<T>(items: readonly T[], size: number): readonly (readonly T[])[] {
  const chunks: T[][] = [];
  for (let start = 0; start < items.length; start += size) {
    chunks.push(items.slice(start, start + size));
  }
  return chunks;
}
