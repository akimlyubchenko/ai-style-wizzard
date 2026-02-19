# AI Style Wizard

Chrome extension for visual CSS editing and AI-powered style changes on any webpage. Edit styles manually or describe what you want in natural language; the AI returns a structured contract that the extension executes on the page.

---

## Product overview

- **Popup**: Quick presets (button color, text, spacing, dark mode), color picker, toggle inline vs CSS classes, and a short AI prompt field. Uses a simple AI response format (selector + styles).
- **Side panel**: Element picker (select DOM nodes), manual style controls (colors, radius, shadow, alignment, hover), **AI Assistant** with full page context and selections. AI returns a **smartStyle** contract: a list of method calls that run in the page via the content script.
- **Content script**: Injects **SmartStyleCore** — a small DOM API (setBackgroundColor, setBorderRadius, setBoxShadow, addHoverEffect, setTextColor, setPadding, setMargin, setFontSize, setBorder, setFlex, etc.). The AI is instructed to respond with JSON that maps to these methods; the extension sends that JSON to the tab, and the content script executes the calls and applies styles (inline or via a style sheet).

So: **AI returns a contract (JSON) → extension passes it to the page → SmartStyleCore runs the methods → styles update.**

---

## Existing features

### Popup (toolbar icon)
- **API Key** field at top (saved in `chrome.storage`, shared with side panel).
- **Mode**: Inline styles vs CSS classes (toggle).
- **Quick actions** (slider): Button colors, Text enhance, Spacing fix, Dark mode. Each has a fixed selector and style set; you pick a color for the button scenario.
- **Color picker** + hex input for the selected action.
- **AI prompt** textarea + send: no page context, simple JSON response (selector + styles + optional className/description).
- **Apply** / **Reset**: Apply current preset to active tab or reset injected styles.

### Side panel (Side Panel API)
- **API Key** field (same storage as popup).
- **Element picker**: “Select Element” enters selection mode on the page; you click a node, it’s added to a list of **selections** (with tag, selector, optional styles). Selections can be toggled (show/hide highlight), removed, or chosen as “active” for manual editing and for AI (e.g. “change this @1”).
- **Manual style controls** (when a selection is active): Background color, text color, border radius, font size, shadow preset, horizontal/vertical alignment, hover effect. Changes apply live to the selected element(s).
- **DOM depth**: Slider to move “selection” to parent or children (same selector, different level).
- **AI Assistant**: Textarea + send. Request is sent with **page context**: URL, title, list of selections (@1, @2… with ids and selectors), and design patterns (colors, borderRadius, padding, fontSize, fontFamily) scraped from the page. AI is prompted to answer with a **smartStyle** contract (see below).
- **History**: Revisions (undo/redo) for style changes; prompts/responses stored per domain.
- **Export**: Modal with tabs (CSS, HTML, etc.), copy to clipboard and download.

### Content script (injected into the page)
- **SmartStyleCore** instance on `window`: methods like `setBackgroundColor(selector, color)`, `setTextColor`, `setBorderRadius`, `setBoxShadow(selector, sm|md|lg)`, `addHoverEffect(selector, styles)`, plus `setPadding`, `setMargin`, `setFontSize`, `setBorder`, `setFlex`, `setDisplay`, `setJustifyContent`, `setAlignItems`, `setGap`, `setOpacity`, `setTransform`, `addTransition`, etc. Accepts CSS selector or element reference.
- **StyleManager**: Tracks original/applied styles, supports reset.
- **Message handlers**: `SMART_STYLE_CALL` (single method), `SMART_STYLE_BATCH` (array of `{ method, args }`), `ANALYZE_ELEMENT`, apply/reset by selection.

### Background
- **AI provider**: Anthropic (Claude) or OpenAI; API key from storage. Builds system prompt with **smartStyle** rules and example; with context, adds selection hints (e.g. @N → `.sw-selected-element[data-sw-selection-id='N']`).
- **Messages**: `AI_REQUEST` (popup, no context), `AI_REQUEST_WITH_CONTEXT` (side panel, with page context and selections).

---

## AI response contract (smartStyle)

When the side panel sends a request with context, the backend prompts the AI to respond **only** with JSON. The expected shape is:

```json
{
  "action": "smartStyle",
  "calls": [
    { "method": "setBackgroundColor", "args": ["button,[role='button'],a[class*='btn']", "#1a4d3a"] },
    { "method": "setBorderRadius", "args": ["button,[role='button'],a[class*='btn']", "12"] },
    { "method": "setBoxShadow", "args": ["button,[role='button'],a[class*='btn']", "md"] },
    { "method": "addHoverEffect", "args": ["button,[role='button'],a[class*='btn']", { "backgroundColor": "#0f3026" }] }
  ],
  "description": "Styled all buttons with elegant dark green background, rounded corners, shadows, and darker green hover effect"
}
```

- **action** `"smartStyle"`: the side panel runs each item in **calls** via the content script (SmartStyleCore).
- **calls**: array of `{ "method": "<SmartStyleCore method name>", "args": [ ... ] }`. First argument is usually a CSS selector (or selection ref); the rest are method-specific (e.g. color string, px value, preset name, or object for hover styles).
- **description**: short human-readable summary (optional, for history/UI).

Other response formats the code can handle: `applyCSS` (selector + styles object), `useTools` (map of style properties for the current selection), `createElement`. The main, documented contract for the AI is **smartStyle** + **calls**.

---

## Tech stack

- **Extension**: Manifest V3, vanilla JS (popup, side panel, background, content script). Side panel uses Tagify for the prompt input.
- **Storage**: `chrome.storage.local` for API key (apiSettings), selections per domain, revisions, prompts history.
- **AI**: Direct browser fetch to Anthropic / OpenAI; no backend. System prompt defines the smartStyle contract and available methods.

---

## Install (development)

1. Open `chrome://extensions/`.
2. Enable “Developer mode”.
3. Click “Load unpacked” and select the project folder (`ai-style-wizzard`).
4. Use the extension icon for the popup; open the side panel from the toolbar or menu.

---

## Summary

| Area        | Role |
|------------|------|
| **Popup**  | Quick presets, one-shot AI (simple JSON), API key, inline/classes. |
| **Side panel** | Element picker, selections, manual controls, AI with full context, history, export. |
| **Content** | SmartStyleCore (DOM style API), executes `smartStyle` calls from AI. |
| **Background** | AI API calls, builds prompt with smartStyle contract and selection hints. |

The “contract” is: **AI returns a list of SmartStyleCore method calls (smartStyle); the extension injects that into the page and runs it.**
