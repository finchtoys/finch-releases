# Finch Agent

[简体中文](README.zh-CN.md) · **English**

**Finch Agent is a lightweight, easy-to-use desktop AI agent for macOS, Windows,
and Linux.**

You work with it in natural language. It reads and processes local files you
authorize, remembers context across sessions, and extends through mini tools,
skills, and MCP integrations.

[Download](https://finchwork.app/en/downloads) ·
[Docs](https://finchwork.app/en/docs) ·
[Changelog](https://finchwork.app/en/changelog) ·
[finchwork.app](https://finchwork.app/)

![home](https://raw.githubusercontent.com/finchtoys/finch-releases/main/home.webp)

| | |
|---|---|
| Platforms | macOS (Apple Silicon and Intel), Windows 10, Windows 11, Linux (x86_64 — deb, rpm, AppImage) |
| Price | The desktop app is free, permanently. Cloud services and model tokens are billed separately. |
| Models | 13+ cloud model providers, plus local models — you supply your own API key |
| Extensibility | Mini tools, skills, MCP servers |
| Interface languages | Simplified Chinese, English |

## About this repository

This repository is the public release hub for Finch Agent. It hosts Finch release
assets, official extension source code, and the community registries used by the
Finch app and community website.

The repository contains:

- **GitHub Releases** — public Finch desktop app releases and downloadable assets.
- **`extensions/`** — source code for official Finch extensions.
- **`community/`** — recommended community extension and skill registries.
- **`skills/`** — Finch skill configuration and documentation.
- **`docs/`** — Finch user and developer documentation.

> Finch extensions are also called mini tools. In Finch documentation, use **extension** as the unified term.

## Mini tool publishing checklist

Before publishing an extension to npm, run:

```bash
npm run typecheck
npx @finchtoys/minitools doctor .
npm run build
```

Then verify that:

- `package.json#version` is bumped using SemVer and `finch.id` is stable.
- The npm package includes `dist/`, required assets, `README.md`, and `package.json` only; exclude `src/`, tests, build configuration, and every `.env` file.
- `prepublishOnly` runs the build, and `@finchtoys/minitool-api` is a types-only `devDependency`.
- The package is published successfully and can be installed with `npx @finchtoys/minitools add <package>`.
- Community submissions include a published `icon.png` at the package root (PNG, 128–300 px).

See the [complete mini tool publishing guide](skills/finch-mini-tool-creator/reference/publish.md) for package layout, npm release, community listing, and maintenance requirements.

## Build the UI with Finch UI

A mini tool panel is a plain web page, so by default it looks nothing like Finch.
**[finchtoys/finch-ui](https://github.com/finchtoys/finch-ui)** is the component library extracted from the
Finch app itself. Panels built with it look like part of Finch and follow the user's light/dark theme and
custom skins automatically.

```bash
npm i @finchtoys/ui react react-dom lucide-react   # React
npm i vue @finchtoys/ui @finchtoys/ui-vue         # Vue 3
```

Both frameworks ship the same visuals: `@finchtoys/ui` (React, 44 components) and `@finchtoys/ui-vue`
(Vue 3, 40 components) share one precompiled stylesheet, and neither requires you to install Tailwind.

- **See the components first.** Install the **Finch UI Lab** preview mini tool to browse every component
  state in a real webview, with live theme switching and a React/Vue toggle:
  `npx @finchtoys/minitools add @finchtoys/finch-ui-lab`. Without Node, download the `.fapp` from that
  repository's [Releases](https://github.com/finchtoys/finch-ui/releases) and drag it into the Finch window.
- **Working with an AI agent?** The repository ships a skill that carries component selection rules and the
  known pitfalls of both frameworks: `npx @finchtoys/skills add finchtoys/finch-ui --skill finch-ui`.

## Submit your mini tool

Want to make your extension discoverable in Finch? Publish it, then request a listing — the community registry (`community/mini-tools.json` and `community/mini-tools.zh-CN.json`) is maintained by the Finch team, so please **do not open a Pull Request editing these files directly**.

1. Publish the extension to npm, or make its GitHub repository publicly downloadable.
2. Make sure it meets the [publishing checklist](#mini-tool-publishing-checklist) above, including a valid `icon.png`.
3. [Open an Issue](https://github.com/finchtoys/finch-releases/issues/new) with the `minitool` label, following the format of [issue #22](https://github.com/finchtoys/finch-releases/issues/22), and include:
   - npm package name (or GitHub `repo`)
   - `finch.id` (the extension identifier)
   - current `version`
   - a short English description (and Chinese translation if available)
   - confirmation that `icon.png` is included and meets the size requirement
   - declared permissions (`filesystem`, `network`, `shell`, etc.)
   - a suggested category from the list below

The Finch team will review the request and add the entry to `mini-tools.json` / `mini-tools.zh-CN.json` on your behalf.

Available categories are published with the registry in [`community/categories.json`](community/categories.json): that file defines which categories exist, the order they appear in, and their labels for every supported language. Pick an id from it. If none of them fits your extension, say so in the issue — a category is a registry change, not an app release.

## How community mini tools are pulled

Finch does not bundle every community extension into the app. Instead, it pulls the recommended registry at runtime:

```text
finchtoys/finch-releases
  └── community/mini-tools.json
  └── community/mini-tools.zh-CN.json
  └── community/categories.json
            ↓
Finch Toolbox
```

- `mini-tools.json` is the English source registry and contains complete extension metadata.
- `mini-tools.zh-CN.json` provides Chinese `name` and `description` overrides matched by `id`.
- `categories.json` declares the category list and its multilingual labels, so categories can change without shipping a new app version.
- When an override is unavailable, Finch falls back to the English metadata.
- Both catalogs stay plain arrays and category metadata lives in its own file, so app versions released before `categories.json` existed keep parsing them unchanged.
- Registry updates are published through `community.finchwork.app`; they usually appear within 1–2 minutes of being merged (occasionally a few minutes, since the Worker's cache sits on top of GitHub raw's 5-minute cache), with no Worker redeploy needed.
- Selecting an extension in Finch directs installation through its published npm package or public source.

## Join the community

Finch has a WeChat user group, **Finch 与她的小伙伴 2 群** (group 1 is full) — a
Chinese-language space for questions, mini tool ideas, and bug reports. Scan the
code with WeChat to join.

<div align="center">
  <img src="https://raw.githubusercontent.com/finchtoys/finch-releases/main/wechat-group.webp" alt="WeChat group QR code for Finch 与她的小伙伴 2 群" width="240" />
</div>

WeChat group invitations expire after 7 days. If the code above has gone stale,
[open an issue](https://github.com/finchtoys/finch-releases/issues) and we will
refresh it.
