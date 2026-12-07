# Sessions

This document covers owner-scoped Finch Sessions for mini tools. Use `ctx.sessions` when your mini tool needs its own long-running conversations, such as a bot that mirrors an external platform, a background agent that processes jobs, or a tool that spawns a dedicated side-channel for a user request.

By default a mini tool can only access Sessions it owns. Global wait grants (§6.1) and the explicit related Bot wait grant (§6.2) expose only their specified wait scope, never other Sessions' conversation history or ownership.

---

## 1. Manifest prerequisites

You must declare both a session container and the `sessions` permission:

```json
{
  "finch": {
    "manifestVersion": 1,
    "id": "my-bot",
    "name": "My Bot",
    "contributes": {
      "sessionContainers": [
        {
          "id": "inbox",
          "icon": "message-circle",
          "title": "Bot Inbox",
          "description": "One conversation per external contact",
          "agentProfile": "responder",
          "starterPrompts": [
            {
              "title": "Start session",
              "description": "Open a new conversation",
              "prompt": "Hello! I'm ready to help."
            }
          ]
        }
      ],
      "agentProfiles": [
        {
          "id": "responder",
          "name": "Responder",
          "description": "Concise bot personality",
          "prompt": "You are a concise bot. Keep replies short and mobile-friendly."
        }
      ]
    },
    "permissions": {
      "sessions": true
    }
  }
}
```

Rules:

- `contributes.sessionContainers[].id` is scoped to your mini tool. You can only create containers you declared.
- `permissions.sessions` is required for every `ctx.sessions` call. Answering interaction cards additionally needs `permissions.sessionInteractions` — see section 6.1.
- Optional `agentProfiles` declares fixed system-prompt personas. A profile is bound to a **container**, not to an individual `create()` call: set `sessionContainers[].agentProfile` to the profile id and every Session born in that container automatically carries it. This works in both modes — required for `assistant`, optional for `inbox` (e.g. a Bot container giving every inbound conversation the same persona) — whether the user clicks "New chat" in the Finch UI or your mini tool calls `ctx.sessions.create()`. The profile prompt is appended to Finch's base system prompt; it cannot override safety rules or permissions. Sessions outside a container (plain conversations, Space-targeted Sessions) never carry a profile.
- Finch injects the profile as a **partner of the user's own Finch assistant**, and both identities coexist: the assistant keeps its name, personality, memory, and safety rules, while your profile supplies the specialty and division of labor. Asked "who are you", it introduces itself as the Finch assistant's partner `<profile name>` and what it can do here. So write `prompt` as a specialty plus working style — never as "you are a brand-new AI unrelated to Finch", and do not hardcode an assistant name, since the user may have renamed theirs.
- `icon` follows the same `IconRef` rules as Composer actions: use a built-in Finch icon id, or register an SVG icon pack and reference this mini tool's icon with `ext:<iconId>`. Finch qualifies it automatically; only cross-pack icons need `ext:<packId>/<iconId>`. Falls back to `bot` if omitted.
- `title` and `description` support `LocalizedString`; you can also override them in `i18n/<locale>.json` under `sessionContainers.<id>`.
- `starterPrompts` cards appear on the container home. Finch shows at most four cards. When the user clicks a card, Finch creates a new container Session and sends the card's `prompt` as the first message.
- `mode` (optional, `'inbox' | 'assistant'`) picks the container's home-page behavior:
  - `inbox` (default) — Bot / multi-agent aggregation. Sessions are created by the mini tool itself; the home page shows a Session list with no "new chat" entry, and the container supports the per-container default model (see §4). `agentProfile` is optional here but usually wanted: it is what gives every inbound conversation a consistent persona (e.g. "reply in short, mobile-friendly messages" for a chat Bot).
  - `assistant` — an industry-scenario assistant. The user starts conversations themselves; the home page shows a role introduction plus `starterPrompts`, hides the container model picker, and **requires** `agentProfile` to be set (new Sessions auto-bind to that profile).

### 1.1 Mini tool settings menu

A mini tool may reserve **one unified settings menu**, declared at the top level of `contributes`. One declaration renders in two surfaces:

- **Container headers** — every session container this mini tool owns. In `inbox` mode the button sits beside the model picker; in `assistant` mode it sits in the assistant header action area.
- **Toolcase** — on the mini tool card, left of the enable toggle, and in the detail page action row.

The manifest declaration controls whether the button exists; dynamic `getMenu()` results must never be used as the visibility signal.

```json
{
  "contributes": {
    "settingsMenu": {
      "icon": "settings",
      "tooltip": "Account and connection settings"
    }
  }
}
```

Register the one runtime provider during activation:

```ts
let signedIn = false;
const menu = ctx.settingsMenu.register({
  async getMenu({ surface }) {
    // `surface` is 'container' | 'toolcase'; `containerId` is present only on 'container'.
    return signedIn
      ? [
          { id: 'status', label: 'Connection status', description: 'Signed in', iconName: 'toggle-right', disabled: true },
          { id: 'logout', label: 'Sign out', iconName: 'log-in' },
        ]
      : [
          { id: 'status', label: 'Connection status', description: 'Signed out', iconName: 'toggle-left', disabled: true },
          { id: 'login', label: 'Sign in', iconName: 'log-in' },
        ];
  },
  async execute(_context, itemId) {
    if (itemId === 'login') {
      await ctx.ui.showModalDialog({
        title: 'Sign in',
        message: 'Complete account authorization.',
        actions: [{ id: 'close', label: 'Close' }],
      });
    }
  },
});
ctx.subscriptions.push(menu);
```

Rules:

- Finch calls `getMenu()` every time the user opens the menu, so it should return the latest state.
- A status display is not an action. Return it as a disabled row and return login/logout as separate actionable rows with distinct ids.
- `separator: true` is a standalone structural item, not an attribute of the row below it. Return `{ id: 'account-divider', label: '', separator: true }` followed by a separate login/logout row without `separator`.
- Every actionable row needs `iconName`, following the standard `IconRef` rules.
- `settingsMenu.icon` is optional and follows the same `IconRef` rules (a built-in id, or `ext:<iconId>` for this mini tool's registered SVG; only cross-pack icons need `ext:<packId>/<iconId>`). Omitted, it falls back to `sliders-horizontal` — **not** the container's own `bot` fallback; these are two independent icons. `settingsMenu.tooltip` falls back to "Settings". Both container modes and the Toolcase render the exact same button, so one declaration covers all of them.
- A successful `execute()` automatically asks Finch to refresh this menu. If state changes later in a background OAuth callback or polling loop, call `menu.notifyUpdate()`; Finch re-fetches immediately while the menu is visible.
- Empty or failed `getMenu()` results do not remove the button. The manifest `settingsMenu` declaration remains authoritative.
- When the manifest also declares a top-level `settings` schema, Finch appends a built-in **Settings** row that opens the native settings form. With a `settings` schema and no `contributes.settingsMenu`, the button still appears and clicking it opens the form directly — including while the mini tool is disabled, since the native form does not need a running host.

#### Legacy: container-scoped settings menu

`contributes.sessionContainers[].settingsMenu` + `ctx.sessionContainers.registerSettingsMenu(containerId, provider)` is the older API. It still works, but the button **only renders in that one container's header** and never reaches the Toolcase. Do not use it in new mini tools.

```ts
// Deprecated — prefer ctx.settingsMenu.register().
const legacy = ctx.sessionContainers.registerSettingsMenu('inbox', { getMenu, execute });
```

For compatibility, when a mini tool has exactly one legacy container menu and no `contributes.settingsMenu`, Finch promotes that menu into the Toolcase card and detail page so already-shipped mini tools keep a usable entry point.

---

## 2. Container vs Space vs plain chat placement

When you create a Session you choose where it lives:

- **Container placement**: the Session appears inside your mini tool's own container. Use `containerId` matching one of your declared `sessionContainers`.
- **Space placement**: the Session appears in a normal Space conversation list, as if the user created it, but it is still owned by your mini tool. Use `space: { spaceId: '...' }` and omit `containerId`. Call `ctx.spaces.list()` first to discover available Space ids/names (see §2.1) — do not guess Space ids.
- **Plain chat placement** (default when you pass neither): omit both `containerId` and `space`. The Session appears in the normal chat list with no container and no Space, using the global default cwd/model — exactly like a user-created "New Chat" — while remaining owned by your mini tool.

```ts
// Inside the mini tool's own container
const s1 = await ctx.sessions.create({ containerId: 'inbox' });

// Inside a normal Space, owned by this mini tool
const s2 = await ctx.sessions.create({ space: { spaceId: 'space-123' } });

// Plain conversation, no container and no Space
const s3 = await ctx.sessions.create({ title: 'Quick note' });
```

You cannot mix `containerId` and `space` in the same `create()` call.

### 2.1 Discovering Spaces with `ctx.spaces.list()`

`ctx.spaces` is a read-only Space directory gated by the same `permissions.sessions` as `ctx.sessions`. Use it to resolve a `spaceId`/name ahead of a Space-placed `create()` call, without needing to already be running inside that Space:

```ts
const spaces = await ctx.spaces.list();
// [{ id: 'space-123', name: 'Marketing', alias: 'mkt', directoryPath: '/Users/me/marketing' }, ...]

const target = spaces.find((s) => s.name === 'Marketing');
if (target) {
  await ctx.sessions.create({ space: { spaceId: target.id } });
}
```

The same data is available to a static `appPanel` page (no backend tool call needed) via the JS Bridge: `await window.finch.spaces.list()`.

---

## 3. Creating a Session

```ts
const session = await ctx.sessions.create({
  containerId: 'inbox',          // required for container placement
  title: 'Chat with Alice',      // optional; users can rename later
  // No profileId: the container's declared agentProfile is applied automatically.
  activity: 'interactive',       // default
  permissionMode: 'ask',         // optional override; default is acceptCalls
  initialMessage: {
    text: 'Hello from the bot.',
    idempotencyKey: 'welcome-alice-2026-01-01',
  },
});

console.log(session.sessionId);
```

`create()` options:

| Option | Type | Notes |
|---|---|---|
| `containerId` | `string` | Required for container placement. Must match a declared `sessionContainers` id. Mutually exclusive with `space`. Omit both `containerId` and `space` for plain chat placement. |
| `space` | `{ spaceId: string }` | Required for Space placement. Mutually exclusive with `containerId`. |
| `title` | `string` | Optional initial title. |
| `profileId` | `string` | **Deprecated and ignored.** The Agent profile comes from the container's `agentProfile` declaration and is applied automatically. Passing it never fails session creation — Finch logs a deprecation warning and ignores the value. Declare the profile on the container instead. |
| `activity` | `'interactive' \| 'background'` | Defaults to `interactive`. |
| `permissionMode` | `'ask' \| 'acceptCalls'` | Defaults to `acceptCalls`. Pass `ask` when the Session should pause for each permission decision. |
| `context` | `'caller'` | Only valid during an Agent tool call; inherits the caller's cwd, model, policy, and Space context. |
| `initialMessage` | `SessionUserMessage` | Optional first message, sent atomically with Session creation. |

A failed `create()` with `initialMessage` does not leave a ghost Session.

### 3.1 Changing an existing Session's permission mode

A mini tool may switch any Session it owns between `acceptCalls` and `ask` without replacing the Session or losing conversation history:

```ts
await ctx.sessions.setPermissionMode(session.sessionId, 'ask');
// Later, after an explicit user setting change:
await ctx.sessions.setPermissionMode(session.sessionId, 'acceptCalls');
```

The change is persisted, applies to future resumed/queued turns, and is synchronized to a currently active Runner. Switching `ask → acceptCalls` resolves only pending calls that Finch's existing `acceptCalls` policy permits. It never approves a dangerous operation. Switching `acceptCalls → ask` affects the next permission decision and cannot undo a tool that already started.

Only `'ask' | 'acceptCalls'` are accepted; mini tools cannot select `auto`. The call is owner-scoped and uses the existing `permissions.sessions` gate. Dangerous permission waits may still be rejected through `respondToWait()`, but approval remains available only to a human in Finch Desktop—not through a bot callback.

For an external bot that relays permission cards, use an `interactive` Session. Background Sessions run without a live approval surface and do not emit waits for remote handling.

---

## 4. Container default model

Users can pick a default model for each container from the container row menu. After that, every `ctx.sessions.create({ containerId })` automatically uses that model. If none is chosen or the model is unavailable, Finch falls back to the global default.

**It only seeds new Sessions.** Once a Session exists it owns its model: a Session's own selection (the user's change in Finch's Composer, or an explicit `send(..., { model })`) governs every later turn of that Session, and a change to the container default never reaches Sessions that already exist — including the long-lived per-contact Sessions a chat Bot reuses.

Your mini tool cannot read or override this preference. It is a user setting, not an API parameter. Space-placed Sessions do not use container models. Container default model selection only applies to `inbox`-mode containers; `assistant`-mode containers hide the model picker entirely (see §1).

---

## 5. Sending messages

`send()` is strictly FIFO within a Session:

```ts
const receipt = await ctx.sessions.send(session.sessionId, {
  text: 'What is the weather?',
  idempotencyKey: 'msg-123',
});

if (receipt.state === 'accepted') {
  console.log('turnId', receipt.turnId, 'queued', receipt.queued, 'pending', receipt.pendingCount);
} else if (receipt.state === 'rejected') {
  console.log('Queue full; retry after', receipt.retryAfterMs, 'ms');
}
```

Message limits:

- Text: up to 100,000 characters.
- Attachments: up to 10 per message.
- Each attachment: up to 20 MB.
- Total attachments per message: up to 20 MB.
- `idempotencyKey`: required, up to 512 characters. Use a stable key so duplicate sends return the original receipt instead of creating a new turn.

Attachments:

```ts
const receipt = await ctx.sessions.send(session.sessionId, {
  text: 'Please summarize this.',
  idempotencyKey: 'summary-001',
  attachments: [
    {
      name: 'report.pdf',
      mimeType: 'application/pdf',
      data: pdfBase64,
      kind: 'pdf',
    },
  ],
});
```

`kind` is optional and can be `image`, `pdf`, `text`, or `file`. Finch infers it from `mimeType` when omitted.

Switching the model for a turn (your own model picker):

```ts
// Third argument rebinds the Session's model for this message onward —
// same validation as create()'s model: an unknown/disabled modelKey throws
// and nothing is queued. Omit `model` to keep the current accepted selection,
// which can belong to a queued message rather than the last executed one.
const selected = (await ctx.models.list()).find((model) => model.supportsThinking);
if (!selected) throw new Error('No usable thinking model');
await ctx.sessions.send(session.sessionId, {
  text: 'Explain this crash log in Chinese.',
  idempotencyKey: 'crash-001',
}, {
  model: { modelKey: selected.modelKey, reasoningEffort: selected.defaultReasoningEffort },
});
```

`modelKey` is a stable `providerId:modelId` selection handle; `modelId` is that configuration ID, not an upstream request name. Never build a key from `providerId:requestModel`. Display-name, request-name, context-window and protocol edits keep the same key. Identical parameter sets can still be separate configurations.

Each directory row exposes flat `requestModel`, `contextLength` (tokens) and effective `protocol` fields for read-only picker metadata. They are not selection inputs or historical execution snapshots, and carry no credentials or connection addresses. `name` remains the display name with an alias applied; no nested reference object is part of this public contract.

Creation determines a stable selection, not fixed parameters for future messages. Each new message (including `initialMessage`) captures current execution parameters when accepted. Omitting `model` keeps the current accepted selection; queued/retried turns and duplicate idempotency keys keep their original snapshots. Execution still checks availability, protocol, connection and account boundaries. A missing/disabled/unresolved selection requires explicit reselection, never a substitute-model fallback. Equal keys across turns do not guarantee equal parameters.

The Session's own selection is authoritative, whichever side set it: an explicit `send(..., { model })` here, or the user changing the model for that Session in Finch's Composer (which takes effect immediately, before they send anything). Both outrank the container default, which only seeded the Session when it was created (see §4). So for a reused per-contact Session, omitting `model` follows the newest Session-level choice — including a change the user just made in Finch.

Pick `modelKey` from `ctx.models.list()` rather than hardcoding one. The directory is a current view, not an availability reservation: Finch validates it again when accepting a message. Each row also carries an optional `icon` IconRef for picker UI.

### Waiting for one turn

When the current operation needs the final result of the turn it just sent, use `waitForTurn()` instead of sleeping or polling `listEvents()`:

```ts
if (receipt.state !== 'rejected') {
  const result = await ctx.sessions.waitForTurn(
    session.sessionId,
    receipt.turnId,
    { timeoutMs: 60_000 },
  );

  if (result.state === 'completed') console.log(result.outputText);
  if (result.state === 'failed') console.error(result.code);
  if (result.state === 'timeout') console.log('Still running');
}
```

- The default timeout is 60 seconds and Finch clamps it to 1–600 seconds.
- A timeout ends only this wait. It does not cancel or interrupt the turn.
- Calling it after a turn already completed or failed returns immediately.
- Use it for request/response orchestration. Use `onDidReceiveEvent()` for long-lived observation across many Sessions and turns.

### Cancelling one turn

Use the exact `turnId` returned by `send()` to cancel a queued or running Turn:

```ts
const accepted = await ctx.sessions.cancelTurn(session.sessionId, receipt.turnId);
if (accepted) {
  const terminal = await ctx.sessions.waitForTurn(session.sessionId, receipt.turnId);
  console.log(terminal.state); // failed after cancellation
}
```

- `true` means a queued Turn was cancelled immediately or Finch accepted the stop request for a running Turn.
- `false` means the Turn does not exist, does not match `sessionId`, or already reached a terminal state.
- A queued Turn emits `turn.failed` with code `cancelled_by_minitool` immediately.
- A running Turn uses Finch's normal stop path. Use `waitForTurn()` when the caller needs to wait for its deterministic terminal event.
- Only the specified Turn is cancelled. Later queued Turns remain in FIFO order.
- The Session must be owned by the calling mini tool and `permissions.sessions` is required.
- Prefer this precise API over a Session-only stop: a delayed timeout handler cannot accidentally stop a newer Turn in the same Session.

---

## 6. Receiving events

Subscribe to all events for your mini tool's Sessions:

```ts
ctx.sessions.onDidReceiveEvent((event) => {
  switch (event.type) {
    case 'assistant.delta':
      // Live streaming chunk. Not persisted; use the final message for recovery.
      console.log('streaming', event.delta);
      break;
    case 'assistant.message':
      // Final assistant message in a turn.
      console.log('message', event.text);
      break;
    case 'turn.completed':
      // The turn finished successfully.
      console.log('completed', event.outputText, event.messageIds);
      break;
    case 'turn.failed':
      // The turn failed.
      console.log('failed', event.code, 'retryable', event.retryable);
      break;
    case 'turn.waiting':
      // The turn is blocked. `event.wait` carries the full question, and
      // `event.requestId` is what you pass to respondToWait().
      console.log('waiting', event.reason, event.requestId, event.wait);
      break;
    case 'turn.wait_resolved':
      // Someone settled that wait — a human, your mini tool, a timeout, or Finch.
      console.log('resolved', event.requestId, 'by', event.resolvedBy);
      break;
  }
});
```

`assistant.delta` is a live-only event. If the connection drops, use the durable `assistant.message` or `turn.completed` event for recovery.

You can also query past events:

```ts
const page = await ctx.sessions.listEvents({ sessionId, after: 0, limit: 100 });
for (const event of page.events) {
  console.log(event.sequence, event.type);
}
```

Events are retained for 7 days and capped at 10,000 per mini tool.

---

## 6.1 Handling waits (permission / question / form)

An interactive Session can stop mid-turn and wait for a human: a permission card,
an `AskUserQuestion` card, or a form opened by a mini tool. If nobody is looking at
the Finch window — a WeChat bot, a scheduled job, a remote operator — that Session
stays stuck. These three APIs let your mini tool see the question and answer it.

```ts
// 1. See what is blocking a session right now.
const waits = await ctx.sessions.listWaits(sessionId);

// 2. Or block until one appears (no polling).
const wait = await ctx.sessions.waitForWait(sessionId, { timeoutMs: 120_000 });
if (!wait) return; // timed out, nothing pending

// 3. Relay the question to your real user, then answer on their behalf.
if (wait.kind === 'permission') {
  const decision: 'allow' | 'deny' = await relayPermissionToUser(wait);
  // Before asking, show `wait.toolInput` (for Bash: the exact command) and
  // `wait.expiresAt` (when Finch would auto-deny it). Approving an irreversible
  // card additionally needs `permissions.destructiveInteractions`; without that
  // grant Finch answers `forbidden` — tell the user, never retry the approval.
  await ctx.sessions.respondToWait(sessionId, wait.requestId, {
    kind: 'permission',
    allow: decision === 'allow',
  });
} else if (wait.kind === 'question') {
  // Keys are each question's `header`.
  await ctx.sessions.respondToWait(sessionId, wait.requestId, {
    kind: 'question',
    answers: { [wait.questions[0].header]: 'Option A' },
  });
} else {
  await ctx.sessions.respondToWait(sessionId, wait.requestId, {
    kind: 'form',
    submitted: true,
    values: { branchName: 'feat/login' },
  });
}
```

For a device or remote surface that monitors every Session, use an event-driven loop with startup reconciliation. `onInteractionWait()` is best-effort and does not replay events, so always call the no-argument `listWaits()` first (and again after reconnect), then subscribe to changes. Remove the device-side prompt when the matching `resolved` event arrives:

```ts
// 1. Startup/reconnect reconciliation across all Sessions.
for (const pending of await ctx.sessions.listWaits()) present(pending);

// 2. Incremental changes. Keep the disposable for deactivation.
ctx.subscriptions.push(ctx.events.onInteractionWait((event) => {
  if (event.phase === 'waiting') present(event);
  else dismiss(event.requestId);
}));
```

A fan-out may produce many waits at once. Finch deliberately does not throttle this stream; the device should merge presentation itself, for example by collapsing waits by `sessionId` into “N items need attention”. Make `present()` idempotent by `requestId`, because reconnect or app restoration may announce an existing wait again.

`respondToWait()` never throws on a race. Check the result state:

| state | Meaning |
| --- | --- |
| `accepted` | Your answer was applied and the turn resumed. |
| `stale` | Someone else settled it first; `resolvedBy` tells you who. |
| `not_found` | Unknown `requestId` — usually an already-garbage-collected card. |
| `forbidden` | Policy blocked that response — e.g. approving a destructive card without `permissions.destructiveInteractions`. |

Hard rules, enforced by Finch and not overridable by any manifest flag:

- **Owner scope remains the default.** With `permissions.sessions`, wait reads are limited to Sessions owned by this mini tool. `sessionInteractions: true` preserves the 1.6.1 behavior: it answers only those owned Sessions.
- **Global scope is explicit and broad.** `sessionWaits: 'all'` reads waits from every Session; `sessionInteractions: 'all'` reads and answers waits from every Session. This scope is not limited by the active Space or directory, and it does not grant conversation history, `send()`, `listEvents()`, or `onDidReceiveEvent()` access to other Sessions.
- **The device is not the authorizer.** It may only relay a decision the user made on that device. Never approve from local allowlists, regular expressions, heuristics, or model output. Safe automation may reject a dangerous item and tell the user to return to Finch Desktop.
- **Approving an irreversible card needs its own grant.** With `permissions.destructiveInteractions`
  a program may approve a destructive wait; without it approval still returns
  `forbidden` and only a human in Finch can approve. Rejecting never needs the
  grant — a program may always reject, so the turn can skip the dangerous
  operation and continue safely. Every programmatic approval of an irreversible
  operation is audited.
- **A delegated answer never becomes a persistent rule.** `remember` is stripped,
  so you cannot silently widen the user's standing permissions.
- **A human always wins.** If the user answers in the window first, your call
  returns `stale` instead of overwriting their decision.

Permissions are split into owned and global tiers:

- Owned read: `permissions.sessions`; call `listWaits(sessionId)` / `waitForWait(sessionId, ...)` only for a Session owned by this mini tool.
- Owned answer: add `permissions.sessionInteractions: true` (the 1.6.1-compatible tier).
- Global read and `onInteractionWait()`: declare `permissions.sessionWaits: 'all'`.
- Global answer: declare `permissions.sessionInteractions: 'all'`; this also includes global read/notification capability, so `sessionWaits: 'all'` need not be repeated.
- Irreversible approvals: add `permissions.destructiveInteractions: true` on top of whichever answer tier you hold (owned or global). It stays separate because reading a wait and rejecting it is recoverable, while approving `rm -rf` is not.
- Deadlines: permission waits and timed form waits carry `expiresAt`. When it passes, Finch settles the wait alone (permission → auto-deny, form → auto-cancel) and you receive a `resolved` event with `resolvedBy: 'timeout'`, so you can count down (or nudge the user) before that happens.

```json
{
  "finch": {
    "permissions": { "sessionWaits": "all" }
  }
}
```

Use the read-only global tier unless the product genuinely relays user answers. If it must answer waits in any Session, replace the permission above with `"sessionInteractions": "all"`. These global wait permissions do not require a `contributes.sessionContainers` declaration; that declaration is still required when the mini tool creates container Sessions.

The intended pattern is **relay, not autopilot**: forward the question to your real
user on whatever channel you own (WeChat, email, a web UI), and submit their answer.
Answering from hardcoded logic turns Finch's permission prompts into a rubber stamp.

Submit the answer to the existing card with `respondToWait()`. Never pass a wait
answer to `sessions.send()`: that creates a new turn and leaves the original card
unsettled, so the task remains stuck.

By default an `activity: 'background'` Session degrades instead of waiting: it
auto-denies permission cards and cancels question/form cards, so unattended work
cannot hang. That changes when **your own mini tool holds `sessionInteractions`
with a live host** — Finch then hands those waits to you instead of denying them,
which is what lets a relay bot answer cards raised inside its own background
Session. Either way the wait deadline still bounds the turn. Dispatching real work
into a normal Session remains the simplest shape.

---

## 6.2 Related B2B Bot waits

A separate, explicitly reviewed grant enables a relay to handle active Bot requests originating in its own Session:

```json
{ "permissions": { "sessions": true, "sessionInteractions": true, "botInteractions": true } }
```

Existing `sessionInteractions: true` remains owner-only. Even an old `'all'` grant does not enable the new methods/events without `botInteractions`. Missing or revoked grants fail closed. Approving destructive permission cards still requires the separate `destructiveInteractions` declaration and grant.

```ts
listBotWaits(originSessionId: string): Promise<SessionBotWait[]>;
respondToBotWait(
  originSessionId: string,
  sessionId: string,
  requestId: string,
  response: SessionWaitResponse,
  permissionMode?: 'ask' | 'acceptCalls',
): Promise<SessionWaitRespondResult>;

type SessionBotWait = SessionWait & {
  originSessionId: string;
  botRequestId: string;
  actor: { botId: string; title: string };
};
```

`SessionBotWait.sessionId` is the **real execution channel**. Keep it distinct from `originSessionId`; never replace it with the origin when responding. `requestId` is the interaction-card id; `botRequestId` identifies the active B2B request. Ownership is not transferred. Main validates the owned origin, active request chain and exact card; stale/terminal/mismatched requests are rejected. Only the card's current pending state can settle.

`ctx.sessions.onDidReceiveEvent` adds two **live-only** variants (not in `listEvents`; reconnect using `listBotWaits`):

- `bot.waiting`: `{ sessionId: originSessionId, turnId, originSessionId, channelSessionId, botRequestId, actor: { botId, title }, requestId, wait: SessionBotWait, createdAt }`.
- `bot.wait_resolved`: the same basic fields plus `resolvedBy`, without `wait`.

They route only to the origin owner with the new grant, never to all session listeners or by impersonating the execution channel's owner.

### Safe compatible relay integration

```ts
// Check presence for older Finch runtimes. supports() signals availability, not authorization.
if (ctx.api.supports('sessions.listBotWaits') && ctx.api.supports('sessions.respondToBotWait')) {
  ctx.subscriptions.push(ctx.sessions.onDidReceiveEvent(async (event) => {
    if (event.type !== 'bot.waiting') return; // keep existing turn.* handlers separately
    const wait = event.wait;
    // Application-specific adapter MUST bind authenticated user, origin, exact card,
    // request short-code and user confirmation; deduplicate replies. Never auto-approve.
    // Do not relay secret/password/token forms; collect secrets only in Finch's trusted UI.
    const decision = await relayConfirmedUserDecision(wait);
    if (!decision) return;
    const result = await ctx.sessions.respondToBotWait(
      wait.originSessionId, wait.sessionId, wait.requestId,
      decision.response, decision.permissionMode,
    );
    if (result.state !== 'accepted') await relayNoLongerActionable(result);
  }));
  // On reconnect, after subscribing, reconcile only the authenticated user's owned origin:
  const pending = await ctx.sessions.listBotWaits(ownedOriginSessionId);
  await relayPendingForUser(pending); // adapter helpers are application-defined
}
```

These adapter helpers are not Finch APIs. The bridge adapter is responsible for authenticating the real user and proving their confirmation; permission to relay is never permission for Bot self-approval. Show the execution actor and full permission details to the user. Questions use header-keyed `answers`; forms use `submitted`/`values`; permissions use `allow`. Do not send secrets through messaging, model context or this API.

The optional mode is an explicit real-user choice and affects only that execution channel, not the origin, other Bot channels, or global settings. JavaScript callers passing `auto`, `bypass`, `null`, or any other value are rejected at runtime. Omit the mode for a one-time allow/deny; neither response writes a permanent tool grant, and a denial must not silently switch modes. Do not use `remember` or forge a mode in the response object.

## 7. Activity and permission mode

- **Interactive** (`activity: 'interactive'`): a normal chat Session. Users see it in the container or Space. The default `permissionMode` is `ask`.
- **Background** (`activity: 'background'`): a quiet worker Session. Completion or waiting does not trigger a system notification; Finch only shows a red dot on the container entry. The default `permissionMode` is `acceptCalls` so unattended work can proceed without interrupting the user.

Use `background` for polled jobs, external-platform integrations, or any work that should not pop notifications. Use `interactive` for user-facing chats.

---

## 8. Caller context

If your tool creates a Session while handling an Agent tool call, you can pass `context: 'caller'` to inherit the caller's cwd, model, policy, and Space context. This is useful when a tool needs to fork a side conversation that should behave like the current one.

```ts
async execute(input, exec) {
  const session = await ctx.sessions.create({
    containerId: 'side-chat',
    context: 'caller',
    initialMessage: { text: 'Start side analysis.', idempotencyKey: 'side-001' },
  });
  return { content: [{ type: 'text', text: `Created ${session.sessionId}` }] };
}
```

`context: 'caller'` is only valid inside an Agent tool call. Outside a tool call it throws an error.

---

## 9. Session lifecycle helpers

```ts
// Look up a single Session
const found = await ctx.sessions.get(sessionId);

// List Sessions in a container
const list = await ctx.sessions.list({ containerId: 'inbox', includeArchived: false });

// List all Sessions owned by this mini tool (including Space-placed ones)
const all = await ctx.sessions.list();
```

`create()`, `get()`, and `list()` return descriptors with an optional `title` (the current sidebar Session name, read from the Pi session index), plus `placement`, `activity`, `state` (pinned / archived), `profileId`, and timestamps. `title` is absent for unnamed Sessions; it is distinct from `topic`, which groups sibling Sessions in the subtask menu. Descriptors also carry resolved display metadata: `spaceId` (the Space this Session belongs to — `placement.spaceId` for Space placement, otherwise the inherited `contextSpaceId`) and `spaceName` (that Space's display name, so you do not have to map it through `ctx.spaces.list()` yourself), plus `botName` — the display name of the assistant carrying the Session (a mini tool container Bot or a user Bot). `botName` is absent for plain conversations with no bound Bot; it is display data only and grants no Bot capability. `spaceId`/`spaceName`/`botName` are optional and best-effort.

### Cross-Session directory (`permissions.sessionDirectory: 'all'`)

`list()` never leaves your own Sessions — that is the ownership model, not a limitation to work around. To render the user's whole Session list (a board, a launcher, a status panel) declare `permissions.sessionDirectory: 'all'` and use the read-only directory:

```ts
// All user-facing Sessions, newest first; archived excluded by default.
const entries = await ctx.sessions.listDirectory({ limit: 50, offset: 0 });
for (const entry of entries) {
  // entry = { sessionId, title?, spaceId?, spaceName?, botId?, botName?, state, updatedAt }
  render(entry.title ?? entry.sessionId.slice(0, 8), entry.spaceName, entry.botName);
}

// One record by id — e.g. when an Agent event hands you a sessionId.
const meta = await ctx.sessions.getMeta(event.sessionId);
```

Both methods degrade instead of throwing when the grant is missing: `listDirectory()` returns only your own Sessions, and `getMeta()` returns `undefined` for a Session you may not see. So the same code runs on a host without the permission, just with a smaller result. Details that matter:

- The directory mirrors what the user sees in the sidebar: A2A transport Sessions (Bot-to-Bot delegations, automation executions) are not included, and neither is anything the app hides from the user.
- It is display metadata only. There is no conversation content, no `cwd`, and no `send()` / `cancelTurn()` / `respondToWait()` on a Session you do not own.
- `title` is absent for an unnamed Session — do not substitute a placeholder that looks like a real title.
- `botId`/`botName` are absent when no Bot carries the Session (plain conversations, Sessions placed into a Space by a mini tool). Do not assume every Session has an assistant.
- `state.archived` Sessions are excluded unless you pass `includeArchived: true`; `getMeta()` returns them anyway, because you looked one up by id.
- Prefer `getMeta()` over re-reading the whole directory when you only need to label one event.

Without the grant, Agent events (`ctx.events.onAgentEvent`) carry `sessionId` but no `sessionTitle` / `spaceId`. With it, the same events gain both, so a board can label a quiet Session it has never seen before — resolve them through `getMeta()` when you need Space or assistant names too. Events for non-user-facing (A2A transport) Sessions never carry those fields.

---

## 10. Queue and concurrency limits

| Limit | Value |
|---|---|
| Outstanding turns per Session | 20 |
| Outstanding turns per mini tool | 200 |
| Queue-full retry interval | 1,000 ms |
| Events retained per mini tool | 10,000 |
| Event retention | 7 days |
| Terminal turn receipts retained | 10,000 |
| Terminal receipt retention | 7 days |

When the queue is full, `send()` returns a `rejected` receipt with `retryAfterMs`. Wait before retrying; do not flood the API.

---

## 11. Best practices

- Always provide a stable `idempotencyKey` when sending. A good key includes a unique message or turn identifier from your external source, not just a random UUID.
- Handle all durable event types (`assistant.message`, `turn.completed`, `turn.failed`, `turn.waiting`, `turn.wait_resolved`). Do not rely only on `assistant.delta` streaming.
- If you dispatch work into interactive Sessions, handle `turn.waiting`. An unhandled wait means a Session that silently stops making progress. Relay the question to your real user and submit their answer with `respondToWait()` — do not auto-approve from hardcoded logic.
- For external bots, map each external contact/thread to one Finch Session and reuse it. Creating a new Session per message wastes context and state.
- Use `background` activity and `acceptCalls` permission mode for unattended work so the user is not interrupted.
- Keep `initialMessage` short. Large first messages count against the same text and attachment limits as `send()`.
- Do not poll `listEvents()` in a tight loop. Use `onDidReceiveEvent()` for live updates, `waitForTurn()` when one operation needs one exact terminal result, and `listEvents()` only for history/recovery.
- If a caller timeout should also stop work, call `cancelTurn(sessionId, turnId)` explicitly; `waitForTurn()` timeout alone never cancels execution.
- Use `agentProfiles` for fixed personas instead of trying to pass arbitrary system prompts at runtime, and bind them on the container via `sessionContainers[].agentProfile` rather than per `create()` call. Declaring a profile without pointing a container at it means no Session ever uses it. Profile prompts are supplements, not overrides.
- If you need a Space-placed Session, resolve `spaceId` with `ctx.spaces.list()` (or obtain it from a tool call's `spaceId`); do not guess Space ids.
- Prefer plain chat placement (omit both `containerId` and `space`) for one-off conversations that do not need to live inside your own container or a specific Space.

---

## 12. Common mistakes

- Creating a Session without `permissions.sessions` or `contributes.sessionContainers`.
- Passing `containerId` that was not declared in the manifest.
- Omitting `idempotencyKey` and sending duplicate messages every time an external webhook fires.
- Using `context: 'caller'` outside an Agent tool call.
- Assuming `assistant.delta` events are persisted. They are not.
- Blocking on `send()` without handling the `rejected` queue-full case.
- Implementing `sleep` + repeated `listEvents()` calls instead of `waitForTurn()` or `waitForWait()`.
- Treating a `waitForTurn()` timeout as cancellation, or stopping by Session id without retaining the exact `turnId` returned by `send()`.
- Auto-approving every permission card from code. That defeats the point of the prompt; relay it to a human instead.
- Retrying the same answer after `stale` or `forbidden`. `stale` means the card is already settled; `forbidden` means that exact response is blocked. A `forbidden` on a destructive approval means this mini tool lacks `permissions.destructiveInteractions` — have the user grant it (re-enable the mini tool) or approve in the desktop app; do not retry in a loop.
- Trying to read or write the user's normal Composer Sessions with `ctx.sessions.get/list`. Those stay owner-scoped; the read-only cross-Session view is `listDirectory()` / `getMeta()` with `permissions.sessionDirectory: 'all'`.
- Treating a missing `sessionDirectory` grant as an error. The directory degrades to your own Sessions; check the result size instead of catching an exception.
