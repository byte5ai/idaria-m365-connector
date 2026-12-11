/**
 * Moderation follow-up service (`moderation.followup`, byte5ai/idaria#2043).
 * Contract types live in `@idaria/plugin-api`; this is the Microsoft 365
 * provider.
 */

export {
  createModerationFollowupService,
  MODERATION_FOLLOWUP_CAPABILITY,
  MODERATION_FOLLOWUP_SERVICE_NAME,
} from './service.js';
export type { ModerationFollowupOptions } from './service.js';
export {
  createGrantGate,
  GRANT_VERIFICATION_SERVICE_NAME,
  GRANT_VERIFICATION_TIMEOUT_MS,
} from './grantVerification.js';
export type { GrantGate, GrantGateOptions, GrantVerdict } from './grantVerification.js';
export {
  MODERATION_ORGANIZER_MAILBOX_FIELD,
  readOrganizerMailbox,
} from './config.js';
export type { OrganizerMailboxConfig } from './config.js';
export { createAppOnlyGraphTransport } from './transport.js';
export type {
  AppOnlyGraphTransportOptions,
  FollowupGraphOperation,
  FollowupGraphRequest,
  FollowupGraphResponse,
  FollowupGraphTransport,
} from './transport.js';
