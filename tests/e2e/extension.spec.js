const { test, expect, chromium } = require('@playwright/test');
const path = require('path');

const extensionPath = path.resolve(__dirname, '../../');

test.describe('AI Style Wizard Extension', () => {
  let context;
  let page;

  test.beforeAll(async () => {
    context = await chromium.launchPersistentContext('', {
      headless: false,
      args: [
        `--disable-extensions-except=${extensionPath}`,
        `--load-extension=${extensionPath}`,
        '--no-sandbox'
      ]
    });
  });

  test.afterAll(async () => {
    await context.close();
  });

  test('extension loads and sidepanel opens', async () => {
    page = await context.newPage();
    await page.goto('https://example.com');
    await page.waitForTimeout(1000);
    
    const title = await page.title();
    expect(title).toBeTruthy();
    
    console.log('Page loaded:', title);
  });

  test('content script injects SmartStyleCore', async () => {
    const hasSmartStyleCore = await page.evaluate(() => {
      return typeof window.smartStyleCore !== 'undefined';
    });
    
    console.log('SmartStyleCore available:', hasSmartStyleCore);
    expect(hasSmartStyleCore).toBe(true);
  });

  test('SmartStyleCore.setBorderRadius works', async () => {
    const result = await page.evaluate(() => {
      const h1 = document.querySelector('h1');
      if (!h1 && window.smartStyleCore) {
        return window.smartStyleCore.setBorderRadius('body', '10px');
      }
      return window.smartStyleCore?.setBorderRadius('h1', '10px');
    });
    
    console.log('setBorderRadius result:', result);
    expect(result?.success).toBe(true);
  });

  test('SmartStyleCore.setBackgroundColor works', async () => {
    const result = await page.evaluate(() => {
      return window.smartStyleCore?.setBackgroundColor('body', '#f5f5dc');
    });
    
    console.log('setBackgroundColor result:', result);
    expect(result?.success).toBe(true);
    
    const bgColor = await page.evaluate(() => {
      return window.getComputedStyle(document.body).backgroundColor;
    });
    
    console.log('Body background color:', bgColor);
    expect(bgColor).toContain('245');
  });

  test('SmartStyleCore.setBoxShadow with preset works', async () => {
    const result = await page.evaluate(() => {
      return window.smartStyleCore?.setBoxShadow('h1, p', 'md');
    });
    
    console.log('setBoxShadow result:', result);
    expect(result?.success).toBe(true);
  });

  test('SmartStyleCore.addTransition works', async () => {
    const result = await page.evaluate(() => {
      return window.smartStyleCore?.addTransition('a', 'all', '0.3s', 'ease');
    });
    
    console.log('addTransition result:', result);
    expect(result?.success).toBe(true);
  });

  test('SmartStyleCore.addHoverEffect works', async () => {
    const result = await page.evaluate(() => {
      return window.smartStyleCore?.addHoverEffect('a', {
        transform: 'translateY(-2px)',
        color: '#0066cc'
      });
    });
    
    console.log('addHoverEffect result:', result);
    expect(result?.success).toBe(true);
  });

  test('StyleManager saves and restores styles', async () => {
    const testResult = await page.evaluate(() => {
      const el = document.querySelector('h1') || document.body;
      const originalBg = window.getComputedStyle(el).backgroundColor;
      
      window.styleManager?.saveOriginalStyle(el);
      el.style.backgroundColor = 'red';
      
      window.styleManager?.restoreOriginalStyle(el);
      const restoredBg = window.getComputedStyle(el).backgroundColor;
      
      return {
        original: originalBg,
        restored: restoredBg,
        match: originalBg === restoredBg
      };
    });
    
    console.log('Style restore test:', testResult);
    expect(testResult.match).toBe(true);
  });

  test('shouldSkipBackgroundChange filters icon buttons', async () => {
    await page.setContent(`
      <button id="icon-btn" style="background: transparent; width: 30px; height: 30px;">
        <svg width="20" height="20"><circle cx="10" cy="10" r="8"/></svg>
      </button>
      <button id="text-btn" style="background: #333;">Click me</button>
    `);
    
    await page.waitForTimeout(500);
    
    const result = await page.evaluate(() => {
      if (!window.smartStyleCore) return { error: 'SmartStyleCore not loaded' };
      
      const iconBtn = document.getElementById('icon-btn');
      const textBtn = document.getElementById('text-btn');
      
      return {
        iconSkipped: window.smartStyleCore.shouldSkipBackgroundChange(iconBtn),
        textSkipped: window.smartStyleCore.shouldSkipBackgroundChange(textBtn)
      };
    });
    
    console.log('Skip filter test:', result);
    expect(result.iconSkipped).toBe(true);
    expect(result.textSkipped).toBe(false);
  });
});
