# Changelog

Versions before 0.9.1 are described in the commit history and in the
"since x.y.z" notes of `README.md`, `INTEGRATION.md` and `docs/`.

## 0.16.0 — unreleased

### Breaking: the kernel's glossary code names (byte5ai/idaria#2978)

The kernel renamed its code names to the product glossary as a hard cut, with
plugin-api 2.0.0. This version follows; it does not install on a kernel with
plugin-api 1.x, and 0.15.x does not install on a kernel with 2.x.

- `compat.core` is `>=2.0.0 <3.0`; the `@idaria/plugin-api` devDependency is
  2.0.0.
- The follow-up service is provided as `moderation.followup@1` (was
  `facilitation.followup@1`), typed by `ModerationFollowupService` and
  `MODERATION_FOLLOWUP_SERVICE_NAME` of plugin-api. The grant field is
  `moderationId` (was `facilitationId`), also in the log line
  (`moderation.followup op=… moderation=…`).
- Own names follow: `createModerationFollowupService`,
  `ModerationFollowupOptions`, `MODERATION_FOLLOWUP_CAPABILITY`,
  `MODERATION_ORGANIZER_MAILBOX_FIELD`, the folder `src/moderationFollowup/`
  and `docs/moderation-followup.md`.
- Unchanged on purpose: the setup key `facilitation_organizer_mailbox` (a
  stored value on installed instances; the kernel moves no setup keys of a
  plugin), the plugin id, `teamsProvisioner@1`, `microsoft365.graph@1`,
  `grantVerification@1`, and every Microsoft name (Graph, Bot Framework
  `/v3/conversations`, Entra, OAuth).

The entries below were written before this cut; where they say
`facilitation.followup` or `>=1.120.0 <2.0`, the lines above replace them.


- Texts use the words of the binding glossary of 2026-12-08 (`docs/terminology.md`
  in byte5ai/idaria): administrator, kernel, integration, moderator and
  moderation, model, instance, Microsoft Teams. This covers the README, the
  docs, code comments, the setup guide in `manifest.yaml` and messages people
  read; the setup field label is now "Organisator-Postfach für Moderation".
  Code names (`facilitation.followup`, `facilitation_organizer_mailbox`, the
  plugin id) are unchanged, they follow the kernel. The display name in the
  manifest is now "Microsoft 365 Integration" (was "Microsoft 365 Connector");
  the repository name, the package name and the plugin id stay. The setup guide
  says "idaria Admin" for the administration UI. No version bump.
- Packaging: `npm run package` now runs `tsc` itself on an empty `dist/` (no `composite`, no build-info cache) and stops on type errors, so the ZIP can no longer miss a module or carry files of deleted sources (byte5ai/idaria-plugin-starter#15). `npm run build` beforehand is no longer needed. No version bump.
- Builds against `@idaria/plugin-api` from npm (exact `devDependency`
  1.120.0, ADR 0405 in byte5ai/idaria) instead of a core checkout next to this
  repository; `npm ci` is the whole setup. The tsconfig `paths` entry to
  `../odoo-bot` is gone.
- **`compat.core` is `>=1.120.0 <2.0`** (was `>=1.78.0`): its lower bound
  equals that devDependency, and `npm run package` refuses to build when they
  differ, so the plugin compiles against the oldest host it promises to
  support. 1.120.0 is the first plugin-api version on npm. The next released
  version therefore installs only on kernels from v0.271.1; installed versions
  keep running. Publish it only after the instances it serves run v0.271.1 or
  later (idaria.byte5.net runs v0.267 as of 2026-12-07).
- No runtime change: built from the same source, `dist/` and the packaged
  `package.json` are byte-identical to the build against the core checkout.

## 0.15.0

The delegated sign-out is named for what it does, and `recoverableByRefresh`
is contractual (byte5ai/idaria-m365-connector#13, ADR 0403 in the core).

- `teamsProvisioner@1` gains `forgetLocalDelegatedTokens`. It is synchronous
  and local, like the method it replaces: it tells the caller to delete its
  stored tokens and returns the admin-consent URL. Nothing is revoked at
  Microsoft; the tenant's consent stays. The result type is now
  `DelegatedForgetResult` (same shape), the helper `forgetInstructions`.
- `revokeDelegatedSignIn`, `DelegatedRevokeResult` and `revokeInstructions`
  stay as deprecated aliases with the same behaviour. The method is not removed
  within `teamsProvisioner@1`: kernels before ADR 0403 require it to offer
  delegated catalog publishing.
- `DelegatedTokenExpiredError.recoverableByRefresh` is documented as required
  and as the only field a caller decides on; `reason` is diagnostic. Every
  version since 0.6.0 already set it; a test now pins both mappings.
- `getDelegatedSignInStatus` is documented as describing only the token set it
  is handed.
- Not changed: a device-code flow still does not survive a restart of the
  caller (#13 stays open for that). `compat.core` is unchanged; the new
  connector works on kernels with and without ADR 0403.

## 0.14.0

Chat installs and removals can run in the signed-in administrator's name.
Seen on idaria.byte5.net on 2026-12-05: after the kernel removed an agent from
a group chat with the app's own permissions, Teams wrote "Teresita … removed
CEO from the chat", naming a chat member who had done nothing.

- The delegated sign-in asks for one more scope,
  `TeamsAppInstallation.ReadWriteAndConsentForChat` (admin consent required).
  The publisher app declares it and an adopted app is repaired by merge, as
  with `Chat.ReadBasic` in 0.8.0. The `…AndConsent` variant is needed because
  agent packages declare resource-specific permissions; it also covers the
  removal, so no second scope is requested.
- `installToChat` and `uninstallFromChat` take an optional
  `delegatedAccessToken`. With it, the install and the `DELETE` run on that
  token (the installation lookup stays app-only). A delegated 401, 403, 404 or
  `ResourceSpecificPermissionsMismatch` falls back to the app-only call of
  before; a 404 on the delegated `DELETE` retries app-only at once instead of
  entering the settle loop. Other errors are thrown as before. The result
  carries `actor` (`'signed-in-user'` or `'application'`) and, after a
  fallback, `delegatedFallbackReason`. The token is never logged.
- `getDelegatedSignInStatus` reports `coversChatInstall`; `coversChatInstall`
  and `CHAT_INSTALL_DELEGATED_SCOPE` are exported.
- A refresh now asks for the scopes the stored credential already carries,
  not the current sign-in set. Asking a refresh for a scope the tenant has not
  consented to fails the exchange (AADSTS65001); without this, installing
  0.14.0 would have stopped catalog publishing until an admin consented.

Verified on the byte5 tenant on 2026-12-05 after the admin consent: a delegated
`DELETE /chats/{id}/installedApps/{id}` with only
`TeamsAppInstallation.ReadWriteAndConsentForChat` answered 204 (Graph's
permission table for that verb does not list the scope), and the chat's
`teamsAppRemovedEventMessageDetail` named the signed-in user as initiator. The
app-only removals before it in the same chat named a chat member who had done
nothing.

## 0.13.2

Removing an agent's Teams app could report "already absent" while the app stayed
installed. Seen against a tenant on 2026-12-04, twice with the app still in the
team afterwards and the caller's record of it gone:

- the filtered lookup (`$filter=teamsApp/id eq '…'`) returned nothing for an app
  the full list of the same team showed;
- the `DELETE` of an installation the lookup had just returned answered 404.

`uninstallFromTeam` and `uninstallFromChat` now say `already-absent` only when
Graph's list confirms it. A filtered miss is followed by a read of the full list
(all pages); a 404 on the `DELETE` is followed,
after three seconds, by another lookup; while the installation is still listed
the `DELETE` is repeated, three attempts in all, followed by one last lookup. If
it is still listed then, the step throws `InstallationRemovalUnconfirmedError`
instead of reporting a removal that did not happen, so the caller keeps its record
and can try again. A full list that cannot be read to the end (a later page
answers 404, a next link leaves the collection, more than 20 pages) throws
`InstallationListIncompleteError` instead of answering `already-absent`. No new permission, no
change to the install direction. Why Graph gave those two answers is not known:
with a delegated token neither could be reproduced in a quiet team (a fresh
install was listed after about ten seconds by both queries, and a change to
another app did not hide it). Verified against a fake Graph and by removing two
apps from a test team through the kernel; the two wrong answers themselves were
not seen again.

## 0.13.1

Teams chat search for large tenants (the "Gespräch zuordnen" dialog of the
agents canvas, byte5ai/idaria-admin#23). On idaria.byte5.net, with about 4,560
chats, the list was cut short and 815 chats without a topic had no name.
Verified against a fake Graph; not run against a tenant.

### Fixed

- **Every chat without a topic gets member names.** `listChats` looked up at
  most 100 untitled chats, one `GET /chats/{id}/members` each. It now looks
  up all of them through Graph JSON batching (`POST /$batch`, twenty requests
  per batch, three batches at a time, group chats first). A batched request
  answering 429, 503 or 504 is asked again after its own `Retry-After` (at
  most 30 s, three attempts); 404 skips that chat; 401/403 or a failed batch
  stops the lookups, and the listing still returns. Same scope as before
  (`Chat.ReadBasic`), only `displayName` is read.
- **The chat listing has room for large tenants.** The bounds rose from 200
  pages and 60 seconds to 400 pages and four minutes (paging and lookups
  together). The kernel enumerates chats in the background behind a bounded
  wait and keeps the result for 15 minutes, so no request waits longer. Four
  minutes stays inside the kernel's five-minute token refresh margin.
- A chat that Graph returns on two pages of one listing is listed once.

## 0.13.0

<!-- rebrand-keep:start -->
### Product rename omadia -> idaria

- The plugin id is now `@idaria/integration-microsoft365` (was `@omadia/integration-microsoft365`). Hard cut, no alias for the old id. Consumers that name it (`depends_on`, `requires`, `service_types.from`) must use the new id.
- The peer dependency moved from `@omadia/plugin-api` to `@idaria/plugin-api`; `tsconfig` paths and the test bundle externals follow.
- Kept on purpose: `PUBLISHER_APP_UNIQUE_NAME_PREFIX` stays `omadia-teams-publisher`. It is the Entra `uniqueName` (`omadia-teams-publisher-<tenantId>`) by which `ensurePublisherApp` finds the tenant's existing publisher app again; renaming it would register a second app in every tenant.
<!-- rebrand-keep:end -->
- Renamed labels: the publisher app's default display name is now `idaria Teams App Publisher`. It is only used when the app is created; an existing publisher app keeps its portal name. The Bot Connector probe sends the fabricated member id `29:idaria-probe` (nothing stores or compares it).
- Unchanged: services (`microsoft365.graph`, `teamsProvisioner`, `facilitation.followup`), setup fields, vault keys, behaviour.

## 0.12.1

### Fixed

- `provides:` now lists `microsoft365.graph@1`, the versioned ref of the `microsoft365.graph` service type. The Plugin Builder derives a generated agent's `requires:` from the provider's `provides:` major (byte5ai/idaria#1779); without this entry a builder draft reading Graph failed codegen ("declares no 'microsoft365.graph@<major>' under provides:"), and before that the installed agent failed to activate with `capability_not_declared`. Existing consumers (the Teams channel, the calendar tools) are unaffected: they keep reaching the service as before.

## 0.12.0

### Added

- `GraphClient.fetchChannelMessage({ teamId, channelId, rootMessageId, messageId })`: reads a Teams channel message (thread root or reply) from `/teams/{team}/channels/{channel}/messages/{root}[/replies/{id}]`. A channel thread is not a chat: `fetchChatMessage` answers 404 "Invalid ThreadId" for it (live finding 2026-11-21, Teams attachment lookup at a facilitation start in a channel thread). Needs `ChannelMessage.Read.Group` (RSC, already in the Teams app package) or `ChannelMessage.Read.All`.
- `GraphRequestError` (exported, with `GRAPH_NOT_PERMITTED`): `fetchChannelMessage` throws it on a non-2xx answer with `status` and, for 403, `code: 'not_permitted'`. The message format `graph channelMessage <status> …` is unchanged. A 403 happens when the app token lacks `ChannelMessage.Read.Group` in that team, for example a facilitator with its own Teams bot app; callers can treat it as "not permitted" instead of a failure.

## 0.11.0

Spec 2042 plugin boundary (byte5ai/idaria#2053). No tools are registered by this plugin (service-only), so there are no `capabilities:` entries to add.

### Changed

- `compat.core` is now `>=1.78.0 <2.0`.
- `permissions.network.outbound` gained `smba.trafficmanager.net`, the Bot Connector host `teamsProvisioner` reaches (`src/teamsProvisioner/botProbe.ts:60,162`). It was missing from the allow-list.

### Known, not changed

All network goes through global `fetch` or SDKs with their own transport, not `ctx.http`: `src/graphClient.ts:65,149`, `src/teamsProvisioner/http.ts:296`, `src/teamsProvisioner/delegatedAuth.ts:332`, `src/teamsProvisioner/botProbe.ts:99`, `src/facilitationFollowup/transport.ts:72` (all `opts.fetchImpl ?? fetch`), `@microsoft/microsoft-graph-client` (`src/graphCalendarClient.ts:1,102`) and `@azure/msal-node` (`src/graphObo.ts:1,83`). Moving them is a follow-up once the kernel observes the traffic.

## 0.10.0

The connector verifies the kernel-issued grant (byte5ai/idaria#2078, spec 2043
§5.11, M1 of the spec alignment). Verified against a fake kernel service and a
fake Graph; nothing ran against a kernel or a tenant.

### Added

- **`facilitation.followup` asks the kernel before every operation.** When the
  caller's `FollowupGrant` states `grantId`, `freeBusy`, `createInvitation` and
  `sendMail` call `grantVerification.verify({ grantId, operation, recipients })`
  with `free_busy`, `create_invitation` or `send_mail` and every address the
  call reaches (trimmed, lower-cased, de-duplicated). The kernel is asked at
  every call, never cached. `freeBusy` asks once for all attendees, not once
  per getSchedule request.
- **The kernel is the last step before the token and Graph requests.** The
  connector's own checks run first (allow-list, organiser mailbox, request
  validation); a call they refuse never reaches the kernel. A use the kernel
  records as allowed is therefore one that is about to be sent.
- **New refusal code `grant_refused`.** Any answer other than `allowed: true`
  ends the call before the token endpoint and Graph are reached. The message
  carries the kernel's code and wording, for example
  `the kernel refused the grant (revoked): this grant was revoked`; for
  `recipient_not_covered`, `rejected` lists the addresses the kernel named.
- **No answer refuses.** The kernel answering `unavailable`, `verify()`
  throwing, no answer within 10 seconds, an answer of another shape or a
  failing service lookup: all `grant_refused`.
- **A stated grant id on a kernel without `grantVerification` refuses**, with
  `grant_refused` and "the kernel offers no grant verification". A caller that
  states a grant expects it to be checked.
- **The audit line states the verification.** A new last field `grant=` with
  `allowed`, `refused:<kernel code>`, `refused:unavailable`,
  `refused:no_kernel_service`, `not_asked:no_grant_id`, or
  `not_asked:refused_locally` for a call the connector's own checks ended
  before the kernel was asked.
- Manifest: `optional_requires: ["grantVerification@^1"]`. The service is
  looked up at every call, because the kernel publishes it after this plugin
  activates.

### Unchanged

- **The allow-list of the call stays the connector's own check.** Every
  address has to be in `grant.allowed`, whatever the kernel grant covers, else
  `recipient_not_allowed` as before.
- **A caller without `grantId`** (an engine before kernel grants) is not
  verified with the kernel: allow-list only, as in 0.9.x, on any kernel.

### Changed

- Every audit line of `facilitation.followup` ends with the new `grant=` field.
  Anything that parses these lines to the end of the line has to allow for it.

## 0.9.3

Fix for rollout defect D22 of native facilitators (byte5ai/idaria#2043).
Verified against a fake Graph; nothing ran against a tenant.

### Fixed

- **A 403 on a follow-up write to a fresh app registration is no longer
  reported as missing admin consent.** `applications.addPassword` and
  `servicePrincipals.create` run seconds after the registration was created or
  found with `Application.ReadWrite.OwnedBy`, so the permission is granted; a
  403 there is Entra not having replicated the new object's owner yet. It is
  now retried on the same budget as the 404 (8 attempts, about 40 s). Live, the
  403 came 8 seconds after the create and the identical re-run succeeded.
- When that budget runs out the error is the transient
  `DirectoryReplicationError`, not `ConsentMissingError`. It has two new
  optional fields, `lastStatus` (403 or 404) and `lastDetail` (Graph's
  wording), and for a 403 its message says so:
  `directory_replication_pending: graph <step> still answered 403 after …`.
  The message of the 404 case is unchanged.
- The refused call and Graph's answer are logged at each such retry.

### Unchanged

- A 403 on `applications.create` or `applications.findByUniqueName` is still
  `ConsentMissingError`, on the first answer.

## 0.9.2

Fixes for rollout defect D10 of native facilitators (byte5ai/idaria#2043): after
a reset, the next provisioning produced a bot the Bot Connector rejects with 401
for good, while Azure reported it healthy. The cause was a chain: a purge asked
milliseconds after the delete answered `already-absent`, the next run restored
the soft-deleted application with its old client id, and the bot resource was
re-created under that app id. Verified against a stateful fake of Entra, Azure
Resource Manager and the Bot Connector; nothing ran against a tenant.

### Added

- **`probeBot({ appId })`**: asks the Bot Connector, as the bot, whether it knows
  the bot. `rejected` for a Connector 401 or an `invalid_client` at the token
  endpoint, `known` for any 2xx or a 400/403/404/405, `unverified` otherwise.
  The kernel calls it when present (byte5ai/idaria#2097). Not verified against
  a tenant: what a healthy bot answers for the fabricated member id the probe
  sends; details in `docs/teams-provisioner.md`.
- **`findDeletedAppRegistration({ appId })`**: looks for an application in the
  recycle bin. Throws `RecycleBinUnreadableError` when the bin cannot be read.
  The kernel's reset confirms a purge with it; without it that confirmation
  was skipped.

### Fixed

- **A purge no longer reports `already-absent` for an application deleted
  moments ago.** After a delete made through the connector it looks into the
  recycle bin up to 6 times (about 30 s), purges the tombstone when it appears,
  and answers the new outcome `unconfirmed` (with `detail`) when it does not.
- **`createAppRegistration` never restores a soft-deleted application.** A
  tombstone holding the `uniqueName` is permanently deleted and a new
  application is created, with a new client id.
- **`createBot` refuses an app id whose bot resource was deleted**
  (`BotAppIdRetiredError`, `bot_app_id_retired: …`). `deleteBot` records the
  app id in the plugin vault under `teams_retired_bot_app:<appId>`.
- **A failed Teams-channel enablement keeps the bot resource** instead of
  deleting it, so the re-run does not create a second one under the same app id.

### Changed

- `purgeDeletedAppRegistration` answers `unconfirmed` instead of
  `already-absent` when the recycle bin cannot be read.
- `deleteAppRegistration` and `deleteBot` each make one read before the delete
  (object id, app id).
- A bot deleted before 0.9.2 is not recorded as retired; the guard covers
  deletes made from this version on.

## 0.9.1

Fixes for two defects of the Teams provisioner found at the rollout of native
facilitators (byte5ai/idaria#2043, defects D7 and D8), and a packaging check.
No tenant was available for these changes: they are verified against a fake
Graph, the error body being the one Graph answered at the rollout.

### Fixed

- **A Graph error no longer loses its reason (D7).** A team install refused by
  the team's resource-specific consent check reached the kernel as
  `…backend request [redacted]. Workload Unknown. Request Url:
  https://teamsgraph.teams.microsoft.com/v1.0/groups/c6031502-025…`. Two things
  removed the reason:
  - the secret redaction replaced any run of 60 or more word characters, and
    `IsUserAuthorizedToGrantGroupResourceSpecificPermissionsRequest` is 62
    letters. A run of letters only is now kept; runs with a digit, `-` or `_`
    are redacted as before;
  - error bodies were cut at 200 characters and request URLs at 120. The
    bounds are now 2,000 and 500, after redaction.
- **`ProvisioningRequestError.graphError`** (new, optional): the parsed error
  envelope as fields, `code`, `innerCode`, `message`, `requestId`,
  `clientRequestId` and `body` (at most 4,000 characters). Redacted like the
  message. It holds what the API answered, never a token and never the request
  body. The kernel reads `code`, `innerCode`, `message` and `body`
  (byte5ai/idaria#2095).
- **The chat listing pages to the end (D8).** `listChats` stopped after 20
  pages and returned what it had as if it were everything; on a tenant with
  more than 725 chats the picker's list was short without a sign. It now
  follows `@odata.nextLink` up to 200 pages or 60 seconds.
- **`listChats` and `listTeams` report truncation.** The returned array has a
  non-enumerable `truncated` property: `true` when a page or time bound, or a
  repeating next link, stopped the listing. `listChats` also has
  `withoutMemberNames`, the number of chats that have neither a topic nor
  member names. Iterating, `JSON.stringify` and deep comparison of the array
  are unchanged.

### Changed

- **`listChats` no longer expands members on every page.** Only chats without
  a topic get `memberNames`, through `GET /chats/{id}/members` (delegated
  `Chat.ReadBasic`, the scope the listing already needs): at most 100 per
  listing, group chats first, five at a time. A chat with a topic comes
  without `memberNames`. A consumer that searched chats by member name finds
  only untitled chats that way now.

### Added

- `npm test` runs `npm run package` and checks every entry of the zip against
  a mirror of the kernel's zip ingest rules. `npm test` therefore needs
  `npm run build` first.
