const { JSDOM } = require('jsdom');

describe('SmartStyleCore', () => {
  let dom;
  let document;
  let window;
  let smartStyleCore;
  let styleManager;

  beforeEach(() => {
    dom = new JSDOM(`
      <!DOCTYPE html>
      <html>
        <head><style>
          .card { background: #fff; padding: 16px; }
          .btn { background: #333; color: #fff; padding: 8px 16px; }
          .container { max-width: 1200px; margin: 0 auto; }
          .dark-bg { background: #1a1a1a; }
          .light-bg { background: #f5f5f5; }
        </style></head>
        <body>
          <div class="container">
            <div class="card" id="card1">
              <h2>Title</h2>
              <p>Content text</p>
              <button class="btn">Click me</button>
            </div>
            <div class="card dark-bg" id="card2">
              <span>Dark card text</span>
            </div>
            <div class="card light-bg" id="card3">
              <span>Light card text</span>
            </div>
          </div>
        </body>
      </html>
    `, { runScripts: 'dangerously' });

    document = dom.window.document;
    window = dom.window;
    
    global.document = document;
    global.window = window;
    global.Element = window.Element;
    global.requestAnimationFrame = (cb) => setTimeout(cb, 0);

    class StyleManager {
      constructor() {
        this.originalStyles = new WeakMap();
        this.appliedStyles = new WeakMap();
      }

      separateStyles(styles) {
        const nonCSSProps = ['hoverEffect', 'targetSelection', 'className', 'description', 'action', 'calls'];
        const cssStyles = {};
        const appData = {};
        
        Object.entries(styles || {}).forEach(([key, value]) => {
          if (nonCSSProps.includes(key)) {
            appData[key] = value;
          } else {
            cssStyles[key] = value;
          }
        });
        
        return { cssStyles, appData };
      }

      normalizeValue(property, value) {
        if (value === null || value === undefined) return '';
        const needsPixels = ['width', 'height', 'padding', 'margin', 'borderRadius', 'fontSize', 'gap', 'top', 'left', 'right', 'bottom'];
        if (typeof value === 'number' && needsPixels.some(p => property.toLowerCase().includes(p.toLowerCase()))) {
          return `${value}px`;
        }
        return String(value);
      }

      formatValueForCSS(property, value) {
        return this.normalizeValue(property, value);
      }

      saveOriginalStyle(element, properties = null) {
        if (!element || this.originalStyles.has(element)) return;
        const computed = window.getComputedStyle(element);
        const original = {};
        const propsToSave = properties 
          ? (Array.isArray(properties) ? properties : [properties])
          : ['backgroundColor', 'color', 'borderRadius', 'padding', 'margin', 'fontSize', 
             'boxShadow', 'border', 'width', 'height', 'opacity', 'transform', 'display',
             'justifyContent', 'alignItems', 'gap', 'flexDirection'];
        
        propsToSave.forEach(prop => {
          original[prop] = computed[prop] || '';
        });
        original._inlineStyle = element.getAttribute('style') || '';
        this.originalStyles.set(element, original);
      }

      restoreOriginalStyle(element) {
        const original = this.originalStyles.get(element);
        if (!original) return false;
        element.setAttribute('style', original._inlineStyle || '');
        return true;
      }

      applyStyles(element, styles, options = {}) {
        const { saveOriginal = true, animate = false } = options;
        if (saveOriginal) this.saveOriginalStyle(element);
        
        const formatted = {};
        Object.entries(styles).forEach(([prop, val]) => {
          const formattedValue = this.formatValueForCSS(prop, val);
          element.style[prop] = formattedValue;
          formatted[prop] = formattedValue;
        });
        
        this.appliedStyles.set(element, { raw: styles, formatted });
        return formatted;
      }

      getAppliedStyles(element) {
        return this.appliedStyles.get(element) || null;
      }

      reset() {
        this.originalStyles = new WeakMap();
        this.appliedStyles = new WeakMap();
      }
    }

    styleManager = new StyleManager();
    window.styleManager = styleManager;

    class SmartStyleCore {
      constructor() {
        this.maxTraversalDepth = 5;
      }

      get styleManager() {
        return window.styleManager;
      }

      getElements(selectorOrElement) {
        if (typeof selectorOrElement === 'string') {
          return Array.from(document.querySelectorAll(selectorOrElement));
        }
        if (selectorOrElement instanceof Element) {
          return [selectorOrElement];
        }
        if (Array.isArray(selectorOrElement)) {
          return selectorOrElement;
        }
        return [];
      }

      saveOriginalStyle(element, property = null) {
        if (this.styleManager) {
          this.styleManager.saveOriginalStyle(element, property);
        }
      }

      parseColor(color) {
        if (!color || color === 'transparent') return null;
        const rgbMatch = color.match(/^rgba?\((\d+),\s*(\d+),\s*(\d+)/);
        if (rgbMatch) {
          return { r: parseInt(rgbMatch[1]), g: parseInt(rgbMatch[2]), b: parseInt(rgbMatch[3]) };
        }
        if (color.startsWith('#')) {
          const hex = color.slice(1);
          if (hex.length === 3) {
            return { r: parseInt(hex[0]+hex[0],16), g: parseInt(hex[1]+hex[1],16), b: parseInt(hex[2]+hex[2],16) };
          }
          if (hex.length === 6) {
            return { r: parseInt(hex.slice(0,2),16), g: parseInt(hex.slice(2,4),16), b: parseInt(hex.slice(4,6),16) };
          }
        }
        return null;
      }

      getLuminance(color) {
        if (!color) return 0;
        const { r, g, b } = color;
        const [rs, gs, bs] = [r, g, b].map(c => {
          c = c / 255;
          return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
        });
        return 0.2126 * rs + 0.7152 * gs + 0.0722 * bs;
      }

      getContrastRatio(color1, color2) {
        const l1 = this.getLuminance(color1);
        const l2 = this.getLuminance(color2);
        const lighter = Math.max(l1, l2);
        const darker = Math.min(l1, l2);
        return (lighter + 0.05) / (darker + 0.05);
      }

      isReadable(textColor, bgColor) {
        const contrast = this.getContrastRatio(textColor, bgColor);
        return contrast >= 4.5;
      }

      getBackgroundColor(element) {
        let el = element;
        while (el && el !== document.body) {
          const computed = window.getComputedStyle(el);
          const bg = computed.backgroundColor;
          const parsed = this.parseColor(bg);
          if (parsed && (parsed.r !== 0 || parsed.g !== 0 || parsed.b !== 0 || bg.includes('255'))) {
            return parsed;
          }
          el = el.parentElement;
        }
        return { r: 255, g: 255, b: 255 };
      }

      ensureReadableColor(element, newTextColor) {
        const textParsed = this.parseColor(newTextColor);
        if (!textParsed) return newTextColor;
        const bgColor = this.getBackgroundColor(element);
        if (this.isReadable(textParsed, bgColor)) {
          return newTextColor;
        }
        const bgLuminance = this.getLuminance(bgColor);
        return bgLuminance > 0.5 ? '#1f2937' : '#f3f4f6';
      }

      setBorderRadius(selectorOrElement, value) {
        const elements = this.getElements(selectorOrElement);
        const results = [];
        elements.forEach(el => {
          this.saveOriginalStyle(el);
          el.style.borderRadius = value;
          results.push({ element: el, property: 'borderRadius', value });
        });
        return { success: true, results, message: `Applied borderRadius: ${value} to ${results.length} element(s)` };
      }

      setWidth(selectorOrElement, value) {
        const elements = this.getElements(selectorOrElement);
        const results = [];
        elements.forEach(el => {
          this.saveOriginalStyle(el, 'width');
          const formattedValue = typeof value === 'number' ? `${value}px` : value;
          el.style.width = formattedValue;
          results.push({ element: el, property: 'width', value: formattedValue });
        });
        return { success: true, results };
      }

      setHeight(selectorOrElement, value) {
        const elements = this.getElements(selectorOrElement);
        const results = [];
        elements.forEach(el => {
          this.saveOriginalStyle(el, 'height');
          const formattedValue = typeof value === 'number' ? `${value}px` : value;
          el.style.height = formattedValue;
          results.push({ element: el, property: 'height', value: formattedValue });
        });
        return { success: true, results };
      }

      setBackgroundColor(selectorOrElement, value) {
        const elements = this.getElements(selectorOrElement);
        const results = [];
        elements.forEach(el => {
          this.saveOriginalStyle(el);
          el.style.backgroundColor = value;
          results.push({ element: el, property: 'backgroundColor', value });
        });
        return { success: true, results };
      }

      setTextColor(selectorOrElement, value, forceApply = false) {
        const elements = this.getElements(selectorOrElement);
        const results = [];
        elements.forEach(el => {
          let safeValue = value;
          if (!forceApply) {
            safeValue = this.ensureReadableColor(el, value);
          }
          this.saveOriginalStyle(el);
          el.style.color = safeValue;
          const textChildren = el.querySelectorAll('*');
          textChildren.forEach(child => {
            this.saveOriginalStyle(child);
            child.style.color = safeValue;
          });
          results.push({ element: el, property: 'color', value: safeValue, original: value });
        });
        return { success: true, results };
      }

      setPadding(selectorOrElement, value) {
        const elements = this.getElements(selectorOrElement);
        const results = [];
        elements.forEach(el => {
          this.saveOriginalStyle(el);
          const formattedValue = typeof value === 'number' ? `${value}px` : value;
          el.style.padding = formattedValue;
          results.push({ element: el, property: 'padding', value: formattedValue });
        });
        return { success: true, results };
      }

      setMargin(selectorOrElement, value) {
        const elements = this.getElements(selectorOrElement);
        const results = [];
        elements.forEach(el => {
          this.saveOriginalStyle(el);
          const formattedValue = typeof value === 'number' ? `${value}px` : value;
          el.style.margin = formattedValue;
          results.push({ element: el, property: 'margin', value: formattedValue });
        });
        return { success: true, results };
      }

      setFontSize(selectorOrElement, value) {
        const elements = this.getElements(selectorOrElement);
        const results = [];
        elements.forEach(el => {
          this.saveOriginalStyle(el);
          const formattedValue = typeof value === 'number' ? `${value}px` : value;
          el.style.fontSize = formattedValue;
          const textChildren = el.querySelectorAll('*');
          textChildren.forEach(child => {
            this.saveOriginalStyle(child);
            child.style.fontSize = formattedValue;
          });
          results.push({ element: el, property: 'fontSize', value: formattedValue });
        });
        return { success: true, results };
      }

      setBorder(selectorOrElement, width, style = 'solid', color = '#000000') {
        const elements = this.getElements(selectorOrElement);
        const results = [];
        elements.forEach(el => {
          this.saveOriginalStyle(el);
          const borderValue = `${width} ${style} ${color}`;
          el.style.border = borderValue;
          results.push({ element: el, property: 'border', value: borderValue });
        });
        return { success: true, results };
      }

      setBoxShadow(selectorOrElement, value) {
        const elements = this.getElements(selectorOrElement);
        const results = [];
        const presets = {
          'none': 'none',
          'sm': '0 1px 2px 0 rgba(0, 0, 0, 0.05)',
          'md': '0 4px 6px -1px rgba(0, 0, 0, 0.1), 0 2px 4px -1px rgba(0, 0, 0, 0.06)',
          'lg': '0 10px 15px -3px rgba(0, 0, 0, 0.1), 0 4px 6px -2px rgba(0, 0, 0, 0.05)',
          'xl': '0 20px 25px -5px rgba(0, 0, 0, 0.1), 0 10px 10px -5px rgba(0, 0, 0, 0.04)',
          '2xl': '0 25px 50px -12px rgba(0, 0, 0, 0.25)',
          'inner': 'inset 0 2px 4px 0 rgba(0, 0, 0, 0.06)',
          'glow': '0 0 15px rgba(59, 130, 246, 0.5)'
        };
        const shadowValue = presets[value] || value;
        elements.forEach(el => {
          this.saveOriginalStyle(el);
          el.style.boxShadow = shadowValue;
          results.push({ element: el, property: 'boxShadow', value: shadowValue });
        });
        return { success: true, results };
      }

      setOpacity(selectorOrElement, value) {
        const elements = this.getElements(selectorOrElement);
        const results = [];
        elements.forEach(el => {
          this.saveOriginalStyle(el);
          el.style.opacity = String(value);
          results.push({ element: el, property: 'opacity', value });
        });
        return { success: true, results };
      }

      setTransform(selectorOrElement, value) {
        const elements = this.getElements(selectorOrElement);
        const results = [];
        elements.forEach(el => {
          this.saveOriginalStyle(el);
          el.style.transform = value;
          results.push({ element: el, property: 'transform', value });
        });
        return { success: true, results };
      }

      setFlex(selectorOrElement, options = {}) {
        const elements = this.getElements(selectorOrElement);
        const results = [];
        const { direction, justify, align, wrap, gap } = options;
        elements.forEach(el => {
          this.saveOriginalStyle(el);
          el.style.display = 'flex';
          if (direction) el.style.flexDirection = direction;
          if (justify) el.style.justifyContent = justify;
          if (align) el.style.alignItems = align;
          if (wrap) el.style.flexWrap = wrap;
          if (gap) el.style.gap = typeof gap === 'number' ? `${gap}px` : gap;
          results.push({ element: el, property: 'flex', value: options });
        });
        return { success: true, results };
      }

      setDisplay(selectorOrElement, value) {
        const elements = this.getElements(selectorOrElement);
        const results = [];
        elements.forEach(el => {
          this.saveOriginalStyle(el);
          el.style.display = value;
          results.push({ element: el, property: 'display', value });
        });
        return { success: true, results };
      }

      setJustifyContent(selectorOrElement, value) {
        const elements = this.getElements(selectorOrElement);
        const results = [];
        elements.forEach(el => {
          this.saveOriginalStyle(el);
          const computed = window.getComputedStyle(el);
          if (!['flex', 'grid'].includes(computed.display)) {
            el.style.display = 'flex';
          }
          el.style.justifyContent = value;
          results.push({ element: el, property: 'justifyContent', value });
        });
        return { success: true, results };
      }

      setAlignItems(selectorOrElement, value) {
        const elements = this.getElements(selectorOrElement);
        const results = [];
        elements.forEach(el => {
          this.saveOriginalStyle(el);
          const computed = window.getComputedStyle(el);
          if (!['flex', 'grid'].includes(computed.display)) {
            el.style.display = 'flex';
          }
          el.style.alignItems = value;
          results.push({ element: el, property: 'alignItems', value });
        });
        return { success: true, results };
      }

      setGap(selectorOrElement, value) {
        const elements = this.getElements(selectorOrElement);
        const results = [];
        elements.forEach(el => {
          this.saveOriginalStyle(el);
          const formattedValue = typeof value === 'number' ? `${value}px` : value;
          el.style.gap = formattedValue;
          results.push({ element: el, property: 'gap', value: formattedValue });
        });
        return { success: true, results };
      }

      applyMultipleStyles(selectorOrElement, styles) {
        const elements = this.getElements(selectorOrElement);
        const results = [];
        const { cssStyles } = this.styleManager.separateStyles(styles);
        
        elements.forEach(el => {
          this.saveOriginalStyle(el);
          Object.entries(cssStyles).forEach(([property, value]) => {
            if (value === undefined || value === null || value === '') return;
            el.style[property] = this.styleManager.formatValueForCSS(property, value);
          });
          results.push({ element: el, styles: cssStyles });
        });
        
        return { success: true, results };
      }

      addTransition(selectorOrElement, properties = 'all', duration = '0.3s', easing = 'ease') {
        const elements = this.getElements(selectorOrElement);
        const results = [];
        const transitionValue = `${properties} ${duration} ${easing}`;
        elements.forEach(el => {
          this.saveOriginalStyle(el);
          el.style.transition = transitionValue;
          results.push({ element: el, property: 'transition', value: transitionValue });
        });
        return { success: true, results };
      }

      addHoverEffect(selectorOrElement, hoverStyles, normalStyles = {}) {
        const elements = this.getElements(selectorOrElement);
        const results = [];
        
        elements.forEach(el => {
          this.saveOriginalStyle(el);
          
          Object.entries(normalStyles).forEach(([prop, val]) => {
            el.style[prop] = val;
          });
          
          if (!el.style.transition) {
            el.style.transition = 'all 0.2s ease';
          }
          
          const originalStyles = {};
          Object.keys(hoverStyles).forEach(prop => {
            originalStyles[prop] = el.style[prop] || '';
          });
          
          el._swHoverStyles = hoverStyles;
          el._swOriginalStyles = originalStyles;
          
          el.addEventListener('mouseenter', () => {
            Object.entries(hoverStyles).forEach(([prop, val]) => {
              el.style[prop] = val;
            });
          });
          
          el.addEventListener('mouseleave', () => {
            Object.entries(originalStyles).forEach(([prop, val]) => {
              el.style[prop] = val;
            });
          });
          
          results.push({ element: el, hoverStyles, normalStyles });
        });
        
        return { success: true, results };
      }
    }

    smartStyleCore = new SmartStyleCore();
    window.smartStyleCore = smartStyleCore;
  });

  afterEach(() => {
    dom.window.close();
  });

  describe('setBorderRadius', () => {
    test('should apply border-radius to single element', () => {
      const result = smartStyleCore.setBorderRadius('#card1', '12px');
      expect(result.success).toBe(true);
      expect(result.results.length).toBe(1);
      expect(document.getElementById('card1').style.borderRadius).toBe('12px');
    });

    test('should apply border-radius to multiple elements', () => {
      const result = smartStyleCore.setBorderRadius('.card', '8px');
      expect(result.success).toBe(true);
      expect(result.results.length).toBe(3);
      document.querySelectorAll('.card').forEach(el => {
        expect(el.style.borderRadius).toBe('8px');
      });
    });

    test('should accept element directly', () => {
      const card = document.getElementById('card1');
      const result = smartStyleCore.setBorderRadius(card, '16px');
      expect(result.success).toBe(true);
      expect(card.style.borderRadius).toBe('16px');
    });
  });

  describe('setBoxShadow', () => {
    test('should apply preset shadow "sm"', () => {
      const result = smartStyleCore.setBoxShadow('#card1', 'sm');
      expect(result.success).toBe(true);
      expect(document.getElementById('card1').style.boxShadow).toBe('0 1px 2px 0 rgba(0, 0, 0, 0.05)');
    });

    test('should apply preset shadow "md"', () => {
      smartStyleCore.setBoxShadow('#card1', 'md');
      expect(document.getElementById('card1').style.boxShadow).toContain('0 4px 6px');
    });

    test('should apply preset shadow "lg"', () => {
      smartStyleCore.setBoxShadow('#card1', 'lg');
      expect(document.getElementById('card1').style.boxShadow).toContain('0 10px 15px');
    });

    test('should apply custom shadow value', () => {
      const customShadow = '0 5px 10px rgba(0,0,0,0.2)';
      smartStyleCore.setBoxShadow('#card1', customShadow);
      expect(document.getElementById('card1').style.boxShadow).toBe(customShadow);
    });

    test('should apply "none" shadow', () => {
      smartStyleCore.setBoxShadow('#card1', 'none');
      expect(document.getElementById('card1').style.boxShadow).toBe('none');
    });
  });

  describe('addTransition', () => {
    test('should add default transition', () => {
      const result = smartStyleCore.addTransition('#card1');
      expect(result.success).toBe(true);
      expect(document.getElementById('card1').style.transition).toBe('all 0.3s ease');
    });

    test('should add custom transition', () => {
      smartStyleCore.addTransition('#card1', 'transform', '0.2s', 'ease-out');
      expect(document.getElementById('card1').style.transition).toBe('transform 0.2s ease-out');
    });

    test('should apply to multiple elements', () => {
      smartStyleCore.addTransition('.btn', 'all', '0.15s', 'ease-in-out');
      document.querySelectorAll('.btn').forEach(el => {
        expect(el.style.transition).toBe('all 0.15s ease-in-out');
      });
    });
  });

  describe('addHoverEffect', () => {
    test('should set up hover effect', () => {
      const result = smartStyleCore.addHoverEffect('#card1', {
        transform: 'translateY(-2px)',
        boxShadow: '0 4px 8px rgba(0,0,0,0.1)'
      });
      expect(result.success).toBe(true);
      expect(result.results.length).toBe(1);
      
      const card = document.getElementById('card1');
      expect(card._swHoverStyles).toBeDefined();
      expect(card._swHoverStyles.transform).toBe('translateY(-2px)');
    });

    test('should add transition if not present', () => {
      const card = document.getElementById('card1');
      card.style.transition = '';
      
      smartStyleCore.addHoverEffect(card, { opacity: '0.8' });
      expect(card.style.transition).toBe('all 0.2s ease');
    });

    test('should apply normal styles', () => {
      smartStyleCore.addHoverEffect('#card1', 
        { transform: 'scale(1.02)' },
        { transform: 'scale(1)' }
      );
      expect(document.getElementById('card1').style.transform).toBe('scale(1)');
    });
  });

  describe('setWidth', () => {
    test('should set width with px value', () => {
      smartStyleCore.setWidth('#card1', '500px');
      expect(document.getElementById('card1').style.width).toBe('500px');
    });

    test('should set width with number (adds px)', () => {
      smartStyleCore.setWidth('#card1', 400);
      expect(document.getElementById('card1').style.width).toBe('400px');
    });

    test('should set width with percentage', () => {
      smartStyleCore.setWidth('#card1', '100%');
      expect(document.getElementById('card1').style.width).toBe('100%');
    });
  });

  describe('setHeight', () => {
    test('should set height with px value', () => {
      smartStyleCore.setHeight('#card1', '300px');
      expect(document.getElementById('card1').style.height).toBe('300px');
    });

    test('should set height with number', () => {
      smartStyleCore.setHeight('#card1', 250);
      expect(document.getElementById('card1').style.height).toBe('250px');
    });
  });

  describe('setBackgroundColor', () => {
    test('should set background color', () => {
      smartStyleCore.setBackgroundColor('#card1', '#ff5500');
      const bg = document.getElementById('card1').style.backgroundColor;
      expect(bg === '#ff5500' || bg === 'rgb(255, 85, 0)').toBe(true);
    });

    test('should accept rgb values', () => {
      smartStyleCore.setBackgroundColor('#card1', 'rgb(100, 150, 200)');
      expect(document.getElementById('card1').style.backgroundColor).toBe('rgb(100, 150, 200)');
    });
  });

  describe('setTextColor', () => {
    test('should set text color', () => {
      smartStyleCore.setTextColor('#card1', '#333333');
      const color = document.getElementById('card1').style.color;
      expect(color === '#333333' || color === 'rgb(51, 51, 51)').toBe(true);
    });

    test('should propagate to children', () => {
      smartStyleCore.setTextColor('#card1', '#444444');
      const card = document.getElementById('card1');
      const h2 = card.querySelector('h2');
      const p = card.querySelector('p');
      const expectedColors = ['#444444', 'rgb(68, 68, 68)'];
      expect(expectedColors.includes(h2.style.color)).toBe(true);
      expect(expectedColors.includes(p.style.color)).toBe(true);
    });

    test('should adjust color for readability on dark background', () => {
      const darkCard = document.getElementById('card2');
      darkCard.style.backgroundColor = '#1a1a1a';
      
      const result = smartStyleCore.setTextColor(darkCard, '#000000');
      expect(result.results[0].value).not.toBe('#000000');
    });
  });

  describe('setPadding', () => {
    test('should set padding with string value', () => {
      smartStyleCore.setPadding('#card1', '20px');
      expect(document.getElementById('card1').style.padding).toBe('20px');
    });

    test('should set padding with number', () => {
      smartStyleCore.setPadding('#card1', 24);
      expect(document.getElementById('card1').style.padding).toBe('24px');
    });

    test('should set multi-value padding', () => {
      smartStyleCore.setPadding('#card1', '10px 20px 15px 25px');
      expect(document.getElementById('card1').style.padding).toBe('10px 20px 15px 25px');
    });
  });

  describe('setMargin', () => {
    test('should set margin', () => {
      smartStyleCore.setMargin('#card1', '16px');
      expect(document.getElementById('card1').style.margin).toBe('16px');
    });

    test('should set margin auto', () => {
      smartStyleCore.setMargin('#card1', '0 auto');
      const margin = document.getElementById('card1').style.margin;
      expect(margin === '0 auto' || margin === '0px auto').toBe(true);
    });
  });

  describe('setFontSize', () => {
    test('should set font size', () => {
      smartStyleCore.setFontSize('#card1', '18px');
      expect(document.getElementById('card1').style.fontSize).toBe('18px');
    });

    test('should set font size with number', () => {
      smartStyleCore.setFontSize('#card1', 20);
      expect(document.getElementById('card1').style.fontSize).toBe('20px');
    });
  });

  describe('setBorder', () => {
    test('should set border with all params', () => {
      smartStyleCore.setBorder('#card1', '2px', 'solid', '#3b82f6');
      const border = document.getElementById('card1').style.border;
      expect(border.includes('2px') && border.includes('solid')).toBe(true);
    });

    test('should use default style and color', () => {
      smartStyleCore.setBorder('#card1', '1px');
      const border = document.getElementById('card1').style.border;
      expect(border.includes('1px') && border.includes('solid')).toBe(true);
    });
  });

  describe('setOpacity', () => {
    test('should set opacity', () => {
      smartStyleCore.setOpacity('#card1', 0.8);
      expect(document.getElementById('card1').style.opacity).toBe('0.8');
    });

    test('should set opacity to 0', () => {
      smartStyleCore.setOpacity('#card1', 0);
      expect(document.getElementById('card1').style.opacity).toBe('0');
    });
  });

  describe('setTransform', () => {
    test('should set transform', () => {
      smartStyleCore.setTransform('#card1', 'translateY(-10px)');
      expect(document.getElementById('card1').style.transform).toBe('translateY(-10px)');
    });

    test('should set scale transform', () => {
      smartStyleCore.setTransform('#card1', 'scale(1.1)');
      expect(document.getElementById('card1').style.transform).toBe('scale(1.1)');
    });
  });

  describe('setFlex', () => {
    test('should enable flex display', () => {
      smartStyleCore.setFlex('#card1');
      expect(document.getElementById('card1').style.display).toBe('flex');
    });

    test('should set flex direction', () => {
      smartStyleCore.setFlex('#card1', { direction: 'column' });
      const card = document.getElementById('card1');
      expect(card.style.display).toBe('flex');
      expect(card.style.flexDirection).toBe('column');
    });

    test('should set all flex options', () => {
      smartStyleCore.setFlex('#card1', {
        direction: 'row',
        justify: 'space-between',
        align: 'center',
        wrap: 'wrap',
        gap: 16
      });
      const card = document.getElementById('card1');
      expect(card.style.display).toBe('flex');
      expect(card.style.flexDirection).toBe('row');
      expect(card.style.justifyContent).toBe('space-between');
      expect(card.style.alignItems).toBe('center');
      expect(card.style.flexWrap).toBe('wrap');
      expect(card.style.gap).toBe('16px');
    });
  });

  describe('setDisplay', () => {
    test('should set display property', () => {
      smartStyleCore.setDisplay('#card1', 'none');
      expect(document.getElementById('card1').style.display).toBe('none');
    });

    test('should set display to grid', () => {
      smartStyleCore.setDisplay('#card1', 'grid');
      expect(document.getElementById('card1').style.display).toBe('grid');
    });
  });

  describe('setJustifyContent', () => {
    test('should set justify-content and enable flex', () => {
      const card = document.getElementById('card1');
      card.style.display = 'block';
      smartStyleCore.setJustifyContent(card, 'center');
      expect(card.style.display).toBe('flex');
      expect(card.style.justifyContent).toBe('center');
    });
  });

  describe('setAlignItems', () => {
    test('should set align-items and enable flex', () => {
      const card = document.getElementById('card1');
      card.style.display = 'block';
      smartStyleCore.setAlignItems(card, 'center');
      expect(card.style.display).toBe('flex');
      expect(card.style.alignItems).toBe('center');
    });
  });

  describe('setGap', () => {
    test('should set gap', () => {
      smartStyleCore.setGap('#card1', '20px');
      expect(document.getElementById('card1').style.gap).toBe('20px');
    });

    test('should set gap with number', () => {
      smartStyleCore.setGap('#card1', 24);
      expect(document.getElementById('card1').style.gap).toBe('24px');
    });
  });

  describe('applyMultipleStyles', () => {
    test('should apply multiple styles at once', () => {
      smartStyleCore.applyMultipleStyles('#card1', {
        borderRadius: '12px',
        padding: '20px',
        backgroundColor: '#f0f0f0'
      });
      
      const card = document.getElementById('card1');
      expect(card.style.borderRadius).toBe('12px');
      expect(card.style.padding).toBe('20px');
      const bg = card.style.backgroundColor;
      expect(bg === '#f0f0f0' || bg === 'rgb(240, 240, 240)').toBe(true);
    });

    test('should ignore non-CSS properties', () => {
      const result = smartStyleCore.applyMultipleStyles('#card1', {
        borderRadius: '8px',
        description: 'test',
        action: 'smartStyle'
      });
      
      expect(result.success).toBe(true);
      expect(document.getElementById('card1').style.borderRadius).toBe('8px');
    });
  });

  describe('Color contrast utilities', () => {
    test('parseColor should parse hex colors', () => {
      expect(smartStyleCore.parseColor('#ff0000')).toEqual({ r: 255, g: 0, b: 0 });
      expect(smartStyleCore.parseColor('#00ff00')).toEqual({ r: 0, g: 255, b: 0 });
      expect(smartStyleCore.parseColor('#fff')).toEqual({ r: 255, g: 255, b: 255 });
    });

    test('parseColor should parse rgb colors', () => {
      expect(smartStyleCore.parseColor('rgb(255, 128, 64)')).toEqual({ r: 255, g: 128, b: 64 });
      expect(smartStyleCore.parseColor('rgba(100, 150, 200, 0.5)')).toEqual({ r: 100, g: 150, b: 200 });
    });

    test('isReadable should check contrast ratio', () => {
      const white = { r: 255, g: 255, b: 255 };
      const black = { r: 0, g: 0, b: 0 };
      const gray = { r: 128, g: 128, b: 128 };
      
      expect(smartStyleCore.isReadable(black, white)).toBe(true);
      expect(smartStyleCore.isReadable(white, black)).toBe(true);
      expect(smartStyleCore.isReadable(gray, gray)).toBe(false);
    });

    test('ensureReadableColor should adjust unreadable colors', () => {
      const lightCard = document.getElementById('card3');
      lightCard.style.backgroundColor = '#f5f5f5';
      
      const adjusted = smartStyleCore.ensureReadableColor(lightCard, '#ffffff');
      expect(adjusted).toBe('#1f2937');
    });
  });

  describe('StyleManager integration', () => {
    test('should save original styles', () => {
      const card = document.getElementById('card1');
      smartStyleCore.setBorderRadius(card, '20px');
      
      expect(styleManager.originalStyles.has(card)).toBe(true);
    });

    test('should restore original styles', () => {
      const card = document.getElementById('card1');
      const originalBorderRadius = card.style.borderRadius;
      
      smartStyleCore.setBorderRadius(card, '20px');
      styleManager.restoreOriginalStyle(card);
      
      expect(card.style.borderRadius).toBe(originalBorderRadius);
    });
  });

  describe('Element selection', () => {
    test('should handle CSS selector string', () => {
      const result = smartStyleCore.setBorderRadius('.card', '5px');
      expect(result.results.length).toBe(3);
    });

    test('should handle single element', () => {
      const card = document.getElementById('card1');
      const result = smartStyleCore.setBorderRadius(card, '5px');
      expect(result.results.length).toBe(1);
    });

    test('should handle array of elements', () => {
      const cards = Array.from(document.querySelectorAll('.card'));
      const result = smartStyleCore.setBorderRadius(cards, '5px');
      expect(result.results.length).toBe(3);
    });

    test('should return empty results for non-existent selector', () => {
      const result = smartStyleCore.setBorderRadius('.non-existent', '5px');
      expect(result.results.length).toBe(0);
    });
  });
});
