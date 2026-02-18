# AI Style Wizard - Project Overview

## 🎯 Идея проекта

Chrome/Browser extension с AI-powered предложениями для дизайна и манипуляции HTML + CSS/LESS/SASS с возможностью экспорта в Angular/React/Vue формат.

---

## 📋 Ключевые фичи

### MVP (текущая версия)
- [x] Изменение background color кнопок
- [x] Тумблер: inline styles vs CSS classes
- [x] Слайдер с 4 сценариями
- [x] Цветовой пикер
- [x] Reset функционал

### Phase 2 - Core Features
- [ ] AI анализ текущей страницы
- [ ] Генерация предложений по улучшению дизайна
- [ ] DevTools интеграция (panel)
- [ ] Селектор элементов на странице (element picker)
- [ ] История изменений (undo/redo)

### Phase 3 - Export & Integration
- [ ] Экспорт в React компоненты
- [ ] Экспорт в Vue компоненты
- [ ] Экспорт в Angular компоненты
- [ ] Поддержка LESS/SASS синтаксиса
- [ ] Copy to clipboard в разных форматах

### Phase 4 - IDE Integration
- [ ] VS Code extension
- [ ] Cursor IDE extension
- [ ] MCP server для встроенного браузера
- [ ] Синхронизация с проектом

---

## 🎨 UX/UI Важные моменты

### Слайдер сценариев
```
[◀] [●○○○] [▶]
┌─────────────────────┐
│  🎨 Button Colors   │ ← активный
│  Change all button  │
│  backgrounds        │
└─────────────────────┘
```
- Анимированные переходы между сценариями
- Визуальный preview изменений
- Keyboard navigation (←→)

### Тумблер Inline/Classes
```
┌─────────────────────────────────┐
│ Inline Styles  [●━━━○] Classes  │
└─────────────────────────────────┘
```
- Smooth анимация переключения
- Visual feedback при изменении

### Live Preview
- Изменения применяются в реальном времени
- Красивая анимация перехода стилей
- Highlight изменённых элементов

---

## 🏆 Конкуренты

### 1. VisBug (Chrome Extension)
**URL:** https://visbug.web.app/
**Что делает:** Визуальный редактор для инспекции и изменения стилей
**Плюсы:**
- Open source
- Интуитивный UI
- Keyboard shortcuts

**Минусы:**
- Нет AI
- Нет экспорта в фреймворки
- Только визуальные изменения

### 2. CSS Scan
**URL:** https://getcssscan.com/
**Что делает:** Копирование CSS стилей с любого элемента
**Плюсы:**
- Быстрый copy CSS
- Box shadows коллекция

**Минусы:**
- Платный ($39)
- Только копирование, не редактирование
- Нет AI

### 3. Stylus / Stylish
**URL:** https://add0n.com/stylus.html
**Что делает:** Применение кастомных CSS к сайтам
**Плюсы:**
- Бесплатный
- Community styles
- Persistence

**Минусы:**
- Для пользователей, не дизайнеров
- Ручное написание CSS
- Нет AI suggestions

### 4. Wappalyzer + Similar
**Что делают:** Определение технологий на сайте
**Конкурент по:** анализу страницы

### 5. Figma to Code plugins
**Что делают:** Конвертация Figma в код
**Конкурент по:** генерации компонентов

### 6. AI Design Tools (Framer AI, v0.dev)
**URL:** v0.dev, framer.com/ai
**Что делают:** AI генерация UI
**Плюсы:**
- Мощный AI
- Красивые результаты

**Минусы:**
- Не работают с существующими сайтами
- Генерация с нуля, не улучшение

---

## 💡 Наши преимущества (USP)

1. **AI-powered suggestions** - автоматические предложения по улучшению
2. **Framework export** - экспорт в Angular/React/Vue
3. **DevTools integration** - работа прямо в инструментах разработчика
4. **Inline ↔ Classes toggle** - гибкость в применении стилей
5. **Live preview** - мгновенный предпросмотр
6. **IDE integration** - работа прямо из редактора

---

## ⚠️ Важные технические моменты

### Security
- Content Security Policy (CSP) на сайтах может блокировать inline styles
- Нужен fallback на classes при CSP restrictions
- Permissions: `activeTab`, `scripting`, `storage`

### Performance
- Не применять стили к тысячам элементов сразу
- Throttling/debouncing для live preview
- Efficient DOM queries

### Cross-browser
- Chrome первый (Manifest V3)
- Firefox (Manifest V2 compatible)
- Edge (Chromium-based)
- Safari (WebExtensions API)

### AI Integration
```
┌─────────────────────────────────────┐
│         Frontend (Extension)         │
└──────────────┬──────────────────────┘
               │ API calls
               ▼
┌─────────────────────────────────────┐
│         Backend API Server           │
│   (Node.js / Python FastAPI)         │
└──────────────┬──────────────────────┘
               │
               ▼
┌─────────────────────────────────────┐
│    AI Service (OpenAI / Claude)      │
└─────────────────────────────────────┘
```

### DevTools Integration
- Создание custom DevTools panel
- Communication через `chrome.devtools.inspectedWindow`
- Sidebar для quick actions

---

## 📊 Monetization Ideas

1. **Freemium**
   - Free: Basic style changes, limited scenarios
   - Pro: AI suggestions, framework export, unlimited

2. **Credits system**
   - AI suggestions cost credits
   - Monthly/annual subscriptions

3. **Team plans**
   - Shared style presets
   - Design system sync

---

## 🛠 Tech Stack

### Extension
- Vanilla JS (no frameworks для минимального size)
- CSS Custom Properties для theming
- Chrome Extension Manifest V3

### Backend (Phase 2+)
- Node.js + Express или Python + FastAPI
- OpenAI API / Claude API
- Redis для caching

### IDE Extension (Phase 4)
- VS Code Extension API
- MCP (Model Context Protocol)
- WebSocket для real-time sync

---

## 📅 Roadmap

**Q1 2026:**
- MVP release
- Chrome Web Store публикация
- User feedback collection

**Q2 2026:**
- AI integration
- DevTools panel
- Element picker

**Q3 2026:**
- Framework export (React, Vue, Angular)
- LESS/SASS support
- Firefox version

**Q4 2026:**
- VS Code extension
- Team features
- Design system sync

---

## 🚀 Installation (Development)

1. Открой `chrome://extensions/`
2. Включи "Developer mode"
3. Нажми "Load unpacked"
4. Выбери папку `ai-style-extension`
5. Extension готов к использованию!

---

## 📝 Testing

1. Открой любую страницу с кнопками (например, GitHub)
2. Кликни на иконку extension
3. Выбери цвет
4. Нажми "Apply Changes"
5. Все кнопки изменят цвет!
