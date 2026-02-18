if (!window.styleWizardSelector) {
  console.log('AI Style Wizard content script loaded');

  const debounce = (fn, ms) => {
    let timer;
    return (...args) => {
      clearTimeout(timer);
      timer = setTimeout(() => fn(...args), ms);
    };
  };

  const throttle = (fn, ms) => {
    let lastCall = 0;
    return (...args) => {
      const now = Date.now();
      if (now - lastCall >= ms) {
        lastCall = now;
        fn(...args);
      }
    };
  };

  const getComputedStyles = (element) => {
    const computed = window.getComputedStyle(element);
    return {
      backgroundColor: computed.backgroundColor,
      color: computed.color,
      borderRadius: computed.borderRadius,
      padding: computed.padding,
      fontSize: computed.fontSize,
      fontWeight: computed.fontWeight,
      border: computed.border,
      boxShadow: computed.boxShadow,
      margin: computed.margin,
      width: computed.width,
      height: computed.height
    };
  };

  const rgbToHex = (rgb) => {
    if (!rgb || rgb === 'transparent' || rgb === 'rgba(0, 0, 0, 0)') {
      return null;
    }
    const match = rgb.match(/^rgba?\((\d+),\s*(\d+),\s*(\d+)/);
    if (!match) return rgb;
    const hex = (x) => ('0' + parseInt(x).toString(16)).slice(-2);
    return '#' + hex(match[1]) + hex(match[2]) + hex(match[3]);
  };

  const parsePixelValue = (val) => {
    if (!val) return 0;
    const num = parseFloat(val);
    return isNaN(num) ? 0 : Math.round(num);
  };

  class StyleManager {
    constructor() {
      this.originalStyles = new WeakMap();
      this.appliedStyles = new WeakMap();
      this.styleSheets = new Map();
      
      this.cssProperties = new Set([
        'backgroundColor', 'color', 'borderRadius', 'border', 'borderWidth',
        'borderStyle', 'borderColor', 'padding', 'paddingTop', 'paddingRight',
        'paddingBottom', 'paddingLeft', 'margin', 'marginTop', 'marginRight',
        'marginBottom', 'marginLeft', 'fontSize', 'fontWeight', 'fontFamily',
        'lineHeight', 'textAlign', 'width', 'height', 'minWidth', 'minHeight',
        'maxWidth', 'maxHeight', 'display', 'flexDirection', 'justifyContent',
        'alignItems', 'flexWrap', 'gap', 'position', 'top', 'right', 'bottom',
        'left', 'zIndex', 'overflow', 'opacity', 'transform', 'transition',
        'boxShadow', 'textShadow', 'filter', 'backdropFilter', 'cursor',
        'outline', 'outlineOffset', 'visibility', 'pointerEvents'
      ]);
      
      this.pixelProperties = new Set([
        'borderRadius', 'padding', 'paddingTop', 'paddingRight', 'paddingBottom',
        'paddingLeft', 'margin', 'marginTop', 'marginRight', 'marginBottom',
        'marginLeft', 'fontSize', 'lineHeight', 'width', 'height', 'minWidth',
        'minHeight', 'maxWidth', 'maxHeight', 'gap', 'top', 'right', 'bottom',
        'left', 'borderWidth', 'outlineOffset'
      ]);
      
      this.appProperties = new Set([
        'hoverEffect', 'targetSelection', 'className', 'description'
      ]);
    }

    isCSSProperty(property) {
      return this.cssProperties.has(property);
    }

    isPixelProperty(property) {
      return this.pixelProperties.has(property);
    }

    normalizeValue(property, value) {
      if (value === null || value === undefined || value === '') {
        return null;
      }
      
      if (typeof value === 'number') {
        if (this.isPixelProperty(property)) {
          return value;
        }
        return value;
      }
      
      if (typeof value === 'string') {
        if (this.isPixelProperty(property)) {
          const num = parseFloat(value);
          if (!isNaN(num)) {
            return num;
          }
        }
        return value;
      }
      
      return value;
    }

    formatValueForCSS(property, value) {
      if (value === null || value === undefined || value === '') {
        return null;
      }
      
      if (typeof value === 'number') {
        if (this.isPixelProperty(property)) {
          return `${value}px`;
        }
        return String(value);
      }
      
      if (typeof value === 'string') {
        if (this.isPixelProperty(property) && !value.includes('px') && !value.includes('%') && !value.includes('em') && !value.includes('rem') && !value.includes('vh') && !value.includes('vw')) {
          const num = parseFloat(value);
          if (!isNaN(num)) {
            return `${num}px`;
          }
        }
        return value;
      }
      
      return String(value);
    }

    separateStyles(styles) {
      const cssStyles = {};
      const appData = {};
      
      Object.entries(styles || {}).forEach(([key, value]) => {
        if (value === null || value === undefined || value === '') {
          return;
        }
        
        if (this.appProperties.has(key)) {
          appData[key] = value;
        } else if (this.isCSSProperty(key)) {
          cssStyles[key] = this.normalizeValue(key, value);
        } else {
          cssStyles[key] = value;
        }
      });
      
      return { cssStyles, appData };
    }

    formatStylesForCSS(styles) {
      const formatted = {};
      
      Object.entries(styles || {}).forEach(([key, value]) => {
        if (value === null || value === undefined || value === '') {
          return;
        }
        
        if (!this.appProperties.has(key)) {
          const formattedValue = this.formatValueForCSS(key, value);
          if (formattedValue !== null) {
            formatted[key] = formattedValue;
          }
        }
      });
      
      return formatted;
    }

    saveOriginalStyle(element) {
      if (!this.originalStyles.has(element)) {
        const styleAttr = element.getAttribute('style') || '';
        const computed = window.getComputedStyle(element);
        
        this.originalStyles.set(element, {
          styleAttribute: styleAttr,
          computed: {
            backgroundColor: computed.backgroundColor,
            color: computed.color,
            borderRadius: computed.borderRadius,
            padding: computed.padding,
            margin: computed.margin,
            fontSize: computed.fontSize,
            fontWeight: computed.fontWeight,
            width: computed.width,
            height: computed.height,
            display: computed.display,
            boxShadow: computed.boxShadow,
            border: computed.border,
            transform: computed.transform,
            opacity: computed.opacity
          }
        });
      }
    }

    getOriginalStyle(element) {
      return this.originalStyles.get(element) || null;
    }

    restoreOriginalStyle(element) {
      const original = this.originalStyles.get(element);
      if (original) {
        if (original.styleAttribute) {
          element.setAttribute('style', original.styleAttribute);
        } else {
          element.removeAttribute('style');
        }
        this.appliedStyles.delete(element);
        return true;
      }
      return false;
    }

    applyStyles(element, styles, options = {}) {
      const { saveOriginal = true, animate = true, animationDuration = 0.3 } = options;
      
      if (saveOriginal) {
        this.saveOriginalStyle(element);
      }
      
      const { cssStyles, appData } = this.separateStyles(styles);
      const formattedStyles = this.formatStylesForCSS(cssStyles);
      
      if (animate) {
        const animatableProps = Object.keys(formattedStyles).filter(prop => {
          return ['backgroundColor', 'color', 'borderRadius', 'padding', 'margin',
                  'fontSize', 'width', 'height', 'opacity', 'transform', 'boxShadow'].includes(prop);
        });
        
        if (animatableProps.length > 0) {
          const transitionStr = animatableProps.map(p => {
            const cssProp = p.replace(/([A-Z])/g, '-$1').toLowerCase();
            return `${cssProp} ${animationDuration}s ease`;
          }).join(', ');
          
          element.style.transition = transitionStr;
        }
      }
      
      Object.entries(formattedStyles).forEach(([property, value]) => {
        element.style[property] = value;
      });
      
      this.appliedStyles.set(element, {
        raw: cssStyles,
        formatted: formattedStyles,
        appData: appData,
        timestamp: Date.now()
      });
      
      if (animate) {
        setTimeout(() => {
          element.style.transition = '';
        }, animationDuration * 1000 + 50);
      }
      
      return { cssStyles, appData, formattedStyles };
    }

    getAppliedStyles(element) {
      return this.appliedStyles.get(element) || null;
    }

    removeStyles(element, properties = null) {
      if (!properties) {
        return this.restoreOriginalStyle(element);
      }
      
      const propList = Array.isArray(properties) ? properties : [properties];
      propList.forEach(prop => {
        element.style[prop] = '';
      });
      
      const applied = this.appliedStyles.get(element);
      if (applied) {
        propList.forEach(prop => {
          delete applied.raw[prop];
          delete applied.formatted[prop];
        });
      }
      
      return true;
    }

    createStyleSheet(id, css) {
      let styleEl = document.getElementById(id);
      if (!styleEl) {
        styleEl = document.createElement('style');
        styleEl.id = id;
        document.head.appendChild(styleEl);
      }
      styleEl.textContent = css;
      this.styleSheets.set(id, styleEl);
      return styleEl;
    }

    removeStyleSheet(id) {
      const styleEl = this.styleSheets.get(id) || document.getElementById(id);
      if (styleEl) {
        styleEl.remove();
        this.styleSheets.delete(id);
        return true;
      }
      return false;
    }

    generateCSS(selector, styles, hoverStyles = null) {
      const { cssStyles } = this.separateStyles(styles);
      const formatted = this.formatStylesForCSS(cssStyles);
      
      let css = `${selector} {\n`;
      Object.entries(formatted).forEach(([prop, value]) => {
        const cssProp = prop.replace(/([A-Z])/g, '-$1').toLowerCase();
        css += `  ${cssProp}: ${value};\n`;
      });
      css += `  transition: all 0.3s ease;\n`;
      css += `}\n`;
      
      if (hoverStyles) {
        const { cssStyles: hoverCss } = this.separateStyles(hoverStyles);
        const formattedHover = this.formatStylesForCSS(hoverCss);
        
        css += `\n${selector}:hover {\n`;
        Object.entries(formattedHover).forEach(([prop, value]) => {
          const cssProp = prop.replace(/([A-Z])/g, '-$1').toLowerCase();
          css += `  ${cssProp}: ${value};\n`;
        });
        css += `}\n`;
      }
      
      return css;
    }

    reset() {
      this.styleSheets.forEach((styleEl, id) => {
        styleEl.remove();
      });
      this.styleSheets.clear();
      this.appliedStyles = new WeakMap();
    }
  }

  window.styleManager = new StyleManager();

  class SmartStyleCore {
    constructor() {
      this.maxTraversalDepth = 5;
    }

    get styleManager() {
      return window.styleManager;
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
          return {
            r: parseInt(hex[0] + hex[0], 16),
            g: parseInt(hex[1] + hex[1], 16),
            b: parseInt(hex[2] + hex[2], 16)
          };
        }
        if (hex.length === 6) {
          return {
            r: parseInt(hex.slice(0, 2), 16),
            g: parseInt(hex.slice(2, 4), 16),
            b: parseInt(hex.slice(4, 6), 16)
          };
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
          const alpha = bg.match(/rgba\([^)]+,\s*([\d.]+)\)/);
          if (!alpha || parseFloat(alpha[1]) > 0.1) {
            return parsed;
          }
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
      if (bgLuminance > 0.5) {
        return '#1f2937';
      } else {
        return '#f3f4f6';
      }
    }

    getReadableTextColorForBackground(element, backgroundColor) {
      const bgParsed = this.parseColor(backgroundColor);
      if (!bgParsed) return null;
      
      const currentText = this.parseColor(window.getComputedStyle(element).color);
      if (!currentText) {
        const bgLuminance = this.getLuminance(bgParsed);
        return bgLuminance > 0.5 ? '#1f2937' : '#f3f4f6';
      }
      
      if (this.isReadable(currentText, bgParsed)) {
        return null;
      }
      
      const dark = '#1f2937';
      const light = '#f3f4f6';
      const darkParsed = this.parseColor(dark);
      const lightParsed = this.parseColor(light);
      const darkContrast = darkParsed ? this.getContrastRatio(darkParsed, bgParsed) : 0;
      const lightContrast = lightParsed ? this.getContrastRatio(lightParsed, bgParsed) : 0;
      
      console.log(`🎨 Background contrast check: dark=${darkContrast.toFixed(2)}, light=${lightContrast.toFixed(2)}, using ${darkContrast > lightContrast ? 'dark' : 'light'}`);
      
      return darkContrast > lightContrast ? dark : light;
    }

    applyTextColor(element, value) {
      this.saveOriginalStyle(element);
      element.style.color = value;
      
      const textChildren = element.querySelectorAll('*');
      textChildren.forEach(child => {
        this.saveOriginalStyle(child);
        child.style.color = value;
      });
    }

    getElements(selectorOrElement) {
      if (typeof selectorOrElement === 'string') {
        try {
          return Array.from(document.querySelectorAll(selectorOrElement));
        } catch (e) {
          console.warn('SmartStyleCore: Invalid selector', selectorOrElement);
          return [];
        }
      }
      if (selectorOrElement instanceof Element) {
        return [selectorOrElement];
      }
      if (Array.isArray(selectorOrElement)) {
        return selectorOrElement.filter(el => el instanceof Element);
      }
      return [];
    }

    saveOriginalStyle(element) {
      this.styleManager.saveOriginalStyle(element);
    }

    measureElement(element) {
      const rect = element.getBoundingClientRect();
      const computed = window.getComputedStyle(element);
      return {
        width: rect.width,
        height: rect.height,
        borderRadius: computed.borderRadius,
        backgroundColor: computed.backgroundColor,
        padding: computed.padding,
        margin: computed.margin,
        display: computed.display,
        overflow: computed.overflow
      };
    }

    findStyleOwner(element, property) {
      const ownershipRules = {
        borderRadius: (el) => this.findBorderRadiusOwner(el),
        width: (el) => this.findWidthOwner(el),
        height: (el) => this.findHeightOwner(el),
        backgroundColor: (el) => this.findBackgroundOwner(el),
        padding: (el) => el,
        margin: (el) => el,
        fontSize: (el) => el,
        color: (el) => el,
        border: (el) => this.findBorderOwner(el),
        boxShadow: (el) => this.findBoxShadowOwner(el),
        display: (el) => el,
        flexDirection: (el) => el,
        justifyContent: (el) => el,
        alignItems: (el) => el,
        gap: (el) => el,
        opacity: (el) => el,
        transform: (el) => el
      };

      const finder = ownershipRules[property];
      if (finder) {
        return finder(element);
      }
      return element;
    }

    findBorderRadiusOwner(element) {
      let current = element;
      let depth = 0;
      
      while (current && depth < this.maxTraversalDepth) {
        const computed = window.getComputedStyle(current);
        const hasOverflowHidden = computed.overflow === 'hidden' || computed.overflow === 'clip';
        const hasBorderRadius = computed.borderRadius !== '0px' && computed.borderRadius !== '0';
        const hasBackground = computed.backgroundColor !== 'rgba(0, 0, 0, 0)' && 
                             computed.backgroundColor !== 'transparent';
        
        if (hasOverflowHidden || hasBorderRadius || hasBackground) {
          return current;
        }
        
        current = current.parentElement;
        depth++;
      }
      
      return element;
    }

    findWidthOwner(element) {
      let current = element;
      let depth = 0;
      
      while (current && depth < this.maxTraversalDepth) {
        const computed = window.getComputedStyle(current);
        const hasExplicitWidth = computed.width !== 'auto' && !computed.width.includes('100%');
        const hasMaxWidth = computed.maxWidth !== 'none';
        const isFlexItem = computed.flexGrow !== '0' || computed.flexBasis !== 'auto';
        const isGridItem = computed.gridColumnEnd !== 'auto';
        
        if (hasExplicitWidth || hasMaxWidth || isFlexItem || isGridItem) {
          return current;
        }
        
        current = current.parentElement;
        depth++;
      }
      
      return element;
    }

    findHeightOwner(element) {
      let current = element;
      let depth = 0;
      
      while (current && depth < this.maxTraversalDepth) {
        const computed = window.getComputedStyle(current);
        const hasExplicitHeight = computed.height !== 'auto';
        const hasMinHeight = computed.minHeight !== '0px' && computed.minHeight !== 'auto';
        
        if (hasExplicitHeight || hasMinHeight) {
          return current;
        }
        
        current = current.parentElement;
        depth++;
      }
      
      return element;
    }

    findBackgroundOwner(element) {
      let current = element;
      let depth = 0;
      
      while (current && depth < this.maxTraversalDepth) {
        const computed = window.getComputedStyle(current);
        const hasBackground = computed.backgroundColor !== 'rgba(0, 0, 0, 0)' && 
                             computed.backgroundColor !== 'transparent';
        const hasBackgroundImage = computed.backgroundImage !== 'none';
        
        if (hasBackground || hasBackgroundImage) {
          return current;
        }
        
        current = current.parentElement;
        depth++;
      }
      
      return element;
    }

    findBorderOwner(element) {
      let current = element;
      let depth = 0;
      
      while (current && depth < this.maxTraversalDepth) {
        const computed = window.getComputedStyle(current);
        const hasBorder = computed.borderWidth !== '0px' && 
                         computed.borderStyle !== 'none';
        
        if (hasBorder) {
          return current;
        }
        
        current = current.parentElement;
        depth++;
      }
      
      return element;
    }

    findBoxShadowOwner(element) {
      let current = element;
      let depth = 0;
      
      while (current && depth < this.maxTraversalDepth) {
        const computed = window.getComputedStyle(current);
        const hasShadow = computed.boxShadow !== 'none';
        const hasBackground = computed.backgroundColor !== 'rgba(0, 0, 0, 0)';
        
        if (hasShadow || hasBackground) {
          return current;
        }
        
        current = current.parentElement;
        depth++;
      }
      
      return element;
    }

    verifyStyleApplied(element, property, expectedValue, beforeMeasure) {
      const afterMeasure = this.measureElement(element);
      const computed = window.getComputedStyle(element);
      
      const dimensionProps = ['width', 'height'];
      if (dimensionProps.includes(property)) {
        const beforeVal = beforeMeasure[property];
        const afterVal = afterMeasure[property];
        return Math.abs(afterVal - beforeVal) > 0.5;
      }
      
      const visualProps = ['borderRadius', 'backgroundColor', 'padding', 'margin'];
      if (visualProps.includes(property)) {
        return computed[property] !== beforeMeasure[property];
      }
      
      return true;
    }

    applyWithVerification(element, property, value, attempts = 0) {
      if (attempts >= this.maxTraversalDepth) {
        console.warn(`SmartStyleCore: Failed to apply ${property} after ${attempts} attempts`);
        return { success: false, element: null, attempts };
      }

      const targetElement = this.findStyleOwner(element, property);
      const beforeMeasure = this.measureElement(targetElement);
      
      this.saveOriginalStyle(targetElement, property);
      targetElement.style[property] = value;
      
      requestAnimationFrame(() => {
        const verified = this.verifyStyleApplied(targetElement, property, value, beforeMeasure);
        
        if (!verified && attempts < this.maxTraversalDepth - 1) {
          targetElement.style[property] = this.originalStyles.get(targetElement)?.[property] || '';
          
          const nextTarget = targetElement.parentElement;
          if (nextTarget && nextTarget !== document.body) {
            this.applyWithVerification(nextTarget, property, value, attempts + 1);
          }
        }
      });

      return { success: true, element: targetElement, attempts };
    }

    setBorderRadius(selectorOrElement, value) {
      const elements = this.getElements(selectorOrElement);
      const results = [];
      const formattedValue = this.styleManager.formatValueForCSS('borderRadius', value);
      
      elements.forEach(el => {
        const owner = this.findBorderRadiusOwner(el);
        const computed = window.getComputedStyle(owner);
        
        this.saveOriginalStyle(owner);
        
        if (computed.overflow !== 'hidden' && computed.overflow !== 'clip') {
          owner.style.overflow = 'hidden';
        }
        
        owner.style.borderRadius = formattedValue;
        
        results.push({ element: owner, property: 'borderRadius', value: formattedValue });
      });
      
      return { success: true, results, message: `Applied borderRadius: ${formattedValue} to ${results.length} element(s)` };
    }

    setWidth(selectorOrElement, value) {
      const elements = this.getElements(selectorOrElement);
      const results = [];
      const formattedValue = this.styleManager.formatValueForCSS('width', value);
      
      elements.forEach(el => {
        const beforeWidth = el.getBoundingClientRect().width;
        const owner = this.findWidthOwner(el);
        
        this.saveOriginalStyle(owner);
        
        owner.style.width = formattedValue;
        owner.style.maxWidth = 'none';
        owner.style.minWidth = 'auto';
        
        requestAnimationFrame(() => {
          const afterWidth = el.getBoundingClientRect().width;
          
          if (Math.abs(afterWidth - beforeWidth) < 1 && owner !== el) {
            this.saveOriginalStyle(el);
            el.style.width = formattedValue;
            el.style.maxWidth = 'none';
          }
        });
        
        results.push({ element: owner, property: 'width', value: formattedValue });
      });
      
      return { success: true, results, message: `Applied width: ${formattedValue} to ${results.length} element(s)` };
    }

    setHeight(selectorOrElement, value) {
      const elements = this.getElements(selectorOrElement);
      const results = [];
      const formattedValue = this.styleManager.formatValueForCSS('height', value);
      
      elements.forEach(el => {
        const owner = this.findHeightOwner(el);
        
        this.saveOriginalStyle(owner);
        owner.style.height = formattedValue;
        
        results.push({ element: owner, property: 'height', value: formattedValue });
      });
      
      return { success: true, results, message: `Applied height: ${formattedValue} to ${results.length} element(s)` };
    }

    setColor(selectorOrElement, property, value, options = {}) {
      const elements = this.getElements(selectorOrElement);
      const results = [];
      const skipped = [];
      
      elements.forEach(el => {
        let owner = el;
        if (property === 'backgroundColor') owner = this.findBackgroundOwner(el);
        if (property === 'borderColor') owner = this.findBorderOwner(el);
        
        if (property === 'backgroundColor' && this.shouldSkipBackgroundChange(owner)) {
          skipped.push({ element: owner, reason: 'icon-only or transparent button' });
          return;
        }
        
        let finalValue = value;
        if (property === 'color' && !options.forceApply) {
          finalValue = this.ensureReadableColor(owner, value);
        }
        
        if (property === 'backgroundColor') {
          const currentTextColor = window.getComputedStyle(owner).color;
          const currentTextParsed = this.parseColor(currentTextColor);
          
          this.saveOriginalStyle(owner);
          owner.style[property] = finalValue;
          
          results.push({ element: owner, property, value: finalValue, original: value });
          
          const bgParsed = this.parseColor(finalValue);
          if (bgParsed && currentTextParsed) {
            const contrast = this.getContrastRatio(currentTextParsed, bgParsed);
            
            if (contrast < 4.5) {
              const dark = '#1f2937';
              const light = '#f3f4f6';
              const darkParsed = this.parseColor(dark);
              const lightParsed = this.parseColor(light);
              const darkContrast = darkParsed ? this.getContrastRatio(darkParsed, bgParsed) : 0;
              const lightContrast = lightParsed ? this.getContrastRatio(lightParsed, bgParsed) : 0;
              
              const adjustedText = darkContrast > lightContrast ? dark : light;
              console.log(`🎨 Auto-adjusted text: ${currentTextColor} → ${adjustedText} (contrast ${contrast.toFixed(2)} → ${Math.max(darkContrast, lightContrast).toFixed(2)})`);
              
              this.applyTextColor(owner, adjustedText);
              results.push({ element: owner, property: 'color', value: adjustedText, original: currentTextColor });
            }
          }
        } else if (property === 'color') {
          this.applyTextColor(owner, finalValue);
          results.push({ element: owner, property, value: finalValue, original: value });
        } else {
          this.saveOriginalStyle(owner);
          owner.style[property] = finalValue;
          results.push({ element: owner, property, value: finalValue, original: value });
        }
      });
      
      if (skipped.length > 0) {
        console.log(`🎨 Skipped ${skipped.length} icon-only/transparent buttons`);
      }
      
      if (property === 'backgroundColor') {
        const bgCount = results.filter(r => r.property === 'backgroundColor').length;
        const textCount = results.filter(r => r.property === 'color').length;
        return { success: true, results, skipped, message: `Applied backgroundColor to ${bgCount} element(s), auto-adjusted text in ${textCount} element(s), skipped ${skipped.length}` };
      }
      
      return { success: true, results, skipped, message: `Applied ${property}: ${value} to ${results.length} element(s)` };
    }

    setBackgroundColor(selectorOrElement, value) {
      return this.setColor(selectorOrElement, 'backgroundColor', value);
    }

    shouldSkipBackgroundChange(element) {
      if (element.tagName !== 'BUTTON' && !element.matches('[role="button"]')) {
        return false;
      }
      
      const computed = window.getComputedStyle(element);
      const bg = computed.backgroundColor;
      const isTransparent = bg === 'transparent' || bg === 'rgba(0, 0, 0, 0)';
      
      if (!isTransparent) {
        return false;
      }
      
      const hasOnlySvg = element.querySelector('svg') && 
                         !element.textContent.trim().replace(/\s/g, '');
      
      const isSmall = element.offsetWidth < 50 && element.offsetHeight < 50;
      
      const hasIconClass = element.className.includes('icon') || 
                           element.className.includes('btn-icon') ||
                           element.className.includes('shrink');
      
      return hasOnlySvg || (isSmall && isTransparent) || hasIconClass;
    }

    setTextColor(selectorOrElement, value, forceApply = false) {
      return this.setColor(selectorOrElement, 'color', value, { forceApply });
    }

    setPadding(selectorOrElement, value) {
      const elements = this.getElements(selectorOrElement);
      const results = [];
      const formattedValue = this.styleManager.formatValueForCSS('padding', value);
      
      elements.forEach(el => {
        this.saveOriginalStyle(el);
        el.style.padding = formattedValue;
        
        results.push({ element: el, property: 'padding', value: formattedValue });
      });
      
      return { success: true, results, message: `Applied padding: ${formattedValue} to ${results.length} element(s)` };
    }

    setMargin(selectorOrElement, value) {
      const elements = this.getElements(selectorOrElement);
      const results = [];
      const formattedValue = this.styleManager.formatValueForCSS('margin', value);
      
      elements.forEach(el => {
        this.saveOriginalStyle(el);
        el.style.margin = formattedValue;
        
        results.push({ element: el, property: 'margin', value: formattedValue });
      });
      
      return { success: true, results, message: `Applied margin: ${formattedValue} to ${results.length} element(s)` };
    }

    setFontSize(selectorOrElement, value) {
      const elements = this.getElements(selectorOrElement);
      const results = [];
      const formattedValue = this.styleManager.formatValueForCSS('fontSize', value);
      
      elements.forEach(el => {
        this.saveOriginalStyle(el);
        el.style.fontSize = formattedValue;
        
        const textChildren = el.querySelectorAll('*');
        textChildren.forEach(child => {
          this.saveOriginalStyle(child);
          child.style.fontSize = formattedValue;
        });
        
        results.push({ element: el, property: 'fontSize', value: formattedValue });
      });
      
      return { success: true, results, message: `Applied fontSize: ${formattedValue} to ${results.length} element(s)` };
    }

    setBorder(selectorOrElement, width, style = 'solid', color = '#000000') {
      const elements = this.getElements(selectorOrElement);
      const results = [];
      const widthFormatted = this.styleManager.formatValueForCSS('borderWidth', width);
      const borderValue = `${widthFormatted} ${style} ${color}`;
      
      elements.forEach(el => {
        const owner = this.findBorderOwner(el);
        
        this.saveOriginalStyle(owner);
        owner.style.border = borderValue;
        
        results.push({ element: owner, property: 'border', value: borderValue });
      });
      
      return { success: true, results, message: `Applied border: ${borderValue} to ${results.length} element(s)` };
    }

    setBoxShadow(selectorOrElement, value) {
      const elements = this.getElements(selectorOrElement);
      const results = [];
      
      const shadowPresets = {
        none: 'none',
        sm: '0 1px 2px rgba(0,0,0,0.05)',
        md: '0 4px 6px rgba(0,0,0,0.1)',
        lg: '0 10px 15px rgba(0,0,0,0.1)',
        xl: '0 20px 25px rgba(0,0,0,0.15)',
        '2xl': '0 25px 50px rgba(0,0,0,0.25)',
        glow: '0 0 20px rgba(99,102,241,0.4)',
        inner: 'inset 0 2px 4px rgba(0,0,0,0.1)'
      };
      
      const shadowValue = shadowPresets[value] || value;
      
      elements.forEach(el => {
        const owner = this.findBoxShadowOwner(el);
        
        this.saveOriginalStyle(owner);
        owner.style.boxShadow = shadowValue;
        
        results.push({ element: owner, property: 'boxShadow', value: shadowValue });
      });
      
      return { success: true, results, message: `Applied boxShadow: ${shadowValue} to ${results.length} element(s)` };
    }

    setOpacity(selectorOrElement, value) {
      const elements = this.getElements(selectorOrElement);
      const results = [];
      
      elements.forEach(el => {
        this.saveOriginalStyle(el);
        el.style.opacity = value;
        
        results.push({ element: el, property: 'opacity', value });
      });
      
      return { success: true, results, message: `Applied opacity: ${value} to ${results.length} element(s)` };
    }

    setTransform(selectorOrElement, value) {
      const elements = this.getElements(selectorOrElement);
      const results = [];
      
      elements.forEach(el => {
        this.saveOriginalStyle(el);
        el.style.transform = value;
        
        results.push({ element: el, property: 'transform', value });
      });
      
      return { success: true, results, message: `Applied transform: ${value} to ${results.length} element(s)` };
    }

    setFlex(selectorOrElement, options = {}) {
      const elements = this.getElements(selectorOrElement);
      const results = [];
      
      const {
        direction = 'row',
        justify = 'flex-start',
        align = 'stretch',
        wrap = 'nowrap',
        gap = 0
      } = options;
      
      const gapFormatted = this.styleManager.formatValueForCSS('gap', gap);
      
      elements.forEach(el => {
        this.saveOriginalStyle(el);
        
        el.style.display = 'flex';
        el.style.flexDirection = direction;
        el.style.justifyContent = justify;
        el.style.alignItems = align;
        el.style.flexWrap = wrap;
        el.style.gap = gapFormatted;
        
        results.push({ element: el, property: 'flex', value: options });
      });
      
      return { success: true, results, message: `Applied flex layout to ${results.length} element(s)` };
    }

    setDisplay(selectorOrElement, value) {
      const elements = this.getElements(selectorOrElement);
      const results = [];
      
      elements.forEach(el => {
        this.saveOriginalStyle(el);
        el.style.display = value;
        
        results.push({ element: el, property: 'display', value });
      });
      
      return { success: true, results, message: `Applied display: ${value} to ${results.length} element(s)` };
    }

    setJustifyContent(selectorOrElement, value) {
      const elements = this.getElements(selectorOrElement);
      const results = [];
      
      elements.forEach(el => {
        const computed = window.getComputedStyle(el);
        this.saveOriginalStyle(el);
        
        if (computed.display !== 'flex' && computed.display !== 'inline-flex' && computed.display !== 'grid') {
          el.style.display = 'flex';
        }
        
        el.style.justifyContent = value;
        
        results.push({ element: el, property: 'justifyContent', value });
      });
      
      return { success: true, results, message: `Applied justifyContent: ${value} to ${results.length} element(s)` };
    }

    setAlignItems(selectorOrElement, value) {
      const elements = this.getElements(selectorOrElement);
      const results = [];
      
      elements.forEach(el => {
        const computed = window.getComputedStyle(el);
        this.saveOriginalStyle(el);
        
        if (computed.display !== 'flex' && computed.display !== 'inline-flex' && computed.display !== 'grid') {
          el.style.display = 'flex';
        }
        
        el.style.alignItems = value;
        
        results.push({ element: el, property: 'alignItems', value });
      });
      
      return { success: true, results, message: `Applied alignItems: ${value} to ${results.length} element(s)` };
    }

    setGap(selectorOrElement, value) {
      const elements = this.getElements(selectorOrElement);
      const results = [];
      const formattedValue = this.styleManager.formatValueForCSS('gap', value);
      
      elements.forEach(el => {
        const computed = window.getComputedStyle(el);
        this.saveOriginalStyle(el);
        
        if (computed.display !== 'flex' && computed.display !== 'inline-flex' && computed.display !== 'grid') {
          el.style.display = 'flex';
        }
        
        el.style.gap = formattedValue;
        
        results.push({ element: el, property: 'gap', value: formattedValue });
      });
      
      return { success: true, results, message: `Applied gap: ${formattedValue} to ${results.length} element(s)` };
    }

    applyMultipleStyles(selectorOrElement, styles) {
      const elements = this.getElements(selectorOrElement);
      const results = [];
      
      const { cssStyles, appData } = this.styleManager.separateStyles(styles);
      
      const methodMap = {
        borderRadius: 'setBorderRadius',
        width: 'setWidth',
        height: 'setHeight',
        backgroundColor: 'setBackgroundColor',
        color: 'setTextColor',
        padding: 'setPadding',
        margin: 'setMargin',
        fontSize: 'setFontSize',
        boxShadow: 'setBoxShadow',
        opacity: 'setOpacity',
        transform: 'setTransform',
        display: 'setDisplay',
        justifyContent: 'setJustifyContent',
        alignItems: 'setAlignItems',
        gap: 'setGap'
      };
      
      elements.forEach(el => {
        this.saveOriginalStyle(el);
        
        Object.entries(cssStyles).forEach(([property, value]) => {
          if (value === undefined || value === null || value === '') return;
          
          const method = methodMap[property];
          if (method && typeof this[method] === 'function') {
            const result = this[method](el, value);
            results.push(...(result.results || []));
          } else if (property === 'border' && typeof value === 'object') {
            const result = this.setBorder(el, value.width, value.style, value.color);
            results.push(...(result.results || []));
          } else if (property === 'flex' && typeof value === 'object') {
            const result = this.setFlex(el, value);
            results.push(...(result.results || []));
          } else {
            const formatted = this.styleManager.formatValueForCSS(property, value);
            el.style[property] = formatted;
            results.push({ element: el, property, value: formatted });
          }
        });
      });
      
      return { success: true, results, appData, message: `Applied ${Object.keys(cssStyles).length} styles to ${elements.length} element(s)` };
    }

    addTransition(selectorOrElement, properties = 'all', duration = '0.3s', easing = 'ease') {
      const elements = this.getElements(selectorOrElement);
      const transitionValue = `${properties} ${duration} ${easing}`;
      
      elements.forEach(el => {
        this.saveOriginalStyle(el);
        el.style.transition = transitionValue;
      });
      
      return { success: true, message: `Added transition to ${elements.length} element(s)` };
    }

    addHoverEffect(selectorOrElement, hoverStyles, normalStyles = {}) {
      const elements = this.getElements(selectorOrElement);
      const styleId = `sw-hover-${Date.now()}`;
      
      const { cssStyles: hoverCss } = this.styleManager.separateStyles(hoverStyles);
      const { cssStyles: normalCss } = this.styleManager.separateStyles(normalStyles);
      
      const formattedHover = this.styleManager.formatStylesForCSS(hoverCss);
      const formattedNormal = this.styleManager.formatStylesForCSS(normalCss);
      
      const selectors = elements.map((el, idx) => {
        const uniqueId = `sw-hover-el-${Date.now()}-${idx}`;
        if (!el.id) el.id = uniqueId;
        return `#${el.id}`;
      });
      
      const selectorStr = selectors.join(', ');
      
      const normalCSS = Object.entries(formattedNormal).map(([prop, value]) => {
        const cssProp = prop.replace(/([A-Z])/g, '-$1').toLowerCase();
        return `${cssProp}: ${value};`;
      }).join(' ');
      
      const hoverCSS = Object.entries(formattedHover).map(([prop, value]) => {
        const cssProp = prop.replace(/([A-Z])/g, '-$1').toLowerCase();
        return `${cssProp}: ${value};`;
      }).join(' ');
      
      this.styleManager.createStyleSheet(styleId, `
        ${selectorStr} { transition: all 0.3s ease; ${normalCSS} }
        ${selectorStr}:hover { ${hoverCSS} }
      `);
      
      return { success: true, styleId, message: `Added hover effect to ${elements.length} element(s)` };
    }

    analyzeElement(selectorOrElement) {
      const elements = this.getElements(selectorOrElement);
      if (elements.length === 0) {
        return { success: false, error: 'No elements found' };
      }
      
      const el = elements[0];
      const computed = window.getComputedStyle(el);
      const rect = el.getBoundingClientRect();
      
      const analysis = {
        tag: el.tagName.toLowerCase(),
        id: el.id || null,
        classes: Array.from(el.classList),
        dimensions: {
          width: rect.width,
          height: rect.height
        },
        styles: {
          display: computed.display,
          position: computed.position,
          backgroundColor: computed.backgroundColor,
          color: computed.color,
          borderRadius: computed.borderRadius,
          border: computed.border,
          padding: computed.padding,
          margin: computed.margin,
          fontSize: computed.fontSize,
          fontWeight: computed.fontWeight,
          boxShadow: computed.boxShadow,
          overflow: computed.overflow
        },
        ownership: {
          borderRadius: this.findBorderRadiusOwner(el) === el ? 'self' : 'parent',
          width: this.findWidthOwner(el) === el ? 'self' : 'parent',
          height: this.findHeightOwner(el) === el ? 'self' : 'parent',
          backgroundColor: this.findBackgroundOwner(el) === el ? 'self' : 'parent',
          boxShadow: this.findBoxShadowOwner(el) === el ? 'self' : 'parent'
        },
        hierarchy: {
          parent: el.parentElement?.tagName?.toLowerCase() || null,
          childCount: el.children.length,
          hasTextContent: el.textContent?.trim().length > 0
        }
      };
      
      return { success: true, analysis };
    }

    reset(selectorOrElement) {
      const elements = this.getElements(selectorOrElement);
      
      elements.forEach(el => {
        if (this.originalStyles.has(el)) {
          const original = this.originalStyles.get(el);
          Object.entries(original).forEach(([prop, value]) => {
            el.style[prop] = value;
          });
        }
      });
      
      return { success: true, message: `Reset ${elements.length} element(s) to original styles` };
    }
  }

  window.smartStyleCore = new SmartStyleCore();

  class StyleWizardSelector {
    constructor() {
      this.isSelecting = false;
      this.isDragging = false;
      this.startX = 0;
      this.startY = 0;
      this.currentSelection = null;
      this.selections = [];
      this.selectionCounter = 0;
      this.originalStyles = new WeakMap();
      this.aiModifiedElements = new WeakSet(); // Track elements modified by AI
      this.overlay = null;
      this.selectionBox = null;
      this.toolbar = null;
      this.lastHighlighted = null;
      this.hoveredElement = null;
      this.selectionDepth = {}; // Track DOM depth for each selection { selectionId: depth }
      
      this.throttledHighlight = throttle(this.doHighlight.bind(this), 150);
      this.rafPending = false;
      
      this.init();
    }

    init() {
      chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
        try {
          this.handleMessage(request, sendResponse);
        } catch (error) {
          console.error('StyleWizard message handler error:', error);
          sendResponse({ success: false, error: error.message });
        }
        return true;
      });
    }

    handleMessage(request, sendResponse) {
        switch (request.type) {
          case 'START_SELECTION':
            this.startSelection();
            sendResponse({ success: true });
            break;
          case 'CANCEL_SELECTION':
            this.cancelSelection();
            sendResponse({ success: true });
            break;
          case 'GET_SELECTIONS':
            sendResponse({ selections: this.getSelectionsInfo() });
            break;
          case 'REMOVE_SELECTION':
            this.removeSelection(request.id);
            sendResponse({ success: true });
            break;
          case 'CLEAR_ALL_SELECTIONS':
            this.clearAllSelections();
            sendResponse({ success: true });
            break;
          case 'CLEAR_SELECTION':
            this.clearCurrentSelection();
            sendResponse({ success: true });
            break;
          case 'TOGGLE_SELECTION_VISIBILITY':
            this.toggleSelectionVisibility(request.selectionId, request.visible, request.styles);
            sendResponse({ success: true });
            break;
          case 'HIDE_SELECTION_HIGHLIGHT':
            this.hideSelectionHighlight(request.selectionId);
            sendResponse({ success: true });
            break;
          case 'SHOW_SELECTION_HIGHLIGHT':
            this.showSelectionHighlight(request.selectionId);
            sendResponse({ success: true });
            break;
          case 'SAVE_ORIGINAL_STYLES':
            this.saveOriginalStyles(request.selector);
            sendResponse({ success: true });
            break;
          case 'RESTORE_ORIGINAL_STYLES':
            this.restoreAllOriginalStyles();
            sendResponse({ success: true });
            break;
          case 'APPLY_STYLES_TO_SELECTION':
            this.applyStylesToSelection(request.selectionId, request.styles, request.onlyChanged, request.hoverEffect);
            sendResponse({ success: true });
            break;
          case 'NAVIGATE_SELECTION_DOM':
            const result = this.navigateSelectionDOM(request.selectionId, request.targetDepth);
            sendResponse({ success: true, elementsCount: result.elementsCount, depth: result.depth });
            break;
          case 'GET_SELECTION_STYLES':
            const sel = this.selections.find(s => s.id === request.selectionId) || this.currentSelection;
            if (sel) {
              const firstEl = sel.elements[0];
              if (firstEl) {
                const styles = getComputedStyles(firstEl);
                sendResponse({
                  backgroundColor: rgbToHex(styles.backgroundColor),
                  color: rgbToHex(styles.color),
                  borderRadius: parsePixelValue(styles.borderRadius),
                  padding: parsePixelValue(styles.padding),
                  fontSize: parsePixelValue(styles.fontSize)
                });
              }
            }
            break;
          case 'GET_SELECTION_ALIGNMENT':
            const selection = this.selections.find(s => s.id === request.selectionId);
            if (selection && selection.elements.length > 0) {
              const el = selection.elements[0];
              const styles = window.getComputedStyle(el);
              const response = {};
              
              if (styles.justifyContent && styles.justifyContent !== 'normal') {
                response.justifyContent = styles.justifyContent;
              }
              if (styles.textAlign && styles.textAlign !== 'start') {
                response.textAlign = styles.textAlign;
              }
              if (styles.alignItems && styles.alignItems !== 'normal') {
                response.alignItems = styles.alignItems;
              }
              
              sendResponse(response);
            } else {
              sendResponse({});
            }
            break;
          case 'RESTORE_SELECTION':
            this.restoreSelection(request.selection);
            sendResponse({ success: true });
            break;
          case 'GET_PAGE_SNAPSHOT':
            const aiModifiedArray = Array.from(this.aiModifiedElements);
            const allAIModified = new Set();
            
            // Also include all elements with sw-ai- classes
            document.querySelectorAll('[class*="sw-ai-"]').forEach(el => {
              allAIModified.add(el);
            });
            
            // Collect all AI style tags
            const aiStyleTags = [];
            document.querySelectorAll('style[data-sw-prompt-class]').forEach(styleEl => {
              aiStyleTags.push({
                id: styleEl.id,
                className: styleEl.getAttribute('data-sw-prompt-class'),
                css: styleEl.textContent
              });
            });
            
            sendResponse({
              selections: this.selections.map(s => ({
                id: s.id,
                elements: s.elements.map(el => ({
                  tag: el.tagName.toLowerCase(),
                  id: el.id,
                  className: el.className,
                  style: el.getAttribute('style') || ''
                })),
                styles: s.styles || {},
                area: s.area
              })),
              aiModified: Array.from(allAIModified).map(el => ({
                tag: el.tagName.toLowerCase(),
                id: el.id,
                className: el.className,
                style: el.getAttribute('style') || ''
              })),
              aiStyleTags: aiStyleTags
            });
            break;
          case 'RESTORE_PAGE_SNAPSHOT':
            if (request.snapshot) {
              // Clear current state
              this.restoreAllOriginalStyles();
              this.selections = [];
              
              // Restore all element styles from snapshot
              if (request.snapshot.selections) {
                request.snapshot.selections.forEach(selData => {
                  const elements = [];
                  selData.elements.forEach(elData => {
                    let el = null;
                    if (elData.id) {
                      el = document.getElementById(elData.id);
                    }
                    if (!el && elData.className) {
                      const className = elData.className.split(' ').find(c => c && !c.startsWith('sw-'));
                      if (className) {
                        const candidates = document.querySelectorAll(`.${className}`);
                        if (candidates.length === 1) el = candidates[0];
                      }
                    }
                    if (!el && elData.tag) {
                      const candidates = document.querySelectorAll(elData.tag);
                      if (candidates.length === 1) el = candidates[0];
                    }
                    if (el) {
                      if (elData.style) {
                        el.setAttribute('style', elData.style);
                      }
                      elements.push(el);
                    }
                  });
                  
                  if (elements.length > 0) {
                    this.selections.push({
                      id: selData.id,
                      elements: elements,
                      styles: selData.styles || {},
                      area: selData.area
                    });
                  }
                });
              }
              
              // Restore AI-modified elements styles
              if (request.snapshot.aiModified) {
                request.snapshot.aiModified.forEach(elData => {
                  let el = null;
                  if (elData.id) {
                    el = document.getElementById(elData.id);
                  }
                  if (!el && elData.className) {
                    const className = elData.className.split(' ').find(c => c && !c.startsWith('sw-'));
                    if (className) {
                      const candidates = document.querySelectorAll(`.${className}`);
                      if (candidates.length === 1) el = candidates[0];
                    }
                  }
                  if (el) {
                    if (elData.style) {
                      el.setAttribute('style', elData.style);
                    }
                    if (elData.className) {
                      elData.className.split(' ').forEach(cls => {
                        if (cls && cls.startsWith('sw-ai-')) {
                          el.classList.add(cls);
                        }
                      });
                    }
                    this.aiModifiedElements.add(el);
                  }
                });
              }
              
              // Restore AI style tags
              if (request.snapshot.aiStyleTags) {
                request.snapshot.aiStyleTags.forEach(styleData => {
                  let styleEl = document.getElementById(styleData.id);
                  if (!styleEl) {
                    styleEl = document.createElement('style');
                    styleEl.id = styleData.id;
                    if (styleData.className) {
                      styleEl.setAttribute('data-sw-prompt-class', styleData.className);
                    }
                    document.head.appendChild(styleEl);
                  }
                  styleEl.textContent = styleData.css;
                });
              }
            }
            sendResponse({ success: true });
            break;
          case 'MARK_AI_MODIFIED':
            if (request.selector) {
              document.querySelectorAll(request.selector).forEach(el => {
                this.aiModifiedElements.add(el);
                if (window.styleManager) {
                  window.styleManager.saveOriginalStyle(el);
                }
                if (request.promptClassName) {
                  el.setAttribute('data-sw-ai-prompt', request.promptClassName);
                }
              });
            }
            sendResponse({ success: true });
            break;
          case 'TOGGLE_PROMPT_CLASSES':
            if (request.className) {
              const styleEl = document.getElementById(`sw-ai-styles-${request.className}`);
              if (styleEl) {
                if (request.visible) {
                  styleEl.disabled = false;
                  styleEl.media = '';
                } else {
                  styleEl.disabled = true;
                  styleEl.media = 'not all';
                }
              }
              
              document.querySelectorAll(`[data-sw-prompt-class="${request.className}"]`).forEach(el => {
                el.style.display = request.visible ? '' : 'none';
              });
              
              document.querySelectorAll(`[data-sw-ai-prompt="${request.className}"]`).forEach(el => {
                if (window.styleManager) {
                  if (request.visible) {
                    const applied = window.styleManager.getAppliedStyles(el);
                    if (applied && applied.formatted) {
                      window.styleManager.applyStyles(el, applied.formatted, { saveOriginal: false, animate: true });
                    }
                  } else {
                    window.styleManager.restoreOriginalStyle(el);
                  }
                }
              });
            }
            sendResponse({ success: true });
            break;
          case 'HIDE_PROMPT_STYLES':
            if (request.className) {
              const styleEl = document.getElementById(`sw-ai-styles-${request.className}`);
              if (styleEl) {
                styleEl.disabled = true;
                styleEl.media = 'not all';
              }
              
              document.querySelectorAll(`[data-sw-prompt-class="${request.className}"]`).forEach(el => {
                el.style.display = 'none';
              });
              
              document.querySelectorAll(`.${request.className}`).forEach(el => {
                el.classList.remove(request.className);
              });
              
              document.querySelectorAll(`[data-sw-ai-prompt="${request.className}"]`).forEach(el => {
                if (window.styleManager) {
                  window.styleManager.restoreOriginalStyle(el);
                }
              });
            }
            sendResponse({ success: true });
            break;
          case 'REMOVE_PROMPT_CLASSES':
            if (request.className) {
              document.querySelectorAll(`.${request.className}`).forEach(el => {
                el.classList.remove(request.className);
                if (window.styleManager) {
                  window.styleManager.restoreOriginalStyle(el);
                }
              });
              
              document.querySelectorAll(`[data-sw-ai-prompt="${request.className}"]`).forEach(el => {
                if (window.styleManager) {
                  window.styleManager.restoreOriginalStyle(el);
                }
                el.removeAttribute('data-sw-ai-prompt');
              });
              
              const styleEl = document.getElementById(`sw-ai-styles-${request.className}`);
              if (styleEl) styleEl.remove();
              
              const hoverStyleEl = document.getElementById(`sw-ai-hover-${request.className}`);
              if (hoverStyleEl) hoverStyleEl.remove();
              
              document.querySelectorAll(`[data-sw-prompt-class="${request.className}"]`).forEach(el => {
                el.remove();
              });
            }
            sendResponse({ success: true });
            break;
          case 'REMOVE_ALL_AI_STYLES':
            document.querySelectorAll('style[id^="sw-ai-"]').forEach(el => el.remove());
            document.querySelectorAll('[class*="sw-ai-"]').forEach(el => {
              const classes = Array.from(el.classList).filter(c => c.startsWith('sw-ai-'));
              classes.forEach(c => el.classList.remove(c));
              if (window.styleManager) {
                window.styleManager.restoreOriginalStyle(el);
              }
            });
            document.querySelectorAll('[data-sw-ai-prompt]').forEach(el => {
              if (window.styleManager) {
                window.styleManager.restoreOriginalStyle(el);
              }
              el.removeAttribute('data-sw-ai-prompt');
            });
            document.querySelectorAll('[data-sw-prompt-class]').forEach(el => el.remove());
            if (window.styleManager) {
              window.styleManager.reset();
            }
            sendResponse({ success: true });
            break;
          case 'SMART_STYLE_CALL':
            if (window.smartStyleCore && request.method) {
              try {
                const method = window.smartStyleCore[request.method];
                if (typeof method === 'function') {
                  const args = request.args || [];
                  const result = method.apply(window.smartStyleCore, args);
                  sendResponse({ success: true, result });
                } else {
                  sendResponse({ success: false, error: `Method ${request.method} not found` });
                }
              } catch (error) {
                sendResponse({ success: false, error: error.message });
              }
            } else {
              sendResponse({ success: false, error: 'SmartStyleCore not available' });
            }
            break;
          case 'SMART_STYLE_BATCH':
            if (window.smartStyleCore && request.calls) {
              try {
                const results = [];
                const promptClassName = request.promptClassName;
                
                console.log('🎨 SMART_STYLE_BATCH received calls:', request.calls);
                
                for (const call of request.calls) {
                  console.log(`🎨 Executing: ${call.method}(${JSON.stringify(call.args)})`);
                  
                  if (call.args && call.args[0] && typeof call.args[0] === 'string') {
                    const selector = call.args[0];
                    const foundElements = document.querySelectorAll(selector);
                    console.log(`🎨 Selector "${selector}" found ${foundElements.length} elements:`, 
                      Array.from(foundElements).map(el => `<${el.tagName.toLowerCase()} class="${el.className}">`));
                  }
                  
                  const method = window.smartStyleCore[call.method];
                  if (typeof method === 'function') {
                    const args = call.args || [];
                    const result = method.apply(window.smartStyleCore, args);
                    console.log(`🎨 Result:`, result);
                    
                    if (promptClassName && result && result.results) {
                      result.results.forEach(r => {
                        if (r.element && r.element instanceof Element) {
                          r.element.setAttribute('data-sw-ai-prompt', promptClassName);
                        }
                      });
                    }
                    
                    results.push({ method: call.method, success: true, result });
                  } else {
                    results.push({ method: call.method, success: false, error: `Method not found` });
                  }
                }
                sendResponse({ success: true, results });
              } catch (error) {
                sendResponse({ success: false, error: error.message });
              }
            } else {
              sendResponse({ success: false, error: 'SmartStyleCore not available or no calls provided' });
            }
            break;
          case 'ANALYZE_ELEMENT':
            if (window.smartStyleCore && request.selector) {
              const result = window.smartStyleCore.analyzeElement(request.selector);
              sendResponse(result);
            } else {
              sendResponse({ success: false, error: 'Cannot analyze element' });
            }
            break;
        }
    }

    applyStylesToSelection(selectionId, styles, onlyChanged = false, hoverEffect = null) {
      let selection = null;
      
      if (this.currentSelection && this.currentSelection.id === selectionId) {
        selection = this.currentSelection;
      } else {
        selection = this.selections.find(s => s.id === selectionId);
      }
      
      if (!selection && this.selections.length > 0) {
        selection = this.selections[this.selections.length - 1];
      }
      
      if (!selection || !selection.elements?.length) {
        console.log('StyleWizard: No selection found for ID', selectionId);
        return;
      }

      const sm = window.styleManager;
      const depth = this.selectionDepth[selectionId] || 0;
      let targetElements = [];
      
      if (depth === 0) {
        targetElements = selection.elements;
      } else if (depth < 0) {
        const parent = selection.elements[0]?.parentElement;
        if (parent && parent !== document.body && parent !== document.documentElement) {
          let current = parent;
          for (let i = 1; i < Math.abs(depth); i++) {
            current = current?.parentElement;
            if (!current || current === document.body || current === document.documentElement) break;
          }
          if (current) targetElements = [current];
        }
      } else if (depth > 0) {
        const rootElements = selection.elements;
        rootElements.forEach(root => {
          const children = this.getChildrenAtDepth(root, depth);
          targetElements.push(...children);
        });
      }
      
      if (targetElements.length === 0) {
        targetElements = selection.elements;
      }
      
      const { cssStyles, appData } = sm.separateStyles(styles);
      
      let stylesToApply = { ...cssStyles };
      if (onlyChanged && selection.savedStyles) {
        stylesToApply = {};
        Object.entries(cssStyles).forEach(([key, value]) => {
          if (selection.savedStyles[key] !== value) {
            stylesToApply[key] = value;
          }
        });
      }
      
      targetElements.forEach(el => {
        sm.applyStyles(el, stylesToApply, { animate: true, animationDuration: 0.4 });
        
        if (stylesToApply.fontSize || stylesToApply.color) {
          const textChildren = el.querySelectorAll('*');
          textChildren.forEach(child => {
            const textStyles = {};
            if (stylesToApply.fontSize) textStyles.fontSize = stylesToApply.fontSize;
            if (stylesToApply.color) textStyles.color = stylesToApply.color;
            sm.applyStyles(child, textStyles, { animate: false });
          });
        }
      });
      
      if (hoverEffect && hoverEffect !== 'none') {
        this.applyHoverEffect(targetElements, hoverEffect, selectionId);
      } else {
        this.removeHoverEffect(targetElements, selectionId);
      }
      
      if (!selection.appliedStyles) {
        selection.appliedStyles = {};
      }
      Object.assign(selection.appliedStyles, cssStyles);
      
      console.log('StyleWizard: Applied styles to', targetElements.length, 'elements at depth', depth);
    }

    applyHoverEffect(elements, effect, selectionId) {
      const styleId = `sw-hover-effect-${selectionId}`;
      let styleEl = document.getElementById(styleId);
      
      if (!styleEl) {
        styleEl = document.createElement('style');
        styleEl.id = styleId;
        document.head.appendChild(styleEl);
      }
      
      const selectors = elements.map((el, idx) => {
        const uniqueId = `sw-hover-${selectionId}-${idx}`;
        if (!el.id) el.id = uniqueId;
        return `#${el.id}`;
      }).join(', ');
      
      let hoverStyles = '';
      switch (effect) {
        case 'darken':
          hoverStyles = `${selectors}:hover { filter: brightness(0.85); transition: filter 0.2s ease; }`;
          break;
        case 'lighten':
          hoverStyles = `${selectors}:hover { filter: brightness(1.15); transition: filter 0.2s ease; }`;
          break;
        case 'scale':
          hoverStyles = `${selectors} { transition: transform 0.2s ease; } ${selectors}:hover { transform: scale(1.05); }`;
          break;
        case 'lift':
          hoverStyles = `${selectors} { transition: transform 0.2s ease, box-shadow 0.2s ease; } ${selectors}:hover { transform: translateY(-2px); box-shadow: 0 4px 12px rgba(0, 0, 0, 0.15); }`;
          break;
      }
      
      styleEl.textContent = hoverStyles;
    }

    removeHoverEffect(elements, selectionId) {
      const styleId = `sw-hover-effect-${selectionId}`;
      const styleEl = document.getElementById(styleId);
      if (styleEl) {
        styleEl.remove();
      }
    }

    getChildrenAtDepth(root, depth) {
      if (depth === 0) return [root];
      
      let current = [root];
      for (let i = 0; i < depth; i++) {
        const next = [];
        current.forEach(el => {
          const children = Array.from(el.children).filter(child => 
            child !== document.body && 
            child !== document.documentElement &&
            !child.className?.includes?.('sw-')
          );
          if (children.length === 1) {
            next.push(children[0]);
          } else if (children.length > 1) {
            next.push(...children);
          }
        });
        if (next.length === 0) break;
        current = next;
      }
      return current;
    }

    navigateSelectionDOM(selectionId, targetDepth) {
      const selection = this.selections.find(s => s.id === selectionId);
      if (!selection) {
        return { elementsCount: 0, depth: 0 };
      }
      
      if (!this.selectionDepth[selectionId]) {
        this.selectionDepth[selectionId] = 0;
      }
      
      const newDepth = typeof targetDepth === 'number' ? targetDepth : this.selectionDepth[selectionId];
      
      // Validate depth bounds
      const clampedDepth = Math.max(-5, Math.min(5, newDepth));
      
      this.selectionDepth[selectionId] = clampedDepth;
      selection.domDepth = clampedDepth;
      
      let targetElements = [];
      if (clampedDepth === 0) {
        targetElements = selection.elements;
      } else if (clampedDepth < 0) {
        const parent = selection.elements[0]?.parentElement;
        if (parent) {
          let current = parent;
          for (let i = 1; i < Math.abs(clampedDepth); i++) {
            current = current?.parentElement;
            if (!current || current === document.body || current === document.documentElement) break;
          }
          if (current) targetElements = [current];
        }
      } else {
        selection.elements.forEach(root => {
          const children = this.getChildrenAtDepth(root, clampedDepth);
          targetElements.push(...children);
        });
      }
      
      if (targetElements.length > 0) {
        const bounds = this.getElementsBounds(targetElements);
        if (selection.boxElement) {
          selection.boxElement.style.left = `${bounds.left}px`;
          selection.boxElement.style.top = `${bounds.top}px`;
          selection.boxElement.style.width = `${bounds.width}px`;
          selection.boxElement.style.height = `${bounds.height}px`;
        }
      }
      
      return { elementsCount: targetElements.length, depth: clampedDepth };
    }

    getElementsBounds(elements) {
      if (elements.length === 0) return { left: 0, top: 0, width: 0, height: 0 };
      
      const rects = elements.map(el => {
        const r = el.getBoundingClientRect();
        return {
          left: r.left + window.scrollX,
          top: r.top + window.scrollY,
          right: r.left + r.width + window.scrollX,
          bottom: r.top + r.height + window.scrollY
        };
      });
      
      const minLeft = Math.min(...rects.map(r => r.left));
      const minTop = Math.min(...rects.map(r => r.top));
      const maxRight = Math.max(...rects.map(r => r.right));
      const maxBottom = Math.max(...rects.map(r => r.bottom));
      
      return {
        left: minLeft,
        top: minTop,
        width: maxRight - minLeft,
        height: maxBottom - minTop
      };
    }

    saveOriginalStyles(selector) {
      try {
        const elements = document.querySelectorAll(selector);
        elements.forEach(el => {
          if (!this.originalStyles.has(el)) {
            this.originalStyles.set(el, el.getAttribute('style') || '');
          }
        });
      } catch (e) {
        console.log('StyleWizard: Could not save styles for selector', selector);
      }
    }

    restoreAllOriginalStyles() {
      // Remove all AI-applied classes (sw-ai-*) and their inline styles
      document.querySelectorAll('[class*="sw-ai-"]').forEach(el => {
        // Remove AI classes
        const classes = el.className.split(' ').filter(c => !c.startsWith('sw-'));
        el.className = classes.join(' ').trim();
        
        // Remove inline styles if element was modified by AI
        if (this.aiModifiedElements.has(el)) {
          if (this.originalStyles.has(el)) {
            const original = this.originalStyles.get(el);
            if (original) {
              el.setAttribute('style', original);
            } else {
              el.removeAttribute('style');
            }
          } else {
            el.removeAttribute('style');
          }
        }
      });

      // Restore original styles for all elements that were saved
      const allStyled = document.querySelectorAll('[style]');
      allStyled.forEach(el => {
        if (this.originalStyles.has(el)) {
          const original = this.originalStyles.get(el);
          if (original) {
            el.setAttribute('style', original);
          } else {
            el.removeAttribute('style');
          }
        } else if (this.aiModifiedElements.has(el)) {
          // Element was modified by AI but has no original style saved
          el.removeAttribute('style');
        }
      });

      // Remove all other sw-* classes
      document.querySelectorAll('[class*="sw-"]').forEach(el => {
        const classes = el.className.split(' ').filter(c => !c.startsWith('sw-'));
        el.className = classes.join(' ').trim();
      });

      // Remove all injected stylesheets
      const styleSheets = [
        'sw-injected-styles', 
        'sw-focus-styles', 
        'sw-check-styles', 
        'sw-spacing-styles',
        'sw-live-buttons',
        'sw-live-inputs',
        'sw-live-checkboxes',
        'sw-live-spacing',
        'sw-ai-styles'
      ];
      styleSheets.forEach(id => {
        const el = document.getElementById(id);
        if (el) el.remove();
      });

      // Clear tracking maps to free memory
      this.originalStyles = new WeakMap();
      this.aiModifiedElements = new WeakSet();
    }

    startSelection() {
      if (this.isSelecting) return;
      this.isSelecting = true;
      
      this.createOverlay();
      document.body.style.userSelect = 'none';
      document.body.style.cursor = 'crosshair';
      
      this.boundMouseDown = this.onMouseDown.bind(this);
      this.boundMouseMove = this.onMouseMove.bind(this);
      this.boundMouseUp = this.onMouseUp.bind(this);
      this.boundKeyDown = this.onKeyDown.bind(this);
      
      document.addEventListener('mousedown', this.boundMouseDown);
      document.addEventListener('mousemove', this.boundMouseMove);
      document.addEventListener('mouseup', this.boundMouseUp);
      document.addEventListener('keydown', this.boundKeyDown);
    }

    createOverlay() {
      document.querySelectorAll('.sw-selector-overlay, .sw-selection-box:not([data-selection-id]), .sw-selector-instructions').forEach(el => el.remove());
      
      this.overlay = document.createElement('div');
      this.overlay.className = 'sw-selector-overlay';
      document.body.appendChild(this.overlay);

      this.selectionBox = document.createElement('div');
      this.selectionBox.className = 'sw-selection-box';
      document.body.appendChild(this.selectionBox);

      this.instructions = document.createElement('div');
      this.instructions.className = 'sw-selector-instructions';
      this.instructions.innerHTML = `
        <div class="sw-instructions-content">
          <span class="sw-instructions-icon">🎯</span>
          <span>Click and drag to select area #${this.selectionCounter + 1}</span>
          <span class="sw-instructions-hint">ESC to cancel</span>
        </div>
      `;
      document.body.appendChild(this.instructions);
    }

    onMouseDown(e) {
      if (!this.isSelecting) return;
      
      e.preventDefault();
      e.stopPropagation();
      
      this.isDragging = true;
      this.startX = e.clientX;
      this.startY = e.clientY;
      
      this.selectionBox.style.left = `${this.startX + window.scrollX}px`;
      this.selectionBox.style.top = `${this.startY + window.scrollY}px`;
      this.selectionBox.style.width = '0';
      this.selectionBox.style.height = '0';
      this.selectionBox.classList.add('active');
      
      if (this.instructions) {
        this.instructions.remove();
        this.instructions = null;
      }
      
      // Don't clear hoveredElement yet - we need it if this is just a click
    }

    onMouseMove(e) {
      if (!this.isSelecting) return;
      
      if (!this.isDragging) {
        this.highlightElementUnderCursor(e.clientX, e.clientY);
        return;
      }
      
      e.preventDefault();

      const currentX = e.clientX;
      const currentY = e.clientY;
      
      const left = Math.min(this.startX, currentX) + window.scrollX;
      const top = Math.min(this.startY, currentY) + window.scrollY;
      const width = Math.abs(currentX - this.startX);
      const height = Math.abs(currentY - this.startY);
      
      // Clear hovered element if we're actually dragging (not just clicking)
      if (width > 10 || height > 10) {
        this.hoveredElement = null;
      }
      
      this.selectionBox.style.left = `${left}px`;
      this.selectionBox.style.top = `${top}px`;
      this.selectionBox.style.width = `${width}px`;
      this.selectionBox.style.height = `${height}px`;
    }

    highlightElementUnderCursor(x, y) {
      if (this.rafPending) return;
      
      this.rafPending = true;
      requestAnimationFrame(() => {
        this.rafPending = false;
        this.throttledHighlight(x, y);
      });
    }

    doHighlight(x, y) {
      const elements = document.elementsFromPoint(x, y);
      
      // elementsFromPoint returns elements from top (visually) to bottom
      // The first element is the topmost (most specific in DOM hierarchy)
      // We need to find the first element that is not our overlay/extension UI
      let target = null;
      
      // Helper to check if element is our extension UI
      const isExtensionUI = (el) => {
        if (!el) return false;
        // Direct references
        if (el === this.overlay || el === this.selectionBox || el === this.instructions) return true;
        // Check by class names
        if (el.classList?.contains?.('sw-selector-overlay')) return true;
        if (el.classList?.contains?.('sw-selection-box')) return true;
        if (el.classList?.contains?.('sw-selector-instructions')) return true;
        if (typeof el.className === 'string' && el.className.includes('sw-')) return true;
        // Check if element is a child of our UI elements (instructions/selectionBox can contain elements)
        if (this.selectionBox && this.selectionBox !== el && this.selectionBox.contains(el)) return true;
        if (this.instructions && this.instructions !== el && this.instructions.contains(el)) return true;
        return false;
      };
      
      for (const el of elements) {
        // Skip document nodes
        if (el === document.body || el === document.documentElement) continue;
        
        // Skip our extension UI elements
        if (isExtensionUI(el)) continue;
        
        // Check if element is visible and has dimensions
        const style = window.getComputedStyle(el);
        if (style.display === 'none' || style.visibility === 'hidden' || parseFloat(style.opacity) === 0) {
          continue;
        }
        
        const rect = el.getBoundingClientRect();
        if (rect.width === 0 && rect.height === 0) {
          continue;
        }
        
        // Skip elements that take full viewport (likely main/body wrappers)
        const viewportWidth = window.innerWidth;
        const viewportHeight = window.innerHeight;
        const isFullViewport = rect.width >= viewportWidth * 0.95 && rect.height >= viewportHeight * 0.95;
        
        if (isFullViewport) {
          continue;
        }
        
        // This is the topmost valid element (lowest in DOM hierarchy)
        target = el;
        break;
      }
      
      // Store the hovered element for use in click
      this.hoveredElement = target;
      
      // Only update DOM if element changed
      if (target === this.lastHighlighted) return;
      
      // Remove highlight from previous element
      if (this.lastHighlighted) {
        this.lastHighlighted.classList.remove('sw-hover-highlight');
      }
      
      // Add highlight to new element
      if (target) {
        target.classList.add('sw-hover-highlight');
        this.lastHighlighted = target;
      } else {
        this.lastHighlighted = null;
      }
    }

    getSelectedElementsStyles() {
      if (!this.currentSelection?.elements?.length) return null;
      
      const firstEl = this.currentSelection.elements[0];
      const styles = getComputedStyles(firstEl);
      
      const bgColor = rgbToHex(styles.backgroundColor);
      
      return {
        backgroundColor: bgColor || 'transparent',
        color: rgbToHex(styles.color) || '#000000',
        borderRadius: parsePixelValue(styles.borderRadius),
        padding: parsePixelValue(styles.padding),
        fontSize: parsePixelValue(styles.fontSize),
        margin: parsePixelValue(styles.margin),
        boxShadow: styles.boxShadow,
        elementsCount: this.currentSelection.elements.length,
        elementTypes: [...new Set(this.currentSelection.elements.map(el => el.tagName.toLowerCase()))]
      };
    }

    onMouseUp(e) {
      if (!this.isSelecting) return;
      if (!this.isDragging) return;
      this.isDragging = false;
      
      e.preventDefault();
      
      const currentX = e.clientX;
      const currentY = e.clientY;
      
      const width = Math.abs(currentX - this.startX);
      const height = Math.abs(currentY - this.startY);
      
      // It's a click, not a drag - use the hovered element
      if (width < 10 && height < 10) {
        // Use the element that was highlighted on hover
        if (this.hoveredElement) {
          this.selectElement(this.hoveredElement);
        } else {
          this.cancelSelection();
        }
        return;
      }
      
      // It's a drag selection
      const left = Math.min(this.startX, currentX) + window.scrollX;
      const top = Math.min(this.startY, currentY) + window.scrollY;
      
      this.currentSelection = {
        id: ++this.selectionCounter,
        area: { left, top, width, height },
        elements: []
      };
      this.findElementsInArea();
      this.finishSelection();
    }

    selectElement(element) {
      const rect = element.getBoundingClientRect();
      
      this.currentSelection = {
        id: ++this.selectionCounter,
        area: {
          left: rect.left + window.scrollX,
          top: rect.top + window.scrollY,
          width: rect.width,
          height: rect.height
        },
        elements: [element]
      };
      
      // Create selection box if needed
      if (!this.selectionBox) {
        this.selectionBox = document.createElement('div');
        this.selectionBox.className = 'sw-selection-box';
        document.body.appendChild(this.selectionBox);
      }
      
      this.finishSelection();
    }

    findElementsInArea() {
      const { left, top, width, height } = this.currentSelection.area;
      
      const right = left + width;
      const bottom = top + height;
      
      const allElements = document.querySelectorAll('*');
      const elementsInArea = [];
      
      for (const el of allElements) {
        if (el === document.body || el === document.documentElement) continue;
        if (el.className?.includes?.('sw-')) continue;
        if (!this.isVisibleElement(el)) continue;
        
        const rect = el.getBoundingClientRect();
        const elLeft = rect.left + window.scrollX;
        const elTop = rect.top + window.scrollY;
        const elRight = elLeft + rect.width;
        const elBottom = elTop + rect.height;
        
        if (elLeft >= left && elTop >= top && elRight <= right && elBottom <= bottom) {
          elementsInArea.push(el);
        }
      }
      
      if (elementsInArea.length > 0) {
        this.currentSelection.elements = elementsInArea;
        
        const firstRect = elementsInArea[0].getBoundingClientRect();
        const minLeft = Math.min(...elementsInArea.map(el => {
          const r = el.getBoundingClientRect();
          return r.left + window.scrollX;
        }));
        const minTop = Math.min(...elementsInArea.map(el => {
          const r = el.getBoundingClientRect();
          return r.top + window.scrollY;
        }));
        const maxRight = Math.max(...elementsInArea.map(el => {
          const r = el.getBoundingClientRect();
          return r.left + r.width + window.scrollX;
        }));
        const maxBottom = Math.max(...elementsInArea.map(el => {
          const r = el.getBoundingClientRect();
          return r.top + r.height + window.scrollY;
        }));
        
        this.currentSelection.area = {
          left: minLeft,
          top: minTop,
          width: maxRight - minLeft,
          height: maxBottom - minTop
        };
        
        this.selectionBox.style.left = `${this.currentSelection.area.left}px`;
        this.selectionBox.style.top = `${this.currentSelection.area.top}px`;
        this.selectionBox.style.width = `${this.currentSelection.area.width}px`;
        this.selectionBox.style.height = `${this.currentSelection.area.height}px`;
      }
    }

    isVisibleElement(el) {
      const style = window.getComputedStyle(el);
      return style.display !== 'none' && 
             style.visibility !== 'hidden' && 
             style.opacity !== '0' &&
             el.offsetWidth > 0 && 
             el.offsetHeight > 0;
    }

    finishSelection() {
      this.removeEventListeners();
      this.overlay?.remove();
      this.overlay = null;
      this.instructions?.remove();
      this.instructions = null;
      
      document.body.style.userSelect = '';
      document.body.style.cursor = '';
      
      if (this.lastHighlighted) {
        this.lastHighlighted.classList.remove('sw-hover-highlight');
        this.lastHighlighted = null;
      }
      
      this.hoveredElement = null; // Clear hovered element
      this.isSelecting = false;
      
      if (!this.currentSelection?.elements?.length) {
        this.selectionBox?.remove();
        this.selectionBox = null;
        chrome.runtime.sendMessage({ type: 'SELECTION_CANCELLED' });
        return;
      }
      
      // Update selection box to match element
      const { left, top, width, height } = this.currentSelection.area;
      this.selectionBox.style.left = `${left}px`;
      this.selectionBox.style.top = `${top}px`;
      this.selectionBox.style.width = `${width}px`;
      this.selectionBox.style.height = `${height}px`;
      this.selectionBox.classList.remove('active');
      this.selectionBox.classList.add('selected');
      
      // Add resize handles
      this.addResizeHandles(this.selectionBox);
      
      // Highlight the selected element
      this.highlightSelectedElements();
      
      // Store box element reference
      this.currentSelection.boxElement = this.selectionBox;
      
      // Save initial styles for selective application
      const initialStyles = this.getSelectedElementsStyles();
      this.currentSelection.savedStyles = initialStyles ? {
        backgroundColor: initialStyles.backgroundColor,
        color: initialStyles.color,
        borderRadius: initialStyles.borderRadius,
        padding: initialStyles.padding,
        fontSize: initialStyles.fontSize,
        margin: initialStyles.margin,
        boxShadow: initialStyles.boxShadow
      } : {};
      
      // Auto-confirm selection (no toolbar needed)
      this.selections.push(this.currentSelection);
      
      // Keep box visible but create new one for next selection
      this.selectionBox = null;
      
      chrome.runtime.sendMessage({
        type: 'SELECTION_COMPLETE',
        data: {
          id: this.currentSelection.id,
          area: this.currentSelection.area,
          elementsCount: this.currentSelection.elements.length,
          elements: this.getSelectionInfo(this.currentSelection),
          styles: this.getSelectedElementsStyles()
        }
      });
    }

    highlightSelectedElements() {
      const el = this.currentSelection.elements[0];
      if (!el) return;
      
      // Save original styles before modifying
      if (!this.originalStyles.has(el)) {
        this.originalStyles.set(el, el.getAttribute('style') || '');
      }
      
      // Only add data attribute, no visual changes to element itself
      el.classList.add('sw-selected-element');
      el.dataset.swSelectionId = this.currentSelection.id;
      
      // Selection box shows the highlight, not the element
      if (this.selectionBox) {
        this.selectionBox.style.borderColor = '#6366f1';
        this.selectionBox.style.borderWidth = '2px';
        this.selectionBox.style.borderStyle = 'solid';
        this.selectionBox.style.boxShadow = '0 0 0 3px rgba(99, 102, 241, 0.3)';
        this.selectionBox.style.pointerEvents = 'none';
      }
    }

    getSelectionInfo(selection) {
      const summary = {
        id: selection.id,
        total: selection.elements.length,
        breakdown: {},
        selectors: []
      };
      
      selection.elements.forEach(el => {
        const tag = el.tagName.toLowerCase();
        summary.breakdown[tag] = (summary.breakdown[tag] || 0) + 1;
        
        let selector = tag;
        if (el.id) {
          selector = `#${el.id}`;
        } else if (el.className && typeof el.className === 'string') {
          const classes = el.className.split(' ')
            .filter(c => c && !c.startsWith('sw-'))
            .slice(0, 2)
            .join('.');
          if (classes) selector = `${tag}.${classes}`;
        }
        
        if (!summary.selectors.includes(selector)) {
          summary.selectors.push(selector);
        }
      });
      
      const breakdownStr = Object.entries(summary.breakdown)
        .map(([tag, count]) => `${tag}: ${count}`)
        .join(', ');
      
      summary.description = `${summary.total} elements (${breakdownStr})`;
      summary.suggestedSelectors = summary.selectors.slice(0, 10);
      
      return summary;
    }

    getSelectionsInfo() {
      return this.selections.map(sel => this.getSelectionInfo(sel));
    }

    addResizeHandles(boxElement) {
      const handles = ['nw', 'ne', 'sw', 'se', 'n', 's', 'w', 'e'];
      handles.forEach(direction => {
        const handle = document.createElement('div');
        handle.className = `sw-resize-handle ${direction}`;
        handle.dataset.direction = direction;
        boxElement.appendChild(handle);
        
        handle.addEventListener('mousedown', (e) => {
          e.preventDefault();
          e.stopPropagation();
          this.startResize(e, direction, boxElement);
        });
      });
    }

    startResize(e, direction, boxElement) {
      const selection = this.selections.find(s => s.boxElement === boxElement);
      if (!selection || !selection.elements.length) return;
      
      const element = selection.elements[0];
      const parent = element.parentElement;
      if (!parent || parent === document.body || parent === document.documentElement) return;
      
      // Save original styles if not already saved
      if (!this.originalStyles.has(element)) {
        this.originalStyles.set(element, element.getAttribute('style') || '');
      }
      
      // Ensure element has position for proper resizing
      const elementStyle = window.getComputedStyle(element);
      if (elementStyle.position === 'static') {
        element.style.position = 'relative';
      }
      
      const parentRect = parent.getBoundingClientRect();
      const parentStyle = window.getComputedStyle(parent);
      const parentWidth = parentRect.width;
      const parentHeight = parentRect.height;
      const parentWidthValue = parseFloat(parentStyle.width);
      const parentHeightValue = parseFloat(parentStyle.height);
      const usePercent = parentStyle.width.includes('%') || parentStyle.height.includes('%') || 
                        (isNaN(parentWidthValue) && isNaN(parentHeightValue));
      
      const startX = e.clientX;
      const startY = e.clientY;
      const startRect = element.getBoundingClientRect();
      const startLeft = startRect.left;
      const startTop = startRect.top;
      const startWidth = startRect.width;
      const startHeight = startRect.height;
      
      const canResizeParent = this.canResizeParent(parent, element);
      
      const onMouseMove = (e) => {
        const deltaX = e.clientX - startX;
        const deltaY = e.clientY - startY;
        
        let newLeft = startLeft;
        let newTop = startTop;
        let newWidth = startWidth;
        let newHeight = startHeight;
        
        if (direction.includes('w')) {
          newLeft += deltaX;
          newWidth -= deltaX;
        }
        if (direction.includes('e')) {
          newWidth += deltaX;
        }
        if (direction.includes('n')) {
          newTop += deltaY;
          newHeight -= deltaY;
        }
        if (direction.includes('s')) {
          newHeight += deltaY;
        }
        
        const newRight = newLeft + newWidth;
        const newBottom = newTop + newHeight;
        
        if (newLeft < parentRect.left) {
          if (canResizeParent) {
            const parentDelta = parentRect.left - newLeft;
            parent.style.width = `${parentWidth + parentDelta}px`;
            newLeft = parentRect.left;
          } else {
            newLeft = parentRect.left;
            newWidth = newRight - newLeft;
          }
        }
        if (newTop < parentRect.top) {
          if (canResizeParent) {
            const parentDelta = parentRect.top - newTop;
            parent.style.height = `${parentHeight + parentDelta}px`;
            newTop = parentRect.top;
          } else {
            newTop = parentRect.top;
            newHeight = newBottom - newTop;
          }
        }
        if (newRight > parentRect.right) {
          if (canResizeParent) {
            const parentDelta = newRight - parentRect.right;
            parent.style.width = `${parentWidth + parentDelta}px`;
          } else {
            newWidth = parentRect.right - newLeft;
          }
        }
        if (newBottom > parentRect.bottom) {
          if (canResizeParent) {
            const parentDelta = newBottom - parentRect.bottom;
            parent.style.height = `${parentHeight + parentDelta}px`;
          } else {
            newHeight = parentRect.bottom - newTop;
          }
        }
        
        if (newWidth < 10) newWidth = 10;
        if (newHeight < 10) newHeight = 10;
        
        const scrollX = window.scrollX;
        const scrollY = window.scrollY;
        
        const relativeLeft = newLeft - parentRect.left;
        const relativeTop = newTop - parentRect.top;
        
        if (usePercent) {
          const percentWidth = (newWidth / parentRect.width) * 100;
          const percentHeight = (newHeight / parentRect.height) * 100;
          const percentLeft = (relativeLeft / parentRect.width) * 100;
          const percentTop = (relativeTop / parentRect.height) * 100;
          element.style.width = `${percentWidth}%`;
          element.style.height = `${percentHeight}%`;
          if (direction.includes('w') || direction.includes('n')) {
            element.style.left = `${percentLeft}%`;
            element.style.top = `${percentTop}%`;
          }
        } else {
          element.style.width = `${newWidth}px`;
          element.style.height = `${newHeight}px`;
          if (direction.includes('w') || direction.includes('n')) {
            element.style.left = `${relativeLeft}px`;
            element.style.top = `${relativeTop}px`;
          }
        }
        
        boxElement.style.left = `${newLeft + scrollX}px`;
        boxElement.style.top = `${newTop + scrollY}px`;
        boxElement.style.width = `${newWidth}px`;
        boxElement.style.height = `${newHeight}px`;
        
        // Update selection area
        selection.area = {
          left: newLeft + scrollX,
          top: newTop + scrollY,
          width: newWidth,
          height: newHeight
        };
      };
      
      const onMouseUp = () => {
        document.removeEventListener('mousemove', onMouseMove);
        document.removeEventListener('mouseup', onMouseUp);
      };
      
      document.addEventListener('mousemove', onMouseMove);
      document.addEventListener('mouseup', onMouseUp);
    }

    canResizeParent(parent, element) {
      const children = Array.from(parent.children).filter(child => 
        child !== element && 
        child !== document.body && 
        child !== document.documentElement &&
        !child.className?.includes?.('sw-')
      );
      
      if (children.length === 0) return true;
      if (children.length === 1) {
        const parentStyle = window.getComputedStyle(parent);
        const display = parentStyle.display;
        if (display === 'flex' || display === 'grid') {
          return false;
        }
        return true;
      }
      return false;
    }

    removeSelection(id) {
      const index = this.selections.findIndex(s => s.id === id);
      if (index === -1) return;
      
      const selection = this.selections[index];
      
      // Remove hover effects
      this.removeHoverEffect(selection.elements, id);
      
      // Restore original styles before removing
      selection.elements.forEach(el => {
        if (this.originalStyles.has(el)) {
          const original = this.originalStyles.get(el);
          if (original) {
            el.setAttribute('style', original);
          } else {
            el.removeAttribute('style');
          }
        }
        
        // Also restore children that might have been styled
        const children = el.querySelectorAll('*');
        children.forEach(child => {
          if (this.originalStyles.has(child)) {
            const original = this.originalStyles.get(child);
            if (original) {
              child.setAttribute('style', original);
            } else {
              child.removeAttribute('style');
            }
          }
        });
        
        el.classList.remove('sw-selected-element');
        delete el.dataset.swSelectionId;
        el.style.outline = '';
        el.style.outlineOffset = '';
      });
      
      selection.boxElement?.remove();
      selection.toolbarElement?.remove();
      
      // Clean up depth tracking
      delete this.selectionDepth[id];
      
      this.selections.splice(index, 1);
      
      chrome.runtime.sendMessage({
        type: 'SELECTION_REMOVED',
        data: { id, selections: this.getSelectionsInfo() }
      });
    }

    restoreSelection(selectionData) {
      if (!selectionData || !selectionData.id) {
        console.warn('Invalid selection data');
        return;
      }
      
      try {
        console.log('Restoring selection:', selectionData.id);
        
        let element = null;
        
        if (selectionData.selector) {
          try {
            element = document.querySelector(selectionData.selector);
          } catch (e) {
            console.warn('Failed to find element by selector:', selectionData.selector);
          }
        }
        
        if (!element && selectionData.area) {
          const { left, top, width, height } = selectionData.area || {};
          if (typeof left === 'number' && typeof top === 'number') {
            const centerX = left - window.scrollX + (width || 0) / 2;
            const centerY = top - window.scrollY + (height || 0) / 2;
            
            if (centerX >= 0 && centerY >= 0 && centerX <= window.innerWidth && centerY <= window.innerHeight) {
              const elements = document.elementsFromPoint(centerX, centerY);
              element = elements?.find(el => 
                el !== document.body && 
                el !== document.documentElement &&
                !el.className?.includes?.('sw-') &&
                this.isVisibleElement(el)
              );
            }
          }
        }
        
        if (!element) {
          console.warn('Could not restore selection - element not found for id:', selectionData.id);
          return;
        }
      
      // Get current element bounds
      const rect = element.getBoundingClientRect();
      const area = {
        left: rect.left + window.scrollX,
        top: rect.top + window.scrollY,
        width: rect.width,
        height: rect.height
      };
      
      // Create selection box
      const boxElement = document.createElement('div');
      boxElement.className = 'sw-selection-box selected';
      boxElement.style.left = `${area.left}px`;
      boxElement.style.top = `${area.top}px`;
      boxElement.style.width = `${area.width}px`;
      boxElement.style.height = `${area.height}px`;
      
      if (selectionData.color) {
        boxElement.style.borderColor = selectionData.color;
        const rgb = this.hexToRgb(selectionData.color);
        if (rgb) {
          boxElement.style.boxShadow = `0 0 0 3px rgba(${rgb.r}, ${rgb.g}, ${rgb.b}, 0.3)`;
        }
      }
      
      document.body.appendChild(boxElement);
      
      // Add resize handles
      this.addResizeHandles(boxElement);
      
      // Create selection object
      const selection = {
        id: selectionData.id,
        area: area,
        elements: [element],
        boxElement: boxElement,
        savedStyles: selectionData.savedStyles || {},
        domDepth: selectionData.domDepth || 0
      };
      
      // Mark element
      element.dataset.swSelectionId = selectionData.id;
      
      // Add to selections array FIRST (before applying styles)
      this.selections.push(selection);
      
      // Update counter and depth tracking
      if (selectionData.id >= this.selectionCounter) {
        this.selectionCounter = selectionData.id;
      }
      this.selectionDepth[selectionData.id] = selectionData.domDepth || 0;
      
      if (selectionData.appliedStyles && Object.keys(selectionData.appliedStyles).length > 0) {
        const hoverEffect = selectionData.appliedStyles.hoverEffect || null;
        this.applyStylesToSelection(selectionData.id, selectionData.appliedStyles, false, hoverEffect);
      }
      
      if (selectionData.visible === false) {
          this.toggleSelectionVisibility(selectionData.id, false);
        }
        
        console.log('Selection restored:', selectionData.id);
      } catch (error) {
        console.error('Error restoring selection:', error);
      }
    }

    hexToRgb(hex) {
      const result = /^#?([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i.exec(hex);
      return result ? {
        r: parseInt(result[1], 16),
        g: parseInt(result[2], 16),
        b: parseInt(result[3], 16)
      } : null;
    }

    clearCurrentSelection() {
      if (this.currentSelection) {
        this.currentSelection.elements.forEach(el => {
          el.classList.remove('sw-selected-element');
          delete el.dataset.swSelectionId;
          el.style.outline = '';
          el.style.outlineOffset = '';
        });
        
        this.selectionBox?.remove();
        this.selectionBox = null;
        this.toolbar?.remove();
        this.toolbar = null;
        
        this.currentSelection = null;
      }
    }

    toggleSelectionVisibility(selectionId, visible, styles = null) {
      const selection = this.selections.find(s => s.id === selectionId);
      if (!selection) return;
      
      const sm = window.styleManager;
      
      if (visible) {
        if (selection.boxElement) {
          selection.boxElement.style.display = '';
        }
        
        if (styles) {
          const { cssStyles } = sm.separateStyles(styles);
          selection.elements.forEach(el => {
            sm.applyStyles(el, cssStyles, { animate: true });
          });
        } else if (selection.appliedStyles) {
          selection.elements.forEach(el => {
            sm.applyStyles(el, selection.appliedStyles, { animate: true });
          });
        }
      } else {
        if (selection.boxElement) {
          selection.boxElement.style.display = 'none';
        }
        
        selection.elements.forEach(el => {
          sm.restoreOriginalStyle(el);
          
          const children = el.querySelectorAll('*');
          children.forEach(child => {
            sm.restoreOriginalStyle(child);
          });
        });
      }
    }

    hideSelectionHighlight(selectionId) {
      const selection = this.selections.find(s => s.id === selectionId);
      if (selection?.boxElement) {
        selection.boxElement.style.opacity = '0';
      }
    }

    showSelectionHighlight(selectionId) {
      const selection = this.selections.find(s => s.id === selectionId);
      if (selection?.boxElement) {
        selection.boxElement.style.opacity = '1';
      }
    }

    clearAllSelections() {
      this.clearCurrentSelection();
      
      this.selections.forEach(selection => {
        selection.elements.forEach(el => {
          el.classList.remove('sw-selected-element');
          delete el.dataset.swSelectionId;
          el.style.outline = '';
          el.style.outlineOffset = '';
        });
        selection.boxElement?.remove();
        selection.toolbarElement?.remove();
      });
      
      this.selections = [];
      this.selectionCounter = 0;
      
      chrome.runtime.sendMessage({ type: 'ALL_SELECTIONS_CLEARED' });
    }

    cancelSelection() {
      this.removeEventListeners();
      
      this.overlay?.remove();
      this.selectionBox?.remove();
      this.instructions?.remove();
      
      this.overlay = null;
      this.selectionBox = null;
      this.instructions = null;
      
      document.body.style.userSelect = '';
      document.body.style.cursor = '';
      
      if (this.lastHighlighted) {
        this.lastHighlighted.classList.remove('sw-hover-highlight');
        this.lastHighlighted = null;
      }
      
      this.hoveredElement = null; // Clear hovered element
      this.isSelecting = false;
      this.isDragging = false;
      
      chrome.runtime.sendMessage({ type: 'SELECTION_CANCELLED' });
    }

    removeEventListeners() {
      document.removeEventListener('mousedown', this.boundMouseDown);
      document.removeEventListener('mousemove', this.boundMouseMove);
      document.removeEventListener('mouseup', this.boundMouseUp);
      document.removeEventListener('keydown', this.boundKeyDown);
    }

    onKeyDown(e) {
      if (e.key === 'Escape') {
        this.cancelSelection();
      }
    }
  }

  window.styleWizardSelector = new StyleWizardSelector();
} else {
  console.log('AI Style Wizard content script already loaded, skipping');
}
