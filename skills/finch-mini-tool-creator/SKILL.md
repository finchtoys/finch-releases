---
name: finch-mini-tool-creator
description: >
  Guide for developing, debugging, installing, and publishing Finch mini tools
  (also shown in the app UI and to Chinese-speaking users as "Finch 小程序" /
  mini program — the same extension mechanism under a different display name).
  Invoke this skill whenever the user wants to create a new Finch mini tool or
  mini program (小程序), extend Finch with custom Agent tools or Composer
  toolbar buttons, understand the finch.d.ts API, debug an existing mini tool,
  install/deploy/update/remove a mini tool with the official
  `npx @finchtoys/minitools` CLI, publish a mini tool to npm/the community
  catalog, package a mini tool as a .fapp for offline distribution or install
  a .fapp package, list a mini tool on the
  official community, or submit a mini tool to finch-releases. Trigger on
  phrases like "write a finch mini tool", "create a finch mini tool", "创建
  Finch 小程序", "创建小工具", "add a tool to finch", "debug my mini tool",
  "mini tool not loading", "how do I make a composer button", "install this
  finch mini tool", "deploy/publish a finch mini tool", "package my mini
  tool", "publish to npm", "how to list on community", "submit to finch
  community", etc.
---

# Finch Mini Tool Creator

This skill is the entry point for creating Finch mini tools.

- **Product name:** mini tool. In the app UI and to Chinese-speaking users this same concept is now labeled "Finch 小程序" (mini program) — "小程序"/"mini program" and "mini tool"/"扩展" refer to the same extension mechanism, just different display names. Only the UI copy changed; the manifest fields, code, CLI commands, and directory names below are unchanged.
- **Install directory:** `extensions` (unchanged)
- **Tech/API surface:** use the published `@finchtoys/minitool-api` package for Finch APIs

Use this skill as an index first:

1. **Before writing any code**, complete the pre-flight checklist in **§0**.
2. Learn the basic rules in **§1 Quick Start**.
3. Read the tool design principles in **§2 Tool Design Principles** — this is mandatory, not optional.
4. Check the supported folder layout in **§3 Project Structure**.
5. Read the manifest and runtime rules in **§4 Core Rules**.
6. Use **References** for exact API signatures and field details.

---

## 0. Pre-flight — Read Before Coding

**Do not write any code until you have read every reference file that applies to your mini tool.**

Identify what your mini tool needs, then read the matching files:

| Feature | Must read |
|---|---|
| Agent tools | `reference/tools.md` |
| `systemPrompt` / prompt wording | `reference/manifest.md` §3.2 — index stays resident, full text belongs in a bundled Skill |
| Composer toolbar buttons | `reference/composer-actions.md` **and** `reference/icons.md` |
| Custom icons | `reference/icons.md` — §2 built-in list first, then §3 SVG rules |
| Storage / secrets | `reference/finch.d.ts` → `Storage` / `Secrets` interfaces and `reference/ui.md`; `ctx.storage` is plaintext and credentials must use `ctx.secrets` |
| OAuth account linking | `reference/oauth.md` and `reference/finch.d.ts` → `OAuth` interfaces; standard providers use packaged PNG `OAuthProviderConfig.icon`, while advanced protocol authorization uses trusted `providerIcon` |
| Dialogs / images / Canvas | `reference/ui.md` §6 and `reference/finch.d.ts` → Canvas 2D/DPR, game lifecycle and input, package assets/audio, `CanvasWindow` bounds/focus/fullscreen/constraint controls, frame budget, dirty redraw, and Main motion |
| Right-panel Webview / host Session navigation / open chat with a prefilled draft / file or image annotations | `reference/ui.md` §7 and `reference/finch.d.ts` → `AppPanel`, `WebviewBridgeApi.navigation.openSession`, `WebviewBridgeApi.navigation.openChat`, origin rules, Composer context drafts; static launcher entry via `contributes.appPanel` (see §4) |
| App View opening built-in preview/Diff/browser or another mini tool's App View | §4 "Host preview & navigation stack" bullet and `reference/finch.d.ts` → `WebviewBridgeApi.appView`, `AppViewDiffRequest`, `AppViewContribution.embeddable` |
| Status snapshots | `reference/finch.d.ts` → `Status` interface |
| Agent runtime event observation | `reference/finch.d.ts` → `Events`, `AgentEvent`, and `MiniToolPermissions.agentEvents`; full events expose sensitive content across all Sessions. Usage optionally includes `generationTokensPerSecond` (running average of cumulative output tokens divided by active generation time; updates during thinking/text/tool-argument streaming, uses provider counts on completion, excludes tool waits, and retains the latest value while idle), `generationFirstTokenMs` (first measured delay in the turn from sending a work-model request to receiving a non-empty text/thinking delta, in milliseconds; absent when not measured) and `contextBreakdown` (estimated system/project-rules/minitools/skills/user/assistant/tools tokens for the actual request, plus optional `assistantInstructions` for Bot built-in guidance + user instructions on Bot long-lived sessions only; omission means no update, while `null` explicitly invalidates the prior composition after compaction). Consumers must tolerate absent fields, retain previously known statistics on omission, and clear the composition on `null`. |
| Global wait observation / delegated answers | `reference/session.md` §6.1, `reference/manifest.md` §5, and `reference/finch.d.ts` → `InteractionWaitEvent`; `'all'` crosses Spaces/directories and requires explicit `sessionWaits` or `sessionInteractions` permission |
| 排队消息立即追问（`ctx.sessions.promoteTurn`） | `reference/session.md` 与 `reference/finch.d.ts` → `SessionTurnPromoteResult` |
| Related B2B Bot waits / remote delegated confirmation | `reference/session.md` §6.2, `reference/manifest.md` §5 and `reference/finch.d.ts` → `SessionBotWait`; declare and obtain the new `botInteractions: true` grant plus `sessions` and `sessionInteractions`. Old grants stay owner-only; require real user confirmation, never self-approve or relay secret forms; mode ceiling is `acceptCalls`. |
| Bot / remote / Agent Session messaging / container settings menu | `reference/session.md` and `reference/finch.d.ts` → `SessionContainerSettingsMenuProvider`; `ctx.sessions.create({ containerId: 'inbox' })` creates a long-lived container session, never a caller child. An explicit `parentSessionId` is still validated but ignored with a diagnostic log. Only non-container chat/Space sessions can be children. |
| Cross-Session board / Session list UI (title, Space, assistant name) | `reference/session.md` §9 and `reference/manifest.md` §5 → declare `permissions.sessionDirectory: 'all'`, then use `ctx.sessions.listDirectory()` / `getMeta()`; Agent events also gain `sessionTitle` / `spaceId`. Without the grant both stay owner-scoped and never throw. |
| MCP integration | `reference/mcp.md` — registration, protocol-version negotiation, and standard request headers (`Mcp-Method` / `Mcp-Name` / `MCP-Protocol-Version` are generated by the transport, never fixed config) |
| Packaging / offline `.fapp` distribution / installation / publishing | `reference/publish.md` (especially §3.1 for `.fapp`); for a request to list an already-published mini tool in the official community, use `AppCall action=feedback` with `feedbackCategory: "minitool"` — do not directly edit the community index. |

**ComposerAction icons are the most common failure point.** Before setting any `icon` field anywhere (manifest or code), open `reference/icons.md` and confirm the id is in the built-in list (§2). If it is not listed there, it will render as plain text — always register a runtime SVG pack instead of guessing. Do not skip this check.

---

## 1. Quick Start

A mini tool is an npm-style TypeScript package discovered from the file system. It can contribute Agent tools, Composer toolbar buttons, bundled Skills, and other Finch runtime capabilities through a single `MiniToolContext` (`ctx`) object. There is no `ExtensionContext` compatibility alias — `MiniToolContext` is the only name.

Minimum shape:

```
my-mini-tool/
├── package.json
├── tsconfig.json
└── src/
    └── index.ts
```

Core rules:

- Export `activate(ctx)` as a named export.
- Use `import type * as finch from '@finchtoys/minitool-api'` for types only.
- Push every `Disposable` into `ctx.subscriptions`.
- Keep runtime logic in `src/` and compile to `dist/`.
- Use `npx @finchtoys/minitools` for directory/npm install/update/remove. Optionally support offline distribution as a self-contained `.fapp` (standard ZIP), which users can double-click or drag into Finch; generate it only when explicitly requested or chosen, and read `reference/publish.md` §3.1 first. Do not invent a CLI `pack` command or assume CLI `add` accepts `.fapp`.
- For ComposerAction menus, every actionable item must include `iconName`: reuse a built-in Finch icon first; otherwise register a Lucide (or compatible library) SVG and use its `ext:` reference. See `reference/icons.md`.
- Register Agent tools as lowercase English `snake_case` names in the form `<mini_tool_name>_<function_name>`; never use short generic names such as `init`, `build`, or `status`. See `reference/tools.md`.
- Store credentials only with `ctx.secrets.set()` after declaring exact keys (or a trailing prefix such as `mcp.*`) in `permissions.secrets`; `ctx.storage` is plaintext. Read with `get()` and clear with `delete()`—never write secrets into config JSON.

If you only need the exact API signatures, skip ahead to **References**.

---

## 2. Tool Design Principles

This section is **mandatory reading** before registering any Agent tools. Ignoring these rules produces mini tools that are hard to use, waste model context, and break the tool-selection experience.

### 2.1 Register as few tools as possible

Every registered tool is injected into the model's context on every turn. Too many tools waste tokens and make the model less reliable at choosing the right one.

Rules:
- Register the minimum number of tools that covers the feature.
- If a set of operations shares the same subject and input context, put them in **one tool with an `action` parameter** rather than separate tools.
- If you genuinely need many tools (roughly 10+), expose them as a **local MCP server** so Finch loads them on demand. See `reference/mcp.md`.

### 2.2 Use an `action` parameter to unify related operations

When one logical capability has multiple operations (create / update / delete / list / publish …), model them as a single tool with a required `action` enum:

```ts
ctx.tools.register({
  name: 'pjblog_post',
  title: 'PJBlog Post',
  description: `Manage blog posts.
action:
  list    — list all posts (drafts and published)
  create  — create a new draft post
  update  — update the title, tags, or body of an existing post
  delete  — permanently delete a post
  publish — publish a draft post`,
  inputSchema: {
    type: 'object',
    properties: {
      action: {
        type: 'string',
        enum: ['list', 'create', 'update', 'delete', 'publish'],
      },
      slug:  { type: 'string', description: 'Post slug (required for update / delete / publish)' },
      title: { type: 'string', description: 'Post title (required for create)' },
      body:  { type: 'string', description: 'Post body in Markdown (optional for create / update)' },
    },
    required: ['action'],
  },
  risk: 'medium',
  async execute(input, exec) {
    switch (input.action) {
      case 'list': /* ... */
      case 'create': /* ... */
      // ...
    }
  },
});
```

**Always enumerate every available action in the `description` field.** This is the only way the model knows what it can do with the tool. One line per action, with a short explanation.

### 2.3 When to use a local MCP server instead

Choose a local MCP server when:
- The tool set is large and most tools are rarely used together.
- The feature wraps an external service that already has an MCP SDK.
- You want Finch to load tools on demand rather than upfront.

See `reference/mcp.md` for the full setup pattern.

### 2.4 Summary checklist before registering tools

- [ ] Is the total number of tools as small as possible?
- [ ] Are multi-operation features unified under one tool with `action`?
- [ ] Does every `action` value appear in the tool `description`?
- [ ] Does each tool name follow `<mini_tool_name>_<function_name>` (snake_case)?
- [ ] Did you read `reference/tools.md`?

### 2.5 Prompt budget: index in `systemPrompt`, full text in a bundled Skill

Only the index is paid on every request. Keep the split:

| What you are writing | Where it goes | Cost |
|---|---|---|
| When should the model reach for this mini tool | `finch.systemPrompt` — one sentence | every request while enabled |
| How to use it: workflow, parameter rules, sequence, output format, examples | `contributes.skills: true` + `skills/<skill-id>/SKILL.md` | zero until the model calls `Skills` `action=invoke` |
| What this mini tool is, for humans | `README.md` | zero — never enters context |

- Tool schemas sit in the same on-demand layer: tools default to `exposure: 'dynamic'`, so a long `description` is not a shortcut for teaching the model — it is invisible until ToolSearch activates it, and it stays in context afterwards.
- Finch already appends every on-demand tool's call signature (`name(action: a|b; message?)`) to the mini app index, extracted from the real `inputSchema`. Keep the `action` enum in the schema and do not restate the action list in `systemPrompt` — that is paid on every request.
- Finch does not truncate an over-long `systemPrompt` today; it is simply charged to every user on every turn. Treat one sentence as a hard budget, not a style preference.
- See `reference/manifest.md` §3.2 for the full rules and the current worst-case measurements.

---

## 3. Project Structure

Finch discovers mini tools from two supported tiers, checked in this order:

| Tier | Path | Use when |
|---|---|---|
| Personal | `<finchHome>/.finch/extensions/<id>/` | Default choice |
| Global | `~/.finch/extensions/<id>/` | Shared machine-wide install |

Notes:

- The installed directory is named after the runtime id. Do not hard-code or depend on that directory name in your package.
- **For every community mini tool, choose a stable, globally unique `package.json#name`; this is its identity.** Finch derives the runtime extension id at install time, rather than using `finch.id`: `finch-my-tool` → `finch-my-tool`, `@yourscope/finch-my-tool` → `yourscope@finch-my-tool`. Use a scoped npm package (`@your-scope/finch-…`) whenever possible, keep its name stable after publishing, and omit `finch.id` entirely. `finch.id` is only meaningful for Finch's directly copied bundled extensions. See `reference/publish.md` §2 for the compatibility and migration details.
- Project-level installs are not supported.
- Always install with the official CLI so the real path is used.

---

## 4. Core Rules

### Manifest

A minimal mini tool needs:

- `manifestVersion`
- optional `minVersion` when the mini tool depends on APIs introduced by a specific Finch release
- `name`
- `main`
- `activationEvents`
- `contributes`
- `permissions` when needed

`minVersion` declares the lowest Finch app version allowed to load the mini tool. Use one complete SemVer string such as `"1.6.0"`; do not use ranges such as `">=1.6.0"`. Omit it only when the mini tool genuinely works on every Finch release that understands its `manifestVersion`. Finch keeps incompatible mini tools visible in the Toolbox, but blocks activation and shows the required version. `manifestVersion` describes manifest schema compatibility; it does not replace `minVersion`.

For Composer toolbar buttons, declare `id`, `icon`, and short `tooltip` text in `contributes.composerActions`. Longer hover descriptions belong to `hoverText` on items returned by `getMenu()`, not to the manifest button declaration. Session containers may also declare `icon` with the same built-in or `ext:` SVG IconRef strategy; omitted icons fall back to `bot`. A settings menu's `icon` is a separate IconRef with its own fallback of `sliders-horizontal`.

A mini tool may expose **one unified settings menu**. Declare `contributes.settingsMenu` at the top level of `contributes`, then register it at runtime with `ctx.settingsMenu.register({ getMenu, execute })`. One declaration lights up **two surfaces**: the header actions of every session container this mini tool owns (beside the model picker in `inbox` mode, in the header action area in `assistant` mode), and the Toolcase — on the mini tool card left of the enable toggle, plus its detail page action row. `ctx.settingsMenu` receives `surface: 'container' | 'toolcase'` (with `containerId` only on the container surface) so `getMenu()` can vary rows per surface. Use `getMenu()` for rows and `execute()` for the selected row; `execute()` may call `ctx.ui.showModalDialog()` for account login or connection settings.

If the manifest also declares a top-level `settings` schema, Finch appends a built-in **Settings** row to the end of that menu, which opens the native settings form. A mini tool with only a `settings` schema and no `contributes.settingsMenu` still gets the button — clicking it opens the form directly instead of a one-row menu, and it keeps working while the mini tool is disabled.

Legacy: `contributes.sessionContainers[].settingsMenu` + `ctx.sessionContainers.registerSettingsMenu(containerId, provider)` still works, but it is **limited to that container's own header** — it never reaches the Toolcase. Do not use it in new mini tools; migrate to `ctx.settingsMenu.register()`. (Finch does promote a mini tool's *single* legacy container menu into the Toolcase so already-shipped mini tools are not left without an entry.)

### Panel App declaration (`contributes.appPanel`)

Declare the mini tool's unique Panel App with `contributes.appPanel`. One mini tool may declare **at most one** (no plural `appPanels`). This declaration is the single source of truth for the page, title, icon, toolbar, and default instance mode. The right Panel launcher, `ctx.ui.createPanel()`, Composer actions, and Delivery rows all open this same app:

```json
"contributes": {
  "appPanel": {
    "icon": "gauge",
    "viewType": "demo.dashboard",
    "instanceMode": "single",
    "showInLauncher": true,
    "source": { "type": "local", "path": "dist/dashboard.html" }
  }
}
```

- `source.type: "local"` — packaged page inside the mini tool. Finch serves it from the **platform static server** (`http://127.0.0.1:<port>/__finch_ext__/<extensionId>/...`), so the page gets a real http origin: ESM `<script type="module">` and `fetch()` both work. JS Bridge is injected by default. **Never use file:// URLs** — they are opaque origins where ESM/fetch are blocked.
- **Loading local filesystem files inside Panel App / App View webviews:** use Finch's `finch-file://` protocol instead of starting a second localhost server merely to relay files. It is registered for Mini Program panel and full-view webview partitions (not Finch's general-purpose Browser webview), supports `<img src>`, CSS URLs, and CORS-enabled `fetch()`, and applies the same extension/path policy as Finch's Timeline renderer:
  ```ts
  function toFinchFileUrl(absolutePath: string): string {
    return `finch-file://local?path=${encodeURIComponent(absolutePath)}`;
  }

  image.src = toFinchFileUrl('/Users/me/project/output.png');

  const response = await fetch(toFinchFileUrl('/Users/me/project/report.md'));
  if (!response.ok) throw new Error(`Local file read failed: ${response.status}`);
  const markdown = await response.text();
  ```
  Pass an **absolute path** and always wrap it with `encodeURIComponent()`; never concatenate a raw path after `finch-file://`. The sandboxed page has no Node `path.join()`, so backend code should preferably send the final cross-platform absolute path through the panel opening `payload` or a Bridge message; `finch:env.cwd` may be used when the page already has a platform-safe relative path. Images plus supported Markdown/code/text extensions are served; sensitive paths/file names return `403`, missing files `404`, and unsupported formats `415`. `file://` remains unsupported.
- `source.type: "url"` — developer-hosted service or public page; Bridge is **not** injected. Inline `html` is not supported.
- `instanceMode: "single"` reuses the app in the current Panel scope; omit for `multiple`. Runtime code may override this policy and pass JSON opening context with `ctx.ui.createPanel({ instanceMode, payload })`.
- `showInLauncher` defaults to `true` and controls both the right Panel `+` menu and Welcome page. Set it to `false` for apps opened only by runtime code or Delivery; the declaration remains available to `createPanel()` and Delivery clicks.
- `title` is **optional** — omit it (recommended) and Finch shows the mini tool's own `name`/`displayName` here, same as everywhere else the mini tool is listed. Only set it when this Panel App genuinely needs a different label than the mini tool itself, and if you do, supply the same language overrides via `i18n/<locale>.json` → `appPanel.title`. See "Entry naming consistency" in `docs/minitool-app-view.md` — this applies to `appView.title` too, and the two should not silently diverge.
- **Theme adaptation without FinchUI:** ahead of a full component kit, every eligible `appPanel` and `appView` page (packaged `local` always; `url` only when it already qualifies for the Bridge) automatically gets Finch's resolved theme as `--finch-*` CSS variables (`--finch-bg-root`, `--finch-text-primary`, `--finch-accent`, `--finch-border`, `--finch-radius-md`, `--finch-shadow-sm`, `--finch-font-body`, `--finch-message-font-size`, `--finch-message-line-height`, `--finch-code-font-size`, `--finch-code-line-height`, …, plus `--finch-theme-mode`: `'light'`/`'dark'`) — pure CSS, no Bridge message needed, re-injected automatically whenever the user's theme/skin or font-size setting changes. See `AppPanelThemeVar` in `reference/finch.d.ts` for the full list; just reference them directly, e.g. `body { font-size: var(--finch-message-font-size); line-height: var(--finch-message-line-height); background: var(--finch-bg-main); color: var(--finch-text-primary); }`.
  - **Use light/dark-aware standalone fallbacks:** Finch keeps an embedded page hidden until its first `dom-ready` theme injection settles, so a hardcoded light fallback can no longer flash through inside Finch. Still wrap fallback colors in `@media (prefers-color-scheme: dark)` so the packaged page also looks correct when opened directly in a browser, and as defense in depth for older Finch versions. See `examples/extensions/webview-panel-lab/src/panel.html` for the pattern: define intermediate custom properties like `--df-bg-root: var(--finch-bg-root, <light>)` at `:root`, then override the same names with dark literals inside the media query.
- `toolbar` (optional): a static `AppPanelToolbarItem[]` for the panel's **own toolbar row**, rendered directly under the tab bar for as long as this panel is active — not tucked behind a dropdown, mirroring the built-in Browser panel's own address/action bar. Mix a static `type: 'title'` item (required `id` + `icon` + `label`, display-only), plain buttons, a `type: 'menu'` button that opens its own dropdown (`items: AppPanelMenuItem[]`), a `type: 'separator'` divider, and a `type: 'spacer'` flexible blank that pushes everything after it to the trailing edge:
  ```json
  "toolbar": [
    { "type": "title", "id": "section-title", "icon": "book-open", "label": "Library" },
    { "id": "reload", "icon": "rotate-cw", "tooltip": "Reload" },
    { "type": "separator" },
    { "id": "share", "label": "Share", "icon": "share-2" },
    { "id": "wrap", "label": "Wrap", "icon": "wrap-text", "checked": true },
    { "type": "spacer" },
    { "type": "menu", "id": "more", "icon": "ellipsis", "items": [
      { "id": "clear-log", "label": "Clear log" },
      { "id": "sep", "label": "", "separator": true },
      { "id": "about", "label": "About", "icon": "sparkles" }
    ] }
  ]
  ```
  Every click (a top-level button or dropdown row) is sent directly to the page as `{ type: 'finch:menu', itemId }`; listen with `window.finch.onMessage`. The page may update its tab with `window.finch.panel.setTitle()` and `setIcon()`. From the backend `AppPanel` handle, use `setToolbar(items)` to atomically replace the whole row, or `updateToolbarItem(id, { label, icon, disabled, checked })` to update one top-level item; title items need an `id` for the latter. Top-level `button`/`menu` items also take `disabled` (greys it out, blocks clicks) and `checked` (renders a pressed/accent-highlighted "on" state with `aria-pressed`, for toggle-style buttons like "wrap text" or "show line numbers"). Neither is self-managing — track the underlying state yourself (in-memory, `ctx.storage`, whatever fits) and call `updateToolbarItem(id, { checked: nextValue })` / `updateToolbarItem(id, { disabled: nextValue })` after handling the `finch:menu` click that toggles it.
- The app opens in the current Panel scope: a Session, Home, session container, or another Panel-capable view. `ctx.ui.createPanel()` therefore does not require an active Session. `window.finch.composer.addContexts()` works on `'session'` scope (writes into that Session's draft) and `'home'` scope (writes into the current Space's Home Composer draft) — ordinary attachments must be accepted by a mounted Composer, not merely written to its store projection. `addContexts(contexts, { text, mode: 'append' })` inserts ordinary images/files and editable text in one acknowledged operation (no partial text-only success). Container/App View, missing target, restore-in-progress and attachment failures reject. Home targets the exact Space draft, not an arbitrary foreground editor. `window.finch.composer.fillText(text, { mode })` writes text straight into that scope's input box where the user can still edit it — default `replace`, pass `mode: 'append'` to keep what they typed, `@[path]`/`/skill` become rich tokens — and rejects when that Composer is unavailable. Both are user-gesture gated; for text plus attachments use a single `addContexts` with options, not sequential awaited `fillText`/`addContexts`. These combined options and `fillText` are introduced together, so detect `typeof window.finch.composer.fillText === 'function'` before using them on older Finch builds. Check `finch:env`'s `view` field before calling either if the behavior needs to differ. Native `ui.toast()`/`ui.confirm()` and tab title/icon updates work in every scope. Finch automatically sends `{ type: 'finch:env', cwd, sessionId, view, spaceId, spaceName, locale, payload }`; `sessionId` is empty outside a real Agent Session, `view` is `'session' | 'home' | 'container' | ''`, `spaceId`/`spaceName` are empty strings when the scope has no active Space (same value backend code already gets via `ctx`'s workspace context — now exposed to the page itself, no round trip needed), and `locale` is the same value as `ctx.app.getInfo().locale`, sent for every Panel scope (not just `appView`). The payload is retained with the Session's Panel tab and delivered again when Finch recreates the page. **`finch:env` is a repeatable signal, not a one-time bootstrap value** — Finch re-sends it whenever this tab's owning scope changes without the page reloading (e.g. the user starts a brand-new Session straight from Home while this Panel App is already open there: the tab and its live `<webview>` move over intact, only the env fields update). Keep the `finch.onMessage` listener subscribed for the page's whole lifetime and treat every `finch:env` message as "refresh my env-derived state", not just the first one — do not read it once into a local variable and stop listening.
- **Unified references (no extra API)**: prefer `window.finch.composer.fillText('[quote src="/absolute/path/image.png"]Change only the background[/quote]', { mode: 'append' })` or `actions.composer.fill(...)`. `src` accepts a local absolute path or HTTP(S) URL; the body is user commentary, not a second file token. Use `[quote]quoted text[/quote]` without a source. Escape `&` and `"` in attribute values as `&amp;` and `&quot;`; keep Windows backslashes and percent signs exact. Images render as thumbnails, text/file annotations stay in the user bubble; a source alone does not imply edit intent. Public remote raster images are fetched on send with size/time/network limits; private/authenticated URLs may fail. Existing `addContexts` and 1.6.1 APIs remain supported; new callers do not need an image context plus a text call just to reference a source.
- `ctx.ui.onDidOpenPanel(listener)` receives each live Panel App instance opened by the launcher, ComposerAction, Delivery, or `createPanel()`. Use it to attach `panel.onDidReceiveMessage()` once per `panel.id`; subscribing also replays currently live instances, and frontend disposal unregisters the Host handle. Handles returned by `createPanel()` remain directly usable and expose the current opening context as `panel.payload`. The handle also carries `panel.sessionId` / `panel.view` / `panel.spaceId` / `panel.spaceName` — the same classification the page gets via `finch:env`, but available to backend code immediately on open, so `onDidOpenPanel` can record/log which Session opened the panel without waiting on a page round trip (see `examples/extensions/webview-panel-lab` for a demo that persists these into `ctx.storage` and offers a ComposerAction menu to jump back to a recorded Session via `ctx.navigation.openSession`). `panel.sessionId`/`panel.view` are **live**, not frozen at open time — if the tab's owning scope changes later (the Home → new-Session case above), they read the current scope on every access, so it's safe to read them fresh inside each `onDidReceiveMessage` handler (e.g. before calling `ctx.ui.openFilePreview()`/`ctx.browser.open()`/`ctx.ui.openDiff()`, which route by the panel's *current* scope) instead of capturing them into a closure once at `onDidOpenPanel` time.
- `panel.visible` / `panel.onDidChangeVisibility` describe the real user-facing state: the app is the selected tab in an expanded, non-auto-hidden Panel. Use `false` to pause expensive backend work. **Do not treat `true` as guest readiness** — a recreated page may not have installed its Bridge listener yet. For state restoration, install `window.finch.onMessage` first, send a page-originated `ready`/`init`, and have the backend reply with the current snapshot. A `postMessage()` failure during Session/Space navigation is transient unless `onDidDispose` has fired; never permanently disable the handle because of one failed send.
- `ctx.ui.delivery.set()` contributes the Session's one Delivery row. Its optional typed `target` may reference an owner-scoped Artifact, Scope, or Document revision; optional JSON `payload` remains UI opening context. Delivery never publishes an Artifact implicitly, and removing the row never deletes its target.

**Icon rule (mandatory):** Before setting the `icon` field, read `reference/icons.md` §2 and confirm the id appears in the built-in table. If it does not, register a runtime SVG pack (§3) and use `ext:<iconId>` for an icon in your own mini tool; Finch expands it to the correct fully-qualified pack id. Only cross-mini-tool references need `ext:<packId>/<iconId>`. An unrecognised bare id silently renders as plain text — there is no warning.

**Manifest i18n rule (mandatory):** AI-generated and hand-authored manifests must use plain English strings as defaults for every user-visible field. Never embed `LocalizedString` language maps in a manifest. Put all localized copy in `i18n/<locale>.json`, using stable IDs, keys, option values, or documented array indexes to override the default. Every new user-visible manifest field must ship with a corresponding i18n override design; inline localization is not an acceptable fallback.

**i18n JSON shape trap (mandatory read before writing any `i18n/<locale>.json`):** nested manifest fields (`contributes.appView.description`, `contributes.appPanel.title`, `composerActions[].tooltip`, `sessionContainers[].*`, …) must be overridden with the **same nested object**, e.g. `{"appView": {"description": "…"}}` — never a flattened literal key like `{"appView.description": "…"}`. The flat form is valid JSON but parses as an unrelated top-level key; Finch silently falls back to the English default with no warning, while unrelated flat fields like top-level `name` keep working, making it look like an app bug. See `reference/manifest.md` §10.1 for the full right/wrong example before authoring or debugging any locale file.

### App View declaration (`contributes.appView`)

Use `contributes.appView` when a mini tool needs a persistent, application-level workspace rather than a right-side Panel tab. Finch adds the entry immediately above Toolcase in the left sidebar and opens it as a full route with the native navigation header.

```json
"contributes": {
  "appView": {
    "icon": "square-terminal",
    "source": { "type": "local", "path": "dist/dashboard.html" }
  }
}
```

- One mini tool may declare at most one `appView`. It is application-level and single-instance by extension id; it has no `viewType`, `instanceMode`, `showInLauncher`, or manifest toolbar.
- Packaged `local` pages use the same static server, isolated Webview partition, and `--finch-*` theme CSS variables as Panel Apps. They can load local filesystem images/Markdown/code/text with `finch-file://local?path=${encodeURIComponent(absolutePath)}` exactly as documented in the Panel App section above. Public `url` pages are allowed but never receive the Bridge.
- An App View is not an active Panel scope. Do not call `ctx.ui.createPanel()` to open it — but `ctx.ui.onDidOpenPanel()` *does* fire for it, adopted the moment the user opens the App View, with `panel.view === 'appView'` and `panel.sessionId`/`spaceId`/`spaceName` always `undefined`. It is application-level and single-instance by extension id, so re-opening it re-adopts the same `panel.id`.
- The page can use user-gesture-gated `window.finch.ui.toast()`, `window.finch.ui.confirm()`, `window.finch.capture.capturePage()`, `window.finch.navigation.openSession(sessionId)`, and `window.finch.navigation.openChat({ text })` (pure renderer-side, no backend involved). `openSession()` performs host-owned navigation in the current Finch window; `openChat({ text })` opens a fresh Home Composer with `text` prefilled as an editable draft (never sent, so no Agent run starts) — that is the correct way for an "ask the AI" button, not `sessions.create()` + `send()`. Never render a raw `<a href="finch://open?...">` inside a guest page, because letting the webview load a custom protocol can blank it and handing the link to the OS can activate a different window. The page also gets the reserved `{ type: 'finch:env', view: 'appView', cwd, sessionId: '', spaceId: '', spaceName: '', locale }` bridge message automatically on load — `cwd` is always the app's default/free workspace, never whichever Space happens to be active, and there is no bound Session/Space. It **can** use `window.finch.postMessage()` / `onMessage()` — routed to whatever backend listener attached `panel.onDidReceiveMessage()` via `ctx.ui.onDidOpenPanel()` for this instance, same channel a Panel App tab uses. It cannot use `window.finch.composer.addContexts()` or `window.finch.composer.fillText()` (no Composer draft to attach into or write to), Panel toolbar messages (`appView` has no `toolbar` field yet), or Delivery targeting.
- The page can call `window.finch.panel.setTitle()` / `setIcon()` — same calls a Panel App tab uses — to update the leading `{icon} {title}` segment of the App View's own `小程序 > {icon} {title}` breadcrumb header. This is purely local display state, independent of the adopted `AppPanel` handle's backend `title`/`icon`; it resets to the manifest-declared `appView.title`/`icon` on every reload or navigation away and back. Neither this fixed segment nor the leading `小程序` segment lets you attach a custom click handler — clicking either one just clears every level your page pushed via `appView.breadcrumb.*`. **Do not** rely on a reload to detect this: the page's own webview is never reloaded or navigated by the host. Instead, listen for `appView.breadcrumb.onNavigate` firing with an empty `id` — that is the host telling you "the user asked to go back to your home route", and routing there is entirely your page's job.
- `title` is **optional** — omit it (recommended) so this entry inherits the mini tool's own `name`/`displayName`, matching `appPanel` and every other place the mini tool is listed. If you do set it, override per-locale via `i18n/<locale>.json` → `appView.title`, and keep it in sync with any `appPanel.title` override — see "Entry naming consistency" in `docs/minitool-app-view.md`. Follow the icon rule below before choosing `icon`.
- `description` is **optional** — a longer sentence shown as the sidebar entry's tooltip. Without it, the tooltip just falls back to the mini tool's own name. Override per-locale via `i18n/<locale>.json` → `appView.description`.
- **Navigation stack & breadcrumb** — inside an App View, `window.finch.appView.openPreview(path)`, `openDiff(request)`, `openBrowser(url)` and `openApp(extensionId)` all push one child level and drill down in place; the breadcrumb (`小程序 > your app > …`) is the only way back, clicking a level closes everything to its right. `openDiff({ type: 'files', leftPath, rightPath })` compares two absolute local paths; `openDiff({ type: 'git', repoPath, base, target })` displays the multi-file difference between two Git commit/refs. Image previews are the one exception — they stay a look-once modal and cost no level, so `openPreview` resolves with an empty `id`. `openImagePreview({ count, current?, items?, title?, onRequest? })` opens that same modal over a whole collection (multi-image paging, still no breadcrumb level): pass every image you already have as `items: ({ src, name?, mimeType? } | null)[]`, or hand over only `count` and answer `onRequest(index)` while the user pages — Finch asks the page for one image at a time, gives up after 8 s and then shows its own failure state. `src` is a local absolute path or an `https:` / `data:` / `finch-file:` URL; a `null` entry means "ask me later"; both preview calls are user-gesture gated. Page-side only for now: the backend `ctx.ui` equivalent does not exist yet, so a page-less mini tool still opens single images only. An `openApp` target must declare `"appView": { "embeddable": true, ... }`; cycles are blocked and child state is destroyed when popped. Register your own SPA routes as levels with `appView.breadcrumb.set/push/pop`, and handle `breadcrumb.onNavigate` (user clicked back to one of your levels) and `breadcrumb.onRestore` (⌘[ / relaunch restored the labels — navigate there yourself, or call `set([])` if you can't). Page levels and host levels share one stack capped at 5; going over rejects rather than silently truncating. Only the topmost on-screen page may edit its own levels. See `docs/appview-page-breadcrumb.md` in the Finch repo for the full design.

### API access

All runtime capabilities go through `ctx`:

- `ctx.tools` — Agent tools; each `execute(input, exec)` call can use `exec.progress.report(...)` for live long-task progress. Use `await exec.ui.deliver({ id, title, description, fileType, payload })` after saving an artifact to add a card to this turn. The body shows only the `title` and `description` you write; optional `fileType` only picks the artwork icon and suffix badge. A short "open" button launches your local Panel App with `finch:env.payload`; it is independent of `ctx.ui.delivery.set()`. Check `typeof exec.ui.deliver === 'function'` on older Finch releases; see [the tool delivery example](reference/tools.md#delivering-a-result-to-the-conversation). For `ToolContent.image`, return raw base64 in `data` plus a separate `mimeType`; never include a `data:image/...;base64,` prefix.
- `ctx.composerActions` — Composer toolbar contributions. The callback argument's `actions.navigation` remains for compatibility but is deprecated; capture `ctx` during `activate()` and use `ctx.navigation` instead. Inline `actions.composer.confirm()` stays a plain "ask the user" bar; when the click should **start the turn immediately**, use `actions.composer.confirmAndSend({ ..., submitText })` — the click sends that text as the user's message (never through the input box, never clearing the draft) and resolves `{ choice, sent, reason? }`, so a refused send is not mistaken for success. `submitText` is session-surface only, plain text only (no `/skill`, `@[path]`, `[quote]`), and needs no manifest permission. A **running tool** can ask mid-turn with `ctx.composerActions.requestConfirm({ text, confirmLabel?, cancelLabel?, timeoutMs? })`: same inline bar, routed to that tool's Session (or an explicit `sessionId`), resolves `'confirm' | 'cancel' | 'dismissed'` and **never sends a message** — no `actions` argument needs to be threaded into `ToolExecutionContext`. It is one-bar-per-Session (a second ask returns `'dismissed'` instead of queueing), returns `'dismissed'` immediately when the Session has no visible viewer, and disappears if the tool is aborted. Composer callbacks also get `isNewSession: true` on the first badge fetch after Finch actually creates the session — use it to hand one-shot Home state over instead of guessing session ids — and `surface` now truthfully reports `'home'` for the first message sent from the Home composer.
- `ctx.navigation.openSession(sessionId)` — host-owned navigation to an existing Session in the current Finch window. This is the canonical backend API; Webview pages use the same namespace as `window.finch.navigation.openSession(sessionId)`.
- `ctx.navigation.openChat({ text })` — opens a fresh chat in the current Finch window and prefills `text` as an editable Composer draft (Home Composer; a Session is only created once the user actually sends). It focuses the input and never sends for the user, so no Agent run starts. The draft travels with the navigation, so it survives the view change without polling. Webview pages use `window.finch.navigation.openChat({ text })`, which requires the click's real user gesture. This is the right API for "ask the AI about this" buttons — do **not** misuse `ctx.sessions.create()` + `send()` (that starts a run) just to prefill a prompt.
- `ctx.browser.open(url)` — opens a new `http:`/`https:` URL in Finch's built-in Browser Panel within the current Panel scope; it never invokes the system external browser.
- **Open a Panel tab in full-screen (`{ fullscreen: true }`)** — every Panel-tab opener accepts an optional `fullscreen` flag: `ctx.ui.createPanel({ fullscreen: true })`, `ctx.browser.open(url, { fullscreen: true })`, `ctx.ui.openFilePreview(path, { fullscreen: true })`, `ctx.ui.openDiff({ type: 'files', …, fullscreen: true })`, `ctx.ui.openSideChat({ fullscreen: true })` and `ctx.ui.openMiniToolPanel(id, { fullscreen: true })`. `true` makes the owning Panel scope enter Panel full-screen (the Panel covers the chat surface) right after the tab opens. This is **not** `contributes.appView` — an app-level left-sidebar page is a different surface and is never opened this way. The flag is open-time only: it is not persisted with the tab, re-opening a `single` instance sets full-screen again, and the user can leave full-screen at any time with the Panel's own button or `layout.togglePanelFullscreen`.
- `ctx.ui.openSideChat({ fullscreen })` — show the scope's 题外话 (side chat) tab. Finch creates or reuses the side Session exactly like the Panel's own button; requires a real Agent Session scope (Home / container scopes have nothing to parent it to).
- `ctx.ui.openMiniToolPanel(extensionId, { fullscreen, payload, instanceMode })` — open **another** mini tool's declared Panel App in the current scope, the same tab the launcher opens (identical `single` reuse rules). Unlike `window.finch.appView.openApp()`, this opens the right-side Panel tab rather than the target's app-level page, and needs no opt-in declaration from the target.
- `ctx.ui` — native Finch dialogs, Canvas windows, native previews/Diff, and Panel Apps. Use `ctx.ui.openFilePreview(absolutePath)` for previewable text; HTML/HTM defaults to Browser, or pass `{ htmlPreview: 'code' }` for source preview. Use `ctx.ui.openDiff({ type: 'files' | 'git', ... })` for a two-file or Git-ref Diff; both need an active Panel scope, follow the user's global「改动与文件预览」Panel/弹窗 setting, need no `appPanel`, and never return file content to the mini tool. Declare the mini tool's one embedded app with `contributes.appPanel`; Finch serves packaged `local` pages from its static server so ESM/fetch work, while public `url` pages never receive the Bridge. Open that declaration with `createPanel({ instanceMode })`; `single` reuses one instance in the current Panel scope and `multiple` opens independently. Finch automatically sends `{ type: 'finch:env', cwd, sessionId }`; do not reuse `finch:` for business messages. Manifest toolbar clicks arrive at the page as `finch:menu`, and the page controls its tab title/icon through `window.finch.panel`. Bridge Composer writes require a page user gesture and only add removable draft contexts. Await `CanvasWindow.ready`, observe `state`/`visible` rather than guessing lifecycle, and use atomic `update()` for mode changes. Canvas continuous animation defaults to 30 FPS; use `render()` + `finch.canvas.invalidate()` for static/event-driven content, cap high-DPI pixels with `maxDevicePixelRatio`, use `finch.window.onDidChangeDisplays` for passive complete display snapshots, and use `CanvasWindow.startMotion()` instead of frame-by-frame `setPosition()`. `showModalDialog().message` supports standalone `![alt](src)` images for UI-only previews such as QR codes; use HTTPS or supported base64 image data URLs, never `ToolContent.image`, when the image is only for the user. The returned Modal handle remains awaitable and adds `close(action?)`, so background success can close the visible dialog and resolve the same action path.
  - **Two ways to collect manual text/token input, same field grid, different lifetime.** Both use the identical `MiniToolFormField[]` shape (`text`/`password`/`textarea`/`number`/`select`/`boolean`/`link`, with `required`/`secret`/`width`/`default`/`options`), so pick based on *when* you need the input, not how to render it:
    - `exec.ui.requestForm(spec)` (only inside a tool's `execute(input, exec)`) — pops a form card in the Composer waiting area. Tied to the running tool call; only appears while the Agent is mid-turn and actually invoked your tool. Good for "the model needs one more piece of info to finish this tool call".
    - `ctx.ui.showModalDialog({ ..., fields })` (available anywhere off `MiniToolContext.ui` — ComposerAction handlers, `sessionContainers` settings-menu `execute()`, even `activate()`) — pops a native modal with the same fields plus your own `actions` buttons. **No tool call or Agent turn required.** This is the right choice for "user clicks a settings button and manually types an API key/token" — it never depends on the AI deciding to call a tool. When `fields` is set, the first `variant: 'primary'` action is disabled until required fields are filled, and the resolved `ModalDialogResult.values` carries what the user typed.
  - `ctx.ui.pickFile(options?)` — native file picker for importing files from the current Space/workspace directory tree, reusing the same `ModalShell` chrome as `showModalDialog()`. Requires manifest `permissions.filesystem: 'read' | 'readwrite'` — calling it without that permission throws. Users can browse the lazily-loaded directory tree or fuzzy-search by name (identical scope/behavior to Composer's `@` file mention); the returned `FilePickerResult.files` are **absolute paths only** (plus `relativePath`/`name`/`isDir`/`spaceId`/`spaceName`) — no file content is read or sent by the host, so read whatever you need yourself with Node `fs` after the dialog resolves. `options.multiple` toggles single vs. multi-select, `options.filter.extensions` hides non-matching files by default (directories always stay visible for browsing; a "show filtered files" toggle in the dialog's sort menu lets the user reveal them again), `options.root` overrides the default root (normally omit it: the picker already starts at the current Session's working directory — a Bot's workdir, the bound Space directory, or a plain chat's cwd — and only falls back to the Finch home directory when none exists), and `options.allowSpaceSwitch: true` adds a Space/workspace dropdown to the dialog header — set this only when you know the call happens from an `appView` page or another context not bound to one Session/Space, since the host cannot infer that automatically. Like `showModalDialog()`, the returned `FilePickerHandle` is directly awaitable and also exposes `close()` to dismiss it programmatically.
  - Example — a settings-menu "Configure API Key" action that never touches the Agent:
    ```ts
    const result = await ctx.ui.showModalDialog({
      title: 'Configure API Key',
      actions: [{ id: 'cancel', label: 'Cancel' }, { id: 'save', label: 'Save', variant: 'primary' }],
      fields: [{ key: 'apiKey', label: 'API Key', type: 'password', secret: true, required: true }],
    });
    if (result.action === 'save') await ctx.secrets.set('apiKey', String(result.values?.apiKey ?? ''));
    ```
- `ctx.storage` — plaintext JSON for ordinary extension state only; never store API keys, tokens, passwords, or credentials here
- `ctx.secrets` — manifest-authorized `get/set/delete` backed by Keychain, DPAPI, Secret Service, or KWallet; declare exact keys or a trailing wildcard in `permissions.secrets`
- `ctx.oauth` — isolated Authorization Code + PKCE or Device Flow login and brokered authorized requests. Standard providers ship a packaged PNG through `OAuthProviderConfig.icon`; advanced `initiateAuthorization()` protocol flows use their separate trusted `providerIcon` URL. Users only complete login, and raw tokens are never exposed
- `ctx.logger`
- `ctx.app` — read Finch app info such as version/build/platform/assistantName. `assistantName` is the identity of the **current call**, not of whatever the window shows: a Bot session reports that Bot's name, an ordinary session reports the user's assistant name (e.g. "帕亚", default "Finch"). It stays stable for a background run even while the user is looking at a different session, so it is the right value for personalized output and for a fixed commit trailer. **This only holds for session-scoped calls.** The host answers `assistantName` (and `ctx.session` / `ctx.workspace`) from the execution snapshot built for the call, and a call without a `sessionId` deliberately has no snapshot — it keeps using the view context, because in a pure-view or Home scenario "where the user is looking" is the correct answer. `activate()` is not tied to any Session, so `ctx.app.getInfo()` there resolves to the profile-level assistant name regardless of which Bot the user later talks to. Read identity fields where the session-scoped work actually happens — a tool's `execute()`, a ComposerAction callback, a panel or settings-menu `execute()` — and do not memoize them in an `activate()` closure: the captured value never refreshes, and a swallowing `.catch` pins the fallback forever. Don't add your own cache to save the round trip either; the host already resolves the name per `sessionId` with a TTL.
- `ctx.api` — probe the Mini Tool API surface exposed by the current runtime with `ctx.api.supports('ui.createCanvasWindow')`. The path is relative to `MiniToolContext`; `true` means the API exists, not that manifest permissions or the current Session/Panel context allow the call. Keep `minVersion` at least high enough to provide `ctx.api.supports()` itself, then use the probe for APIs added by later Finch versions.
- `ctx.status` — aggregated runtime status, including latest current unread session metadata
- `ctx.artifacts` — immutable owner-scoped snapshots (`text`, JSON, or copied file) with SHA-256 content identity, optional Session/Turn provenance, optional Collaboration Scope association, and required idempotency keys. Requires `permissions.artifacts`; file sources additionally require filesystem read permission. Read `reference/collaboration.md` before using it.
- `ctx.collaboration` — owner-scoped Scope, versioned Document CAS, Task claim/lease, and structured Handoff primitives. Requires `permissions.collaboration`. It is independent from `ctx.artifacts`, but Documents and Handoffs reference immutable Artifact ids. Read `reference/collaboration.md` before using it.
- `ctx.sessions` — owner-scoped Session creation, reliable FIFO text/file `send()`, `create()`/`get()`/`list()` descriptors with optional current `title` (the sidebar name, distinct from grouping `topic`), resolved display metadata (`spaceId` / `spaceName` / the assistant's `botName` — see `reference/session.md` §9), the read-only cross-Session directory `listDirectory()` / `getMeta()` (needs `permissions.sessionDirectory: 'all'`; without the grant they degrade to your own Sessions instead of throwing), live response events, cursor recovery, and race-safe `waitForTurn()` for one exact terminal result without sleep/polling. `send(sessionId, message, { model? })` can also rebind the Session's model for that message onward — same validation as `create()`'s `model` (an unknown/disabled `modelKey` throws and nothing gets queued) — so a mini tool's own model picker can switch models per turn without recreating the Session; omitting `model` keeps the Session's current accepted selection, which may belong to a queued message rather than the last executed one, and follows whatever the user last chose for that Session in Finch's Composer (that takes effect immediately, before they send), while the container default only seeded the Session when it was created. Each new send freezes current parameters; duplicate idempotency keys and queued/retried turns retain their original snapshot. Use `cancelTurn(sessionId, turnId)` to cancel exactly one queued or running Turn without touching any other queued Turn in the same Session; retain the `turnId` from `send()` so a delayed cancellation cannot stop newer work. For a running Turn this requests the same cooperative stop as a user's first Esc press / Stop button click — it waits for the Runner to acknowledge, it does not force-kill the process; pair it with `waitForTurn()` to observe the resulting terminal state. Use `onDidReceiveEvent()` for long-lived observation, `waitForTurn()` for request/response orchestration, and `listEvents()` for history/recovery. All owner-scoped Sessions default to `acceptCalls`; `create()` may explicitly choose `ask`, and `setPermissionMode(sessionId, mode)` persistently switches an existing owned Session between `ask` and `acceptCalls` without losing history. The setter synchronizes a live Runner, never accepts `auto`, and never lets `acceptCalls` approve dangerous operations; those still require an explicit decision — a human in Finch Desktop, or a mini tool holding `sessionInteractions` (plus `destructiveInteractions` for irreversible ones). Owner-scoped calls require `permissions.sessions`. For cross-Session waits, `listWaits()` / `waitForWait()` without a `sessionId` require `permissions.sessionWaits: 'all'` (or `sessionInteractions: 'all'`), while answering another Session requires `permissions.sessionInteractions: 'all'`. The global tier crosses Spaces and directories but grants no conversation history, `send()`, `listEvents()`, or `onDidReceiveEvent()` access; use `reference/session.md` §6.1's startup reconciliation + event loop and never auto-approve from device logic. `create()` picks one of three placements: `containerId` (must match a declared `contributes.sessionContainers` id), `space: { spaceId }` (a normal Space conversation, resolved via `ctx.spaces.list()` — see next bullet), or neither for a plain chat Session (same as a user-created "New Chat", still owned by your mini tool); `containerId` and `space` are mutually exclusive. Pass the same `topic` string (≤30 display-width units — CJK counts as 2, so ~15 CJK chars or ~30 Latin chars, server-clamped) on every `create()` call in a fan-out to group a batch of sibling sessions under one theme in the caller Session's subtask dropdown, instead of the default "other" bucket used when `topic` is omitted. `create()` also accepts an explicit `model: { modelKey, reasoningEffort? }` (obtain `modelKey` from `ctx.models.list()`, never hardcode upstream names; `reasoningEffort` one of `off/low/medium/high/xhigh/max`) so a mini tool can apply a model the user configured in its own settings UI; it outranks the container's configured model, `context: 'caller'`'s inherited model, and the Space/global default, and throws if `modelKey` is unknown/disabled — omit `model` to keep the previous fallback chain unchanged. Container titles/descriptions and `starterPrompts` cards support `LocalizedString`; the container home shows at most four cards and sends the selected card's `prompt` in a new container Session. Background container Sessions use a quiet red-dot reminder instead of system notifications. Users may choose a default model per container; Finch applies it automatically to future `create({ containerId })` calls and falls back to the global default when unset or unavailable. That default only seeds new Sessions: once a Session exists, its own model governs every later turn — whether from your explicit `send(..., { model })` or from the user changing the model for that Session in Finch — and a later container-default change never reaches Sessions that already exist (see `reference/session.md` §4–§5). To give a container's Sessions a persona, declare `contributes.agentProfiles[]` and point that container's `agentProfile` at the profile id — required in `assistant` mode, optional but usually wanted in `inbox` mode. The binding is per **container**, so every Session created there carries it automatically (both the Finch UI's "New chat" entry and your own `create({ containerId })`); never pass the deprecated `create({ profileId })`, which is ignored. Sessions created into a `space`, and ordinary user conversations, never carry a profile. When a Session stops mid-turn on a permission / question / form card, the owner receives `turn.waiting` with a full `wait` snapshot and a `requestId`, and `turn.wait_resolved` when it settles; `listWaits()` / `waitForWait()` (covered by `permissions.sessions`) read what is blocking, and `respondToWait()` answers it — that one call additionally requires `permissions.sessionInteractions`. Relay the question to your real user and pass the answer directly to the existing card instead of creating a new turn. Destructive permissions may always be rejected programmatically; approving one additionally requires `permissions.destructiveInteractions` (its own grant), otherwise `respondToWait()` returns `forbidden`. Delegated answers never write `remember`, and a human answering first yields `stale`. A background Session degrades to auto-deny / auto-cancel unless its owner holds `sessionInteractions` with a live host — then Finch hands those waits to that mini tool instead, still bounded by the wait deadline. For progress and accounting, the owner-scoped stream also carries `turn.started` — emitted when a queued Turn is actually dispatched to a Runner, with the `modelKey`/`reasoningEffort` that finally took effect (container default or Space/global fallback included) and `queuedMs` — so a board/kanban UI can move a card from "queued" to "running" without the all-Sessions `permissions.agentEvents: "full"` firehose; and `turn.completed` (plus the matching `waitForTurn()` result) carries optional `usage` / `costUsd` / `durationMs` / `modelKey`, which are accounting metadata only and therefore survive in `listEvents()` after a restart, unlike reply bodies. Every accounting field is omitted when the Runner did not report it — treat `undefined` as "no data", not as zero.
- `ctx.spaces` — Space directory (`list()` → `{ id, name, alias?, directoryPath? }[]`), gated by the same `permissions.sessions` as `ctx.sessions`. `setBackground({ spaceId, imagePath?, placement?, clear? })` 额外设置/清除这个 Space 会话窗的背景图，需要在 manifest 声明并被授予 `permissions.appearance`；图片复制进这个 Space 自己的 `.finch/skins`（无目录的独立 Space 落在 Agent Home 的 `spaces/<id>`），；四层背景互相独立，清除后这个 Space 就是不显示背景，不会回落全局会话背景。明暗不可调（会话面的遮罩写死在渲染层）。 Use it to discover a `spaceId`/name before calling `ctx.sessions.create({ space: { spaceId } })`, without needing to already be running inside that Space. The same data is available to a static `appPanel` page with no backend tool call via the JS Bridge: `window.finch.spaces.list()`.
 - `ctx.models` — read-only list of the user's enabled, usable models (`list()` → `{ modelKey, providerId, providerName, modelId, requestModel, contextLength, protocol, name, alias?, supportsThinking, instant?, defaultReasoningEffort?, reasoningLevels?, icon? }[]`), gated by the same `permissions.sessions` as `ctx.sessions`. Excludes disabled providers/models and anything `requiresUpgrade`; `name` is the user's alias when set, otherwise the model's default display name; `icon` is an `IconRef` (`"model:<key>"`, e.g. `"model:claude"`) matching Finch's own Composer model menu — drop it straight into any IconRef field (menu `icon`/`iconName`, composer action icon, etc.) to reuse Finch's built-in brand SVGs instead of shipping your own; `undefined` when no known brand matches. Use it to build a model picker in your own settings UI and feed a valid `modelKey` into `ctx.sessions.create({ model: { modelKey, reasoningEffort? } })` or `ctx.sessions.send(sessionId, message, { model: { modelKey, reasoningEffort? } })`.
- `ctx.appearance` — `setTheme({ theme?, customTheme?, fontSize?, uiFontFamily?, monoFontFamily?, showThinking? })` `setHomeBackground({ scope?, imagePath?, placement?, tone?, clear? })` and read-only `getTheme()` (→ `{ themePreference, customTheme? }`，做「微调当前皮肤」时先取再改), gated by `permissions.appearance`. Same effect as the user editing 外观设置 (Appearance Settings) themselves — a supplied `customTheme` implicitly switches `themePreference` to `'custom'`; 表面颜色分三条轴：层次（`bgRoot` → `bgMain` → `bgSidebar` → `bgElevated`，卡片/弹层/气泡用 elevated）、交互（`bgHover`/`bgActive` 是叠在当前表面上的薄纱，**可省略** —— 省略则由 `bgElevated` 派生，推荐）、强调（`accent`/`accentDim`）；`bgElevated` 必须与 `bgMain` 拉开一档（浅色更暗、深色更亮），差得太小会被自动推一档；**推荐只设 `bgElevated`，`bgHover`/`bgActive` 留空**（省略即由 elevated 派生薄纱，风格最一致）； `setTheme` requires at least one field; `setHomeBackground` requires `imagePath` unless that scope already has a background or `clear: true` is passed. `scope` is `'home'` (default) or `'chat'` (every non-Space chat view); a Space keeps its own background, so a mini tool cannot set it globally. `tone` applies to `home` only — the chat window's brightness is a fixed look, so a `tone` passed with `scope: 'chat'` is ignored.
- `ctx.settingsMenu` — the mini tool's one unified settings menu, rendered in container headers **and** in Toolcase. The manifest must declare `contributes.settingsMenu`; call `register({ getMenu, execute })` once and push its handle to `ctx.subscriptions`. The static declaration reserves the button (an empty or failed `getMenu()` never hides it); Finch calls `getMenu()` every time it opens, passing `surface` and, on containers, `containerId`. Return status rows and clickable actions as separate items (for example disabled “Status · Signed out” plus actionable “Sign in”), use `ctx.ui.showModalDialog()` from `execute()`, and call the handle's `notifyUpdate()` when background login state changes.
- `ctx.sessionContainers` — assign your own declared assistants to sidebar squads (小队 / 小隊) via `setCategory(containerId, categoryName, { icon?, color? })` (creates the squad if missing; pass `null` to return the assistant to the default Assistants group; squads remain the user's even after uninstall). Read the available squads with `listCategories()`. You can also give an assistant a default squad via `category` (localized string, overridable via `i18n/<locale>.json` → `sessionContainers.<id>.category`) right on `contributes.sessionContainers[]` in `package.json` — Finch seeds it once without overwriting later manual user moves. (`registerSettingsMenu()` is deprecated — use `ctx.settingsMenu.register()` in new mini tools.)
- `ctx.i18n` — put localized runtime copy in `i18n/<locale>.json` (`zh-CN`, `zh-HK`, or `en-US`) and read it with `ctx.i18n.t()`. Keep the manifest in one default language; locale files override `name`, `description`, `systemPrompt`, `promptGuides`, Composer action tooltips, `appPanel.title`, `appView.title`/`description`, `sessionContainers` (including `starterPrompts` by index), `agentProfiles`, and `settings.fields` by stable `key`. Settings overrides also support select option labels and list `itemFields`. These nested overrides need matching nested JSON — see the i18n JSON shape trap above.
- `ctx.capabilities` — cross-extension collaboration; see `reference/capabilities.md`. Member names prefixed `host:` are reserved for Finch host UI (Toolcase management surfaces): Finch calls them with host trust, and a consumer that got the capability via `ctx.capabilities.get()` is refused when it calls one.
- `ctx.minitool` — this mini tool's own metadata (`id` / `displayName` / `version` / `scope` …). `scope` is the real install tier: `'personal'` for the default `<finchHome>/.finch/extensions/` location or `'global'` for `~/.finch/extensions/`; project/Space-scoped installs are unsupported. The old `ctx.extension` is deprecated — use `ctx.minitool` in new code.
- `ctx.minitools` — snapshot of enabled mini tools' manifest contributions (`listContributions(point)`). Each contribution's `source` is likewise `'personal' | 'global'`; it never returns the removed `'project'` tier. The old `ctx.extensions` is deprecated — use `ctx.minitools` in new code.
- `ctx.events` — read-only best-effort subscriptions. `onAgentEvent` observes Agent runtime events; listener errors never break the Agent flow. By default those events contain sanitized status metadata. A mini tool that must observe complete events may declare `permissions.agentEvents: "full"`; after permission grant it receives content fields including prompts, assistant text/thinking, tool inputs/results, file paths, and attachment metadata/content across **all** Agent Sessions, plus `runId` and the effective `cwd`. `onInteractionWait` is a separate stream for global permission/question/form wait changes and requires `permissions.sessionWaits: 'all'` or `permissions.sessionInteractions: 'all'`; it is not persisted or replayed, so reconcile first with `ctx.sessions.listWaits()` and remove device prompts on `phase: 'resolved'`. Each event carries `sessionId`; with an effective `permissions.sessionDirectory: 'all'` it also carries `sessionTitle` and `spaceId`, which is how a board labels a quiet Session that never raised a card or a notification (without the grant those two fields are absent — never a partial title). Treat all global content as sensitive, never log or persist it by default, and do not use it when narrower owner-scoped access is sufficient.
  - Runtime recovery is not a provider/network failure: `event.errorCategory === 'runtime_recovery'` and `event.errorDetail?.origin === 'runtime'` identify local recovery. Optional `runtimeReason` is one of `gateway_unresponsive`, `configuration_changed`, or `shutdown`; tolerate omission in older Finch versions. Retry status uses `executionPhase: 'retry_wait'` and `retryState.reason: 'runtime_recovery'`. Read structured fields, never infer cause from display text, and never automatically re-send side-effecting requests from this observational event stream.
- `ctx.notifications` — Finch user-visible notification events
- `ctx.session` — read-only snapshot of the current Session (`id` / `title` / `cwd` / `model`, plus `spaceId`: the Space the view is in, or — for Bot/container sessions that have no view Space — the Space whose directory the session works in; absent when that directory belongs to no Space)
- `ctx.workspace` — read-only current Space / Workspace info (`spaceId` / `spaceName` / `directoryPath` …)
- `ctx.storagePath` — absolute path to the mini tool's private persistent storage directory, pre-created by Finch; write complex state directly with Node `fs`
- `ctx.settings` — settings the user configured on the mini tool detail page (declared by manifest `settings` schema), read-only; the mini tool reloads after the user saves
- `ctx.icons` — runtime SVG icon pack registration (`icons.register(packId, { id: { svg } })`), used with manifest `contributes.iconPacks`

### 排队消息立即追问

`ctx.sessions.promoteTurn(sessionId, turnId)` 将本小程序拥有的排队消息提升到队首，复用界面“立即追问”的协作式中断路径；它不是 `cancelTurn()` 后重新 `send()`。需要 `permissions.sessions`，不能提升运行中、终态或其他小程序的 turn。

```ts
if (!ctx.api.supports('sessions.promoteTurn')) {
  throw new Error('当前 Finch 不支持立即追问');
}
const result = await ctx.sessions.promoteTurn(sessionId, queuedTurnId);
// promoted / dispatchScheduled 不代表已开始；通过 turn.started 确认消费。
// waitForTurn() 只等待终态，不用于确认开始。
if (!result.promoted) ctx.logger.warn(result.error ?? '排队消息未提升');
```

保留 `send()` 返回的准确 `turnId`。调用时消息可能已经被消费，此时返回 `promoted: false`；不要回退为取消再发送，以免改变轮次身份或影响其他消息。

### Install and debug

Recommended flow:

1. Build the mini tool.
2. Run `npx @finchtoys/minitools doctor .`; it rejects malformed `minVersion` values. Desktop Finch performs the authoritative current-app compatibility check.
3. Install with `npx @finchtoys/minitools add .`.
4. Enable it in Finch.
5. Check logs if activation fails.

`.fapp` is an optional distribution format, not a required deliverable. Do not generate one by default for mini tool development, installation, packaging, or publishing; directory/CLI and npm workflows remain valid. Only when the user explicitly requests a `.fapp` or chooses this format, follow `reference/publish.md` §3.1. Put `package.json` at the archive root and include compiled code, assets, and all runtime dependencies. Double-clicking (installed Finch) or dropping the file into Finch's main window opens confirmation only; install/replacement leaves the mini tool disabled and grants no permissions. The user must review permissions and enable it in Toolcase. Ordinary `.zip` and legacy `.fmp` are not the `.fapp` install entry.

Mini Tool API compatibility checklist:

- Use manifest `minVersion` for APIs the mini tool cannot run without.
- For optional enhancements introduced after that baseline, call `ctx.api.supports('<ctx-relative.path>')` before using them; for example `ctx.api.supports('ui.createCanvasWindow')`.
- Do not infer API support by comparing `ctx.app.getInfo().version`; capability probes avoid coupling a mini tool to Finch release history.
- A successful probe does not grant permissions and does not guarantee that a Session-, Panel-, or user-gesture-dependent call is valid in the current context.
- When debugging `sessions.setPermissionMode`, confirm the Session is owned by this mini tool, `permissions.sessions` is granted, and the Session is `interactive` if a remote Bot expects `ask` waits. Probe optional compatibility with `ctx.api.supports('sessions.setPermissionMode')`; `acceptCalls` never approves dangerous operations.
- When debugging `sessions.cancelTurn`, pass the exact `sessionId` and `turnId` returned by `send()`, confirm the Session is owned by this mini tool, and remember that `waitForTurn()` timeout does not cancel by itself. Probe optional compatibility with `ctx.api.supports('sessions.cancelTurn')`.
- 调试 `sessions.promoteTurn` 时，先检测 `ctx.api.supports('sessions.promoteTurn')`，确认 `permissions.sessions`、会话与 turn 归属以及 queued 状态；`promoted` 只表示提升成功，实际开始以 `turn.started` 为准，不要用取消再发送模拟立即追问。
- To show an App View-created worker Session under a mini tool-owned coordinator, pass `parentSessionId` to `sessions.create()`. It only creates a Session-tree relationship: it does **not** inherit model, cwd, permissions, history, or Space. Finch rejects a missing parent and any parent owned by another mini tool or the user. Do not use it to link arbitrary user Sessions; a trusted active Agent tool call already creates its caller relationship automatically and takes priority. Keep parent Session creation before child fan-out, and handle `turn.started` as the only durable transition from queued to running.
- When a board/progress UI never leaves the "queued" state, check that you handle `turn.started` (not just `send()`'s receipt) — it only fires once the Runner actually accepts the Turn. Probe optional compatibility with `ctx.api.supports('sessions.onDidReceiveEvent')` plus a runtime `event.type === 'turn.started'` check, and keep ignoring unknown event types so older/newer Finch versions both work.
- If `turn.completed.usage` / `costUsd` / `durationMs` / `modelKey` come back `undefined`, the Runner did not report them for that Turn; do not substitute zeros in cost statistics. Reply bodies are stripped from the durable log, so only these accounting fields (and `messageIds`) remain in `listEvents()` after a restart — persist any report text yourself when you receive it live.
- For `ctx.models.list()`, `modelKey` is the stable `providerId:modelId` selection handle and `modelId` is the configuration ID. Never derive them from a request/display name. Editing name, requestModel, context or protocol does not change the ID; even identical parameter sets can be separate configurations. The flat `requestModel`, `contextLength` (tokens) and effective `protocol` fields are current read-only metadata for pickers, not selection inputs or historical execution snapshots; no credentials or connection addresses are returned. Select a real row with `const [selected] = await ctx.models.list()` and pass `selected.modelKey` to create/send. Creation determines the selection; every new message (including initialMessage) freezes execution parameters at acceptance. Queued/retried turns keep that snapshot and still check availability, protocol, connection and account boundaries. Missing/disabled/unresolved selections require explicit reselection, never a default fallback. Equal keys across turns do not guarantee equal execution parameters.
- Use `ctx.capabilities.has()` for capabilities provided by other mini tools; it is separate from Mini Tool API surface probing.
- For complete Agent events, declare exactly `permissions.agentEvents: "full"`; without it, `onAgentEvent()` intentionally omits all content fields.
- Full Agent events cover every Agent Session, not only Sessions created by the mini tool or the active Space. Treat `text`, `toolInput`, `toolResult`, `attachments`, and `cwd` as sensitive data; never write them to logs or plaintext storage by default.
- `onAgentEvent()` remains fire-and-forget even with full access. Do not rely on listener completion to delay a tool call or turn completion.

Panel App / App View debug checklist:

- Use `ctx.ui.openFilePreview(absolutePath)` for text previews or `ctx.ui.openDiff({ type: 'files' | 'git', ... })` for native Diff. Both are host surfaces, do not require `contributes.appPanel`, never expose file content to the mini tool, and reject calls without an active Panel scope.
- Declare exactly one valid `contributes.appPanel` when you need a right-side Panel; `ctx.ui.createPanel()` only opens that declaration and works in Session, Home, and other active Panel scopes.
- Declare exactly one valid `contributes.appView` for an application-level sidebar entry. It has no Composer scope, tab toolbar, or Delivery integration — but it does support `window.finch.panel.setTitle()` / `setIcon()` for its own breadcrumb header (purely local page state), and `ctx.ui.onDidOpenPanel()` + `window.finch.postMessage()`/`onMessage()` work the same as a Panel App tab.
- In an App View or Panel WebView, call `window.finch.appView.openPreview(path)`, `openBrowser(url)`, `openDiff({ type: 'files' | 'git', ... })` or `openApp(extensionId)` only from a real user gesture — each one pushes a breadcrumb level. `appView.breadcrumb.*` is the exception: it only relabels host chrome, so it needs no gesture, but it rejects unless your page is the topmost on-screen level.
- Use `source.type: 'local'` for packaged UI and keep the path below the mini tool root. Finch serves it from the platform static server, never `file://`. Public `url` sources do not receive the Bridge; inline HTML is unsupported.
- For local filesystem media/text in a Panel App or App View, use `finch-file://local?path=${encodeURIComponent(absolutePath)}` — do not add a private localhost relay server. Confirm the path is absolute, the extension is supported, and handle `403`/`404`/`415`; the general-purpose Browser webview intentionally does not receive this protocol handler.
- Verify toolbar actions in the page's `window.finch.onMessage` handler for `finch:menu`. Update the current tab through `window.finch.panel.setTitle()` / `setIcon()`.
- Environment arrives through `finch:env`; for a Panel App tab, `sessionId` is empty outside a real Agent Session and `spaceId`/`spaceName` are empty outside an active Space — the `AppPanel` handle from `ctx.ui.createPanel()`/`onDidOpenPanel` already carries all four so backend code doesn't need to wait for it. For an App View, `view` is always `'appView'` and `sessionId`/`spaceId`/`spaceName` are always empty; `cwd` is always the app's default/free workspace regardless of the active Space.
- For backend-owned state, verify the page installs `window.finch.onMessage` before sending `ready`/`init`, and that the backend replies with a complete current snapshot. Visibility events are for pausing/resuming work, not guest readiness; a navigation-time send failure must remain retryable until `onDidDispose`.
- Add Composer contexts only from a click or other real user gesture; never auto-submit on page load. For images plus editable text use `composer.addContexts(contexts, { text, mode: 'append' })`; only toast success after its Promise resolves. Test the real Composer DOM, not just a fake Bridge recording arguments. Ordinary attachment insertion and undo must reach the live Composer; store-only writes are not commands.
- Push runtime panel handles into `ctx.subscriptions`, stop expensive work while hidden, and test disable/uninstall disposal.
- File ranges are 1-based; image regions use normalized `0..1` coordinates.

Canvas debug checklist:

- Hidden Canvas windows must stop business frames; do not add a separate timer that defeats lifecycle pausing.
- Static content should use `render()` + `finch.canvas.invalidate()`, not an always-running `frame()`.
- Keep the window close to visible content and set `maxDevicePixelRatio` deliberately for large/high-DPI surfaces.
- Continuous native movement uses `startMotion()` / `stopMotion()`; do not loop `setPosition()` from PluginHost.
- Never allocate images, gradients, `Path2D`, large arrays, or text layout inside a hot `frame()` callback.
- Clear pressed keys in `onInputReset`; only interactive games should call `finch.input.setKeyboardCapture(true)`.
- Load only package-relative assets through `finch.assets`, handle image abort/error and audio `play()` rejection, and dispose every sound handle.
- Validate resize/fullscreen/focus and display-removal rescue with `getBounds()`, `onDidChangeBounds`, and `constrainTo()`; avoid deprecated `allowOffscreen`, `onDidMove`, and `onDidResize` in new code.
- Finch 1.6.1 is the Mini Tool API compatibility baseline. When changing any API available there, retain the old source/runtime path and mark it `@deprecated` with its replacement and removal status; never silently break old packages.

i18n debug checklist (symptom: one field stays in the default/English language while the rest of the manifest localizes fine — this looks like an app bug but is almost always a locale-file shape mistake):

- Open the affected `i18n/<locale>.json` and confirm nested manifest fields (`appView`, `appPanel`, `composerActions`, `sessionContainers`, `agentProfiles`, `settings.fields`, …) are written as **nested objects**, not flattened dotted keys — see §4 "i18n JSON shape trap" and `reference/manifest.md` §10.1.
- Confirm the override key matches the manifest's stable id/key exactly (e.g. `composerActions["my-btn"].tooltip`, not the button's display label or a made-up id).
- i18n files are read straight from disk on every extension scan — no rebuild is needed for `i18n/*.json` changes, only a mini tool reload to force a rescan.

Hot-reload debug checklist (symptom: edited `dist/`, `package.json`, `i18n/*.json`, or runtime SVG icon packs do not take effect after running CLI `disable`/`enable`):

- When developing or updating an already-enabled mini tool from inside Finch, use the built-in `MiniTool` tool with `action: "reload"` and `id: "<extension-id>"` to restart the running host, rescan manifest/i18n, re-register runtime icon packs, and push the update to the renderer.
- Do **not** try to hot-reload a running mini tool by shelling out to `npx @finchtoys/minitools disable <id>` followed by `npx @finchtoys/minitools enable <id>`: the CLI only edits `state/extensions.json` on disk and does not notify a running Finch app, so the old extension host stays alive until reloaded in-app or Finch restarts.
- If a manifest change adds new `permissions`, reload alone will pause the mini tool until the user reviews and grants the new permissions in Toolcase.

Session-identity debug checklist (symptom: `ctx.app.getInfo().assistantName` returns the profile-level assistant name in one mini tool but the current Bot's name in another, using the same API):

- Look at **where** the call is made, not whether the API exists. Only a session-scoped call (tool `execute()`, ComposerAction callback, panel or settings-menu `execute()`) carries the execution snapshot the host resolves `assistantName`, `ctx.session` and `ctx.workspace` from.
- Anything without a `sessionId` — `activate()` above all — has no snapshot by design and falls back to the view context, so it reports the profile-level assistant name even when the user is talking to a Bot. Move the read into the session-scoped callback and `await` it there.
- Grep for a module-level or closure variable assigned once from `getInfo()`, e.g. `let assistantName = 'Finch'; void ctx.app.getInfo().then(...)` inside `activate()`. That shape is wrong twice over: it runs outside any Session, and the cached value is never refreshed. A `.catch(() => {})` on top of it hides the failure and leaves the default in place permanently.
- Re-read per session-scoped call instead of memoizing globally. The host already caches the resolved name per `sessionId` with a TTL, so an extension-side cache is usually unnecessary; if you really need one, key it by `sessionId` and never keep a single global value shared across Sessions.

Secret-storage debug checklist:

- A password field with `secret: true` protects the form/model boundary only; it does not persist or encrypt the value.
- Every key passed to `ctx.secrets` must match `permissions.secrets` exactly or through a trailing wildcard such as `service.*`.
- Search generated `storage.json`, settings files, logs, and tool results to confirm no credential value appears in plaintext.
- When migrating an old `ctx.storage` credential, write it to `ctx.secrets` successfully before deleting the old storage field.
- Never fall back to `ctx.storage` when system secure storage is unavailable; report setup failure instead.

MCP debug checklist (see `reference/mcp.md` §6 and §9):

- For RFC 9207 failures, check the HTTPS relay and `ctx.oauth.initiateAuthorization()` result. Pass `{ authorizationCode: result.code, iss: result.iss }` unchanged to the protocol SDK. Never synthesize an issuer from discovery metadata.

- A server showing "connected" only proves `initialize`/tool discovery — a failing `tools/call` may still be a protocol-layer problem.
- For Resources or Prompts, use `mcp.client.listResources/readResource/listPrompts/getPrompt`; verify the server advertised the matching capability before treating a failure as transport-related.
- Distinguish SDK version (`@modelcontextprotocol/client` 2.0) from the **negotiated protocol version** (e.g. `2026-07-28`); Finch negotiates automatically via `versionNegotiation: { mode: 'auto' }` and falls back for legacy servers.
- `MCP-Protocol-Version`, `Mcp-Method`, `Mcp-Name`, `Mcp-Param-*` are standard protocol headers generated by the transport per request — never suggest configuring them as fixed `headers`; a fixed `Mcp-Name` cannot match the request body.
- `headers` / `contributes.mcpServers[].headers` are only for business headers (`Authorization`, `X-Api-Key`, `X-Tenant-Id`).
- On a `HeaderMismatch` error (-32020, HTTP 400) or a missing-`Mcp-Name` error, trace: negotiated version → request type → `params.name`/`params.uri` vs sent headers → SDK version/lockfile → transport wrappers → only last, the mini tool's custom headers.

For long-running tools, verify progress and timeout behavior before publishing:

- Set `progressMode: 'indeterminate'` on a tool only when it should show an initial indeterminate bar before it can report progress. Do not set it on ordinary tools.
- `exec.progress.report({ message: 'Working…' })` renders indeterminate progress.
- `exec.progress.report({ message: 'Working…', percent: 35 })` renders determinate progress.
- `exec.progress.report({ message: 'Generating…', kind: 'image', image: { resolution: [1024, 1024] } })` renders the dedicated image-generation visual (animated canvas + shimmering label) instead of the default progress bar — use it for image/video generation tools; `image.resolution` is an optional `[width, height]` tuple shown as a badge and used to size the canvas itself (scaled to roughly the same area as the square case, so a landscape/portrait resolution renders a proportionally wider/taller canvas — matching the aicss.dev reference's own per-instance sizing), so pass the actual pixel size your model will generate rather than a fixed `[1, 1]`.
- The tool still returns one final `ToolResult`; progress updates are not results.
- A tool call is cut off after **2 minutes** unless the tool declares `timeoutMs`. Image/video generation, remote job polling, and other slow work must set it explicitly, e.g. `timeoutMs: 300000`. Finch clamps the value to 15 s – 10 min; a tool parameter such as `timeout_seconds` in `inputSchema` does NOT change the platform timeout — only `timeoutMs` on the tool definition does.
- Prefer the **hybrid pattern** over blocking for the whole window: wait synchronously for a short period (60–100 s), and if the job is still running, return its task id and tell the model to query it later with a separate `status`/`check` action. Blocking the full timeout freezes the turn and leaves the user with no output.
- When a call does time out, Finch tells the model the work may still be running in the background and to look up the existing task instead of re-submitting. Make that possible: give every long-running tool a way to list or query the task it just created, and keep the submit path idempotent where you can.

---

## References

- `reference/finch.d.ts` — full API reference and type definitions.
- `reference/README.md` — detailed authoring guide and patterns.
- `reference/tools.md` — Agent tool naming, inputSchema, risk levels, forms, and common mistakes. **Read this before registering any tool.**
- `reference/composer-actions.md` — Composer button manifest fields, runtime providers, menu-item `hoverText`, menus, and debugging rules.
- `reference/icons.md` — built-in icon list, runtime SVG packs, `IconRef` format, and SVG rules. **Read this before setting any `icon` field.**
- `reference/session.md` — owner-scoped Sessions, containers, Space placement, events, and limits. **Read this before using `ctx.sessions`.**
- `reference/collaboration.md` — immutable Artifacts, owner-scoped Scope/Document/Task/Handoff protocols, CAS, leases, idempotency, and Delivery projection. **Read this before using `ctx.artifacts` or `ctx.collaboration`.**
- `reference/mcp.md` — local MCP server setup for on-demand tool loading; protocol-version negotiation and standard request headers (§6), and MCP troubleshooting (§9).
- `reference/oauth.md` — OAuth permissions, provider config, Authorization Code + PKCE, Device Flow, brokered requests, and security boundaries.
- `reference/ui.md` — Toast, dialog, Canvas window, Webview Panel/Bridge, Composer annotations, and native window-level guidance.
- `reference/capabilities.md` — `ctx.capabilities` provide/get for cross-extension collaboration.
- `reference/publish.md` — offline `.fapp` packaging and installation (§3.1), npm publishing, and community listing.
- Use `@finchtoys/minitool-api` in new mini tools; do not point `paths` at a local Finch repo checkout or the user's environment directory.

When you need exact fields, method signatures, examples, or edge cases, read the reference files directly. The §0 pre-flight table tells you which files apply to your feature — read them all before writing code.
