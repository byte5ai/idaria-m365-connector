/**
 * Setup field of the moderation follow-up service: the mailbox that
 * organises the follow-up meetings and sends the protocol mail.
 *
 * Optional, with no default. A moderator sends in the name of the instance,
 * so which mailbox that is must be an administrator decision; without it the
 * service is still published and answers `not_configured`.
 */

import type { ConfigAccessor } from '@idaria/plugin-api';

import { isBareAddress, normaliseAddress } from './addresses.js';

/** Setup-field key: organiser and sender mailbox for moderation follow-ups.
 *  The stored key keeps its name from before the glossary (installed instances
 *  hold a value under it, and the kernel moves no setup keys of a plugin). */
export const MODERATION_ORGANIZER_MAILBOX_FIELD = 'facilitation_organizer_mailbox';

export type OrganizerMailboxConfig =
  | { readonly kind: 'configured'; readonly mailbox: string }
  | { readonly kind: 'not-configured'; readonly reason: string };

/** Never throws: a missing or malformed value is a result, not an error. */
export function readOrganizerMailbox(
  config: Pick<ConfigAccessor, 'get'>,
): OrganizerMailboxConfig {
  const raw = config.get<unknown>(MODERATION_ORGANIZER_MAILBOX_FIELD);
  if (typeof raw !== 'string' || raw.trim().length === 0) {
    return {
      kind: 'not-configured',
      reason: `setup field '${MODERATION_ORGANIZER_MAILBOX_FIELD}' is empty`,
    };
  }
  const mailbox = normaliseAddress(raw);
  if (!isBareAddress(mailbox)) {
    return {
      kind: 'not-configured',
      reason: `setup field '${MODERATION_ORGANIZER_MAILBOX_FIELD}' is not a mailbox address`,
    };
  }
  return { kind: 'configured', mailbox };
}
