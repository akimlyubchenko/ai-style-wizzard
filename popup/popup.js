class StyleWizard {
  constructor() {
    this.currentSlide = 0;
    this.totalSlides = 4;
    this.useClasses = false;
    this.selectedColor = '#6366f1';
    this.currentAction = 'button-color';
    this.apiSettings = {
      provider: 'anthropic-opus',
      apiKey: '',
      customEndpoint: ''
    };
  }

  async init() {
    this.cacheElements();
    await this.loadApiSettings();
    this.bindEvents();
    this.createDots();
    this.updateSlider();
    this.updateModeLabels();
  }

  cacheElements() {
    this.sliderTrack = document.getElementById('sliderTrack');
    this.prevBtn = document.getElementById('prevBtn');
    this.nextBtn = document.getElementById('nextBtn');
    this.dotsContainer = document.getElementById('sliderDots');
    this.styleModeToggle = document.getElementById('styleMode');
    this.colorInput = document.getElementById('colorInput');
    this.colorHex = document.getElementById('colorHex');
    this.applyBtn = document.getElementById('applyBtn');
    this.resetBtn = document.getElementById('resetBtn');
    this.status = document.getElementById('status');
    this.cards = document.querySelectorAll('.scenario-card');
    this.modeLabels = document.querySelectorAll('.mode-label');
    
    this.aiPrompt = document.getElementById('aiPrompt');
    this.aiSendBtn = document.getElementById('aiSendBtn');
    this.aiSuggestions = document.getElementById('aiSuggestions');
    this.suggestionChips = document.querySelectorAll('.suggestion-chip');
    this.apiKeyInput = document.getElementById('apiKeyInput');
  }

  loadApiSettings() {
    return new Promise(resolve => {
      chrome.storage.local.get(['apiSettings'], (result) => {
        if (result.apiSettings) {
          this.apiSettings = { ...this.apiSettings, ...result.apiSettings };
        }
        if (this.apiKeyInput) this.apiKeyInput.value = this.apiSettings.apiKey || '';
        resolve();
      });
    });
  }

  saveApiSettings() {
    if (this.apiKeyInput) this.apiSettings.apiKey = this.apiKeyInput.value.trim();
    chrome.storage.local.set({ apiSettings: this.apiSettings });
  }

  bindEvents() {
    this.prevBtn.addEventListener('click', () => this.navigate(-1));
    this.nextBtn.addEventListener('click', () => this.navigate(1));
    
    this.styleModeToggle.addEventListener('change', (e) => {
      this.useClasses = e.target.checked;
      this.updateModeLabels();
      this.animateModeSwitch();
    });

    this.colorInput.addEventListener('input', (e) => {
      this.selectedColor = e.target.value;
      this.colorHex.value = e.target.value;
    });

    this.colorHex.addEventListener('input', (e) => {
      const hex = e.target.value;
      if (/^#[0-9A-Fa-f]{6}$/.test(hex)) {
        this.selectedColor = hex;
        this.colorInput.value = hex;
      }
    });

    this.applyBtn.addEventListener('click', () => this.applyChanges());
    this.resetBtn.addEventListener('click', () => this.resetChanges());

    this.cards.forEach((card, index) => {
      card.addEventListener('click', () => {
        this.goToSlide(index);
        this.currentAction = card.dataset.action;
        this.updateActiveCard();
      });
    });

    document.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowLeft') this.navigate(-1);
      if (e.key === 'ArrowRight') this.navigate(1);
    });

    if (this.apiKeyInput) {
      this.apiKeyInput.addEventListener('change', () => this.saveApiSettings());
      this.apiKeyInput.addEventListener('blur', () => this.saveApiSettings());
    }
    this.aiSendBtn.addEventListener('click', () => this.sendAIPrompt());
    this.aiPrompt.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) {
        this.sendAIPrompt();
      }
    });

    this.suggestionChips.forEach(chip => {
      chip.addEventListener('click', () => {
        this.aiPrompt.value = chip.dataset.prompt;
        this.aiPrompt.focus();
      });
    });

  }

  createDots() {
    this.dotsContainer.innerHTML = '';
    for (let i = 0; i < this.totalSlides; i++) {
      const dot = document.createElement('div');
      dot.className = `slider-dot${i === 0 ? ' active' : ''}`;
      dot.addEventListener('click', () => this.goToSlide(i));
      this.dotsContainer.appendChild(dot);
    }
    this.dots = this.dotsContainer.querySelectorAll('.slider-dot');
  }

  navigate(direction) {
    const newSlide = this.currentSlide + direction;
    if (newSlide >= 0 && newSlide < this.totalSlides) {
      this.currentSlide = newSlide;
      this.currentAction = this.cards[newSlide].dataset.action;
      this.updateSlider();
      this.updateActiveCard();
    }
  }

  goToSlide(index) {
    this.currentSlide = index;
    this.updateSlider();
  }

  updateSlider() {
    const cardWidth = this.sliderTrack.querySelector('.scenario-card').offsetWidth + 12;
    this.sliderTrack.style.transform = `translateX(-${this.currentSlide * cardWidth}px)`;
    
    this.prevBtn.disabled = this.currentSlide === 0;
    this.nextBtn.disabled = this.currentSlide === this.totalSlides - 1;

    this.dots.forEach((dot, i) => {
      dot.classList.toggle('active', i === this.currentSlide);
    });
  }

  updateActiveCard() {
    this.cards.forEach((card, i) => {
      card.classList.toggle('active', i === this.currentSlide);
    });
  }

  updateModeLabels() {
    this.modeLabels.forEach(label => {
      const mode = label.dataset.mode;
      label.classList.toggle('active', 
        (mode === 'class' && this.useClasses) || 
        (mode === 'inline' && !this.useClasses)
      );
    });
  }

  animateModeSwitch() {
    const cards = document.querySelectorAll('.scenario-card');
    cards.forEach((card, i) => {
      card.style.animation = 'none';
      card.offsetHeight;
      card.style.animation = `slideIn 0.3s ease ${i * 50}ms both`;
    });
  }

  async sendAIPrompt() {
    if (this.apiKeyInput) this.apiSettings.apiKey = this.apiKeyInput.value.trim();
    if (!this.apiSettings.apiKey) {
      this.setStatus('Set your API key first', 'error');
      return;
    }
    const prompt = this.aiPrompt.value.trim();
    if (!prompt) {
      this.setStatus('Enter a prompt first', 'error');
      return;
    }

    this.aiSendBtn.classList.add('loading');
    this.setStatus('AI is thinking...', 'pending');

    try {
      const response = await this.callAI(prompt);
      await this.applyAIResponse(response);
      this.setStatus('AI changes applied!', 'success');
    } catch (error) {
      console.error('AI Error:', error);
      this.setStatus(error.message || 'AI request failed', 'error');
    } finally {
      this.aiSendBtn.classList.remove('loading');
    }
  }

  async callAI(prompt) {
    return new Promise((resolve, reject) => {
      chrome.runtime.sendMessage({
        type: 'AI_REQUEST',
        data: {
          provider: this.apiSettings.provider,
          apiKey: this.apiSettings.apiKey,
          prompt: prompt,
          customEndpoint: this.apiSettings.customEndpoint
        }
      }, response => {
        if (chrome.runtime.lastError) {
          reject(new Error(chrome.runtime.lastError.message));
          return;
        }
        if (response.error) {
          reject(new Error(response.error));
          return;
        }
        resolve(response);
      });
    });
  }

  async applyAIResponse(config) {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    
    await chrome.scripting.executeScript({
      target: { tabId: tab.id },
      func: this.injectStyles,
      args: [config, this.useClasses]
    });
  }

  async applyChanges() {
    this.applyBtn.classList.add('loading');
    this.setStatus('Applying changes...', 'pending');

    try {
      const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
      
      const actionConfig = this.getActionConfig();
      
      await chrome.scripting.executeScript({
        target: { tabId: tab.id },
        func: this.injectStyles,
        args: [actionConfig, this.useClasses]
      });

      this.setStatus('Changes applied!', 'success');
    } catch (error) {
      console.error('Error:', error);
      this.setStatus('Error applying changes', 'error');
    } finally {
      this.applyBtn.classList.remove('loading');
    }
  }

  getActionConfig() {
    const configs = {
      'button-color': {
        selector: 'button, [type="button"], [type="submit"], .btn, .button',
        styles: {
          backgroundColor: this.selectedColor,
          borderColor: this.selectedColor,
          color: this.getContrastColor(this.selectedColor),
          transition: 'all 0.3s ease'
        },
        className: 'sw-button-styled'
      },
      'text-enhance': {
        selector: 'p, span, div',
        styles: {
          lineHeight: '1.6',
          letterSpacing: '0.01em'
        },
        className: 'sw-text-enhanced'
      },
      'spacing-fix': {
        selector: 'section, article, .container, main',
        styles: {
          padding: '24px',
          marginBottom: '16px'
        },
        className: 'sw-spacing-fixed'
      },
      'dark-mode': {
        selector: 'body',
        styles: {
          backgroundColor: '#1a1a2e',
          color: '#eaeaea',
          transition: 'all 0.5s ease'
        },
        className: 'sw-dark-mode'
      }
    };

    return configs[this.currentAction];
  }

  injectStyles(config, useClasses) {
    const elements = document.querySelectorAll(config.selector);
    
    if (useClasses) {
      let styleSheet = document.getElementById('sw-injected-styles');
      if (!styleSheet) {
        styleSheet = document.createElement('style');
        styleSheet.id = 'sw-injected-styles';
        document.head.appendChild(styleSheet);
      }
      
      const cssRules = Object.entries(config.styles)
        .map(([key, value]) => {
          const cssKey = key.replace(/([A-Z])/g, '-$1').toLowerCase();
          return `${cssKey}: ${value} !important;`;
        })
        .join('\n  ');
      
      const rule = `.${config.className} {\n  ${cssRules}\n}`;
      
      if (!styleSheet.textContent.includes(config.className)) {
        styleSheet.textContent += rule + '\n';
      }
      
      elements.forEach(el => {
        el.classList.add(config.className);
        el.style.transition = 'all 0.3s ease';
      });
    } else {
      elements.forEach(el => {
        Object.entries(config.styles).forEach(([key, value]) => {
          el.style[key] = value;
        });
      });
    }

    return { applied: elements.length };
  }

  async resetChanges() {
    this.setStatus('Resetting...', 'pending');

    try {
      const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
      
      await chrome.scripting.executeScript({
        target: { tabId: tab.id },
        func: () => {
          const styleSheet = document.getElementById('sw-injected-styles');
          if (styleSheet) styleSheet.remove();
          
          const classes = ['sw-button-styled', 'sw-text-enhanced', 'sw-spacing-fixed', 'sw-dark-mode'];
          document.querySelectorAll('[class*="sw-"]').forEach(el => {
            classes.forEach(cls => el.classList.remove(cls));
          });
          
          document.querySelectorAll('[class*="sw-ai-"]').forEach(el => {
            el.className = el.className.replace(/sw-ai-[\w-]+/g, '').trim();
          });
          
          document.querySelectorAll('[style]').forEach(el => {
            el.removeAttribute('style');
          });
        }
      });

      this.setStatus('Reset complete!', 'success');
    } catch (error) {
      console.error('Error:', error);
      this.setStatus('Error resetting', 'error');
    }
  }

  getContrastColor(hexColor) {
    const r = parseInt(hexColor.slice(1, 3), 16);
    const g = parseInt(hexColor.slice(3, 5), 16);
    const b = parseInt(hexColor.slice(5, 7), 16);
    const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
    return luminance > 0.5 ? '#000000' : '#ffffff';
  }

  setStatus(message, type) {
    this.status.textContent = message;
    this.status.className = `status ${type}`;
    
    if (type === 'success' || type === 'error') {
      setTimeout(() => {
        this.status.textContent = 'Ready';
        this.status.className = 'status';
      }, 3000);
    }
  }
}

document.addEventListener('DOMContentLoaded', async () => {
  const w = new StyleWizard();
  await w.init();
});
