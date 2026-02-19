# Project Context

> Copy this file to the root of your frontend repository and fill in the details.
> The AI agents read this file as their onboarding document.

## What this project is

Chrome extension (Manifest V3) for visual CSS editing and AI-powered style changes on any webpage. Users edit styles manually (popup presets or side-panel element picker + controls) or describe changes in natural language; the AI returns a **smartStyle** JSON contract (list of SmartStyleCore method calls); the content script executes them on the page. No backend — AI calls go directly from the extension to Anthropic/OpenAI.

## Stack

- Runtime: Chrome Extension Manifest V3
- UI: Vanilla JS (no React/Vue), HTML + CSS
- Side panel prompt input: Tagify (@yaireo/tagify)
- Storage: chrome.storage.local (API key, selections per domain, revisions, prompts history)
- AI: fetch() to Anthropic (Claude) or OpenAI; API key stored in extension, not env
- Testing: Jest (unit, jsdom), Playwright (e2e in tests/e2e/)

## Architecture

- `manifest.json` — extension config, permissions, background script, popup, side_panel, content_scripts
- `background.js` — service worker: handles AI_REQUEST / AI_REQUEST_WITH_CONTEXT, builds system prompt with smartStyle contract, calls Anthropic/OpenAI, returns parsed JSON
- `popup/` — toolbar popup: popup.html, popup.js, popup.css. Quick presets (button color, text, spacing, dark mode), color picker, inline vs CSS classes toggle, simple AI prompt (no page context)
- `sidepanel/` — side panel: sidepanel.html, sidepanel.js, sidepanel.css, libs/tagify.*. Element picker, selections list, manual style controls, AI Assistant with full page context and selections, history (revisions), export modal
- `content/` — injected into every tab: content.js (SmartStyleCore + StyleManager + message handlers), content.css. SmartStyleCore exposes methods (setBackgroundColor, setBorderRadius, setBoxShadow, addHoverEffect, setTextColor, setPadding, setMargin, setFontSize, setBorder, setFlex, etc.); handles SMART_STYLE_CALL, SMART_STYLE_BATCH, ANALYZE_ELEMENT
- `icons/` — extension icons (16, 48, 128)
- `tests/` — Jest unit tests (e.g. smartStyleCore.test.js), tests/e2e/ — Playwright e2e

## Conventions

- No framework: plain JS classes and DOM APIs; popup and side panel each have one main class (StyleWizard, StyleWizardPanel)
- API key: user enters in popup or side panel, stored in chrome.storage.local under apiSettings; never commit or hardcode
- AI contract: when side panel sends context, background builds a system prompt that restricts the model to JSON with action "smartStyle" and "calls" array of { method, args }; content script only executes methods that exist on SmartStyleCore
- Message flow: popup/sidepanel → chrome.runtime.sendMessage → background (AI) or chrome.tabs.sendMessage → content (SmartStyleCore); responses are async, use sendResponse / Promises
- Selectors for selections: active selection is referenced in AI as @N, resolved to .sw-selected-element[data-sw-selection-id="N"] in the page

## What NOT to touch

- `background.js` — AI provider logic and prompt building; change only when adding a new AI response shape or provider
- `content/content.js` — SmartStyleCore method signatures; AI prompt and tests depend on them; add new methods if needed but keep args consistent with prompt
- `manifest.json` — permissions and host_permissions; required for scripting and AI APIs
- `sidepanel/libs/` — Tagify vendor files; do not edit
- `node_modules/` — dependencies

## AI response contract (smartStyle)

Expected JSON from AI when side panel sends a request with context:

```json
{
  "action": "smartStyle",
  "calls": [
    { "method": "setBackgroundColor", "args": ["button,[role='button'],a[class*='btn']", "#1a4d3a"] },
    { "method": "setBorderRadius", "args": ["button,[role='button'],a[class*='btn']", "12"] },
    { "method": "setBoxShadow", "args": ["button,[role='button'],a[class*='btn']", "md"] },
    { "method": "addHoverEffect", "args": ["...", { "backgroundColor": "#0f3026" }] }
  ],
  "description": "Short summary for history/UI"
}
```

- `action` "smartStyle": side panel runs each item in `calls` via content script (SmartStyleCore).
- `calls`: array of { "method": "<SmartStyleCore method name>", "args": [ ... ] }. First arg is usually a CSS selector (or selection ref like @1).
- Other supported shapes: applyCSS (selector + styles), useTools (property map for current selection), createElement. Primary contract is smartStyle + calls.

## Testing expectations

- SmartStyleCore and style helpers: unit tests in tests/ (Jest, jsdom); no real DOM required for pure style logic
- E2E: Playwright in tests/e2e/; load unpacked extension and test on a real page; use test scripts that trigger messaging and SmartStyleCore execution
- Do not call real AI APIs in tests; mock chrome.runtime.sendMessage / fetch where AI is invoked

## Environment variables

- None required for the extension. API key is stored at runtime in chrome.storage.local (apiSettings.apiKey), set by the user in the UI.
