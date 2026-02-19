class StyleWizardPanel {
  constructor() {
    this.selections = []; // All stored selections
    this.activeSelectionId = null; // Currently active selection for editing
    this.revisions = []; // History revisions (max 50)
    this.currentRevisionIndex = -1; // Current position in revisions
    this.promptsHistory = []; // History of AI prompts and responses
    this.currentExportFormat = 'css';
    this.isSelecting = false;
    this.currentDomain = null; // Current domain for filtering selections
    this.isRestoringRevision = false; // Flag to prevent saving during restore
    
    this.colors = ['#6366f1', '#22c55e', '#f59e0b', '#ef4444', '#8b5cf6', '#06b6d4'];
    
    this.apiSettings = {
      provider: 'anthropic',
      apiKey: ''
    };

    this.shadowValues = {
      none: 'none',
      sm: '0 1px 2px rgba(0,0,0,0.1)',
      md: '0 4px 6px rgba(0,0,0,0.1)',
      lg: '0 10px 15px rgba(0,0,0,0.15)',
      glow: '0 0 20px rgba(99,102,241,0.4)'
    };

    this.init();
  }

  async init() {
    this.cacheElements();
    await this.loadApiSettings();
    this.initTagify();
    this.bindEvents();
    await this.updateCurrentDomain();
    this.loadSelections();
    this.resetRevisions();
    this.loadPromptsHistory();
    this.listenForSelectionMessages();
    this.listenForTabChanges();
  }

  initTagify() {
    if (!this.aiPrompt || typeof Tagify === 'undefined') return;
    
    this.tagify = new Tagify(this.aiPrompt, {
      mode: 'mix',
      pattern: /@/,
      tagTextProp: 'text',
      enforceWhitelist: true,
      whitelist: [],
      dropdown: {
        enabled: 1,
        position: 'text',
        mapValueTo: 'text',
        highlightFirst: true,
        maxItems: 10
      },
      templates: {
        tag: function(tagData) {
          return `<tag title="${tagData.selector || ''}" 
                      contenteditable="false" 
                      spellcheck="false" 
                      class="tagify__tag" 
                      ${this.getAttributes(tagData)}>
            <x title="remove" class="tagify__tag__removeBtn"></x>
            <div><span class="tagify__tag-text">${tagData.text}</span></div>
          </tag>`;
        },
        dropdownItem: function(tagData) {
          return `<div ${this.getAttributes(tagData)} class="tagify__dropdown__item">
            <span class="tag-id">${tagData.text}</span>
            <span class="tag-label">${tagData.label || ''}</span>
          </div>`;
        }
      }
    });

    this.tagify.on('input', (e) => {
      const value = e.detail.value;
      if (value.includes('@')) {
        this.updateTagifyWhitelist();
      }
    });
  }

  updateTagifyWhitelist() {
    if (!this.tagify) return;
    
    const whitelist = this.selections.map(sel => ({
      value: `@${sel.id}`,
      text: `@${sel.id}`,
      label: `${sel.tag} - ${sel.selector}`,
      selector: sel.selector,
      id: sel.id
    }));
    
    this.tagify.whitelist = whitelist;
  }

  getPromptValue() {
    if (!this.tagify) return this.aiPrompt.value.trim();
    return this.tagify.DOM.input.textContent.trim();
  }

  clearPrompt() {
    if (this.tagify) {
      this.tagify.removeAllTags();
      this.tagify.DOM.input.textContent = '';
    } else {
      this.aiPrompt.value = '';
    }
  }

  setPromptValue(text) {
    if (this.tagify) {
      this.tagify.removeAllTags();
      this.tagify.DOM.input.textContent = text;
    } else {
      this.aiPrompt.value = text;
    }
  }

  getDomainFromUrl(url) {
    try {
      const urlObj = new URL(url);
      return urlObj.hostname;
    } catch (e) {
      return null;
    }
  }

  async updateCurrentDomain() {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (tab && tab.url) {
      this.currentDomain = this.getDomainFromUrl(tab.url);
    }
  }

  listenForTabChanges() {
    chrome.tabs.onActivated.addListener(async () => {
      this._injectedTabs?.clear();
      await this.updateCurrentDomain();
      this.loadSelections();
      this.resetRevisions();
      this.loadPromptsHistory();
    });
    
    chrome.tabs.onUpdated.addListener(async (tabId, changeInfo, tab) => {
      if (changeInfo.status === 'complete') {
        this._injectedTabs?.delete(tabId);
        if (tab.active) {
          await this.updateCurrentDomain();
          this.loadSelections();
          this.resetRevisions();
          this.loadPromptsHistory();
        }
      }
    });
  }

  cacheElements() {
    this.selectAreaBtn = document.getElementById('selectAreaBtn');
    this.clearAllBtn = document.getElementById('clearAllBtn');
    this.selectionsList = document.getElementById('selectionsList');
    
    this.styleControls = document.getElementById('styleControls');
    this.noSelection = document.getElementById('noSelection');
    
    this.domNavigation = document.getElementById('domNavigation');
    this.domNavSlider = document.getElementById('domNavSlider');
    this.domNavIndicator = document.getElementById('domNavIndicator');
    
    this.bgColor = document.getElementById('bgColor');
    this.bgColorHex = document.getElementById('bgColorHex');
    this.textColor = document.getElementById('textColor');
    this.textColorHex = document.getElementById('textColorHex');
    this.borderRadius = document.getElementById('borderRadius');
    this.borderRadiusValue = document.getElementById('borderRadiusValue');
    this.fontSize = document.getElementById('fontSize');
    this.fontSizeValue = document.getElementById('fontSizeValue');
    this.horizontalAlignGroup = document.getElementById('horizontalAlignGroup');
    this.verticalAlignGroup = document.getElementById('verticalAlignGroup');
    this.hoverEffectGroup = document.getElementById('hoverEffectGroup');
    this.shadow = document.getElementById('shadow');
    this.saveToHistoryBtn = document.getElementById('saveToHistoryBtn');
    
    this.currentHorizontalAlign = '';
    this.currentVerticalAlign = '';
    this.currentHoverEffect = 'none';
    
    this.aiPrompt = document.getElementById('aiPrompt');
    this.aiSendBtn = document.getElementById('aiSendBtn');
    this.apiKeyInput = document.getElementById('apiKeyInput');
    
    this.historyBackBtn = document.getElementById('historyBackBtn');
    this.historyForwardBtn = document.getElementById('historyForwardBtn');
    this.promptsList = document.getElementById('promptsList');
    this.promptsCount = document.getElementById('promptsCount');
    
    this.resetBtn = document.getElementById('resetBtn');
    this.exportBtn = document.getElementById('exportBtn');
    
    this.exportModal = document.getElementById('exportModal');
    this.closeExportModal = document.getElementById('closeExportModal');
    this.exportCode = document.getElementById('exportCode');
    this.copyExportBtn = document.getElementById('copyExportBtn');
    this.downloadExportBtn = document.getElementById('downloadExportBtn');
    
    this.status = document.getElementById('status');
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
    this.selectAreaBtn.addEventListener('click', () => this.startSelection());
    this.clearAllBtn.addEventListener('click', () => this.clearAllSelections());
    
    this.bindColorSync(this.bgColor, this.bgColorHex);
    this.bindColorSync(this.textColor, this.textColorHex);
    
    this.bindSlider(this.borderRadius, this.borderRadiusValue, 'px');
    this.bindSlider(this.fontSize, this.fontSizeValue, 'px');
    
    // Live style changes - apply immediately
    const applyNow = () => this.applyLiveStyles();
    
    this.bgColor.addEventListener('input', applyNow);
    this.bgColorHex.addEventListener('input', applyNow);
    this.textColor.addEventListener('input', applyNow);
    this.textColorHex.addEventListener('input', applyNow);
    this.borderRadius.addEventListener('input', applyNow);
    this.fontSize.addEventListener('input', applyNow);
    this.shadow.addEventListener('change', applyNow);
    
    // Horizontal align buttons
    this.horizontalAlignGroup?.querySelectorAll('.align-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        this.horizontalAlignGroup.querySelectorAll('.align-btn').forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        this.currentHorizontalAlign = btn.dataset.value || '';
        applyNow();
      });
    });
    
    // Vertical align buttons
    this.verticalAlignGroup?.querySelectorAll('.align-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        this.verticalAlignGroup.querySelectorAll('.align-btn').forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        this.currentVerticalAlign = btn.dataset.value || '';
        applyNow();
      });
    });
    
    // Hover effect buttons
    this.hoverEffectGroup?.querySelectorAll('.hover-effect-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        this.hoverEffectGroup.querySelectorAll('.hover-effect-btn').forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        this.currentHoverEffect = btn.dataset.value || 'none';
        applyNow();
      });
    });
    
    // Hide highlight while dragging sliders to see changes
    const sliders = [this.borderRadius, this.fontSize];
    const colorInputs = [this.bgColor, this.textColor];
    
    [...sliders, ...colorInputs].forEach(input => {
      input.addEventListener('mousedown', () => this.hideHighlight());
      input.addEventListener('mouseup', () => this.showHighlight());
      input.addEventListener('mouseleave', () => this.showHighlight());
    });
    
    this.saveToHistoryBtn.addEventListener('click', () => this.saveCurrentToHistory());
    
    // DOM Navigation
    this.isUpdatingSlider = false;
    this.domNavSlider.addEventListener('input', (e) => {
      if (this.isUpdatingSlider) return;
      const targetDepth = parseInt(e.target.value);
      this.navigateDOMToDepth(targetDepth);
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
    
    document.querySelectorAll('.prompt-chip').forEach(chip => {
      chip.addEventListener('click', () => {
        this.setPromptValue(chip.dataset.prompt);
        this.sendAIPrompt();
      });
    });
    
    this.historyBackBtn?.addEventListener('click', () => this.goBack());
    this.historyForwardBtn?.addEventListener('click', () => this.goForward());
    this.resetBtn.addEventListener('click', () => this.resetAll());
    this.exportBtn.addEventListener('click', () => this.openExportModal());
    
    this.closeExportModal?.addEventListener('click', () => this.closeExport());
    document.querySelector('.modal-backdrop')?.addEventListener('click', () => this.closeExport());
    document.querySelectorAll('.export-tab').forEach(tab => {
      tab.addEventListener('click', () => {
        if (!tab.disabled) {
          document.querySelectorAll('.export-tab').forEach(t => t.classList.remove('active'));
          tab.classList.add('active');
          this.currentExportFormat = tab.dataset.format;
          this.updateExportPreview();
        }
      });
    });
    this.copyExportBtn?.addEventListener('click', () => this.copyExport());
    this.downloadExportBtn?.addEventListener('click', () => this.downloadExport());
  }

  debounce(fn, ms) {
    let timer;
    return (...args) => {
      clearTimeout(timer);
      timer = setTimeout(() => fn.apply(this, args), ms);
    };
  }

  bindColorSync(picker, input) {
    picker.addEventListener('input', () => {
      input.value = picker.value;
    });
    input.addEventListener('input', () => {
      if (/^#[0-9A-Fa-f]{6}$/.test(input.value)) {
        picker.value = input.value;
      }
    });
  }

  bindSlider(slider, display, unit) {
    slider.addEventListener('input', () => {
      display.textContent = `${slider.value}${unit}`;
    });
  }

  listenForSelectionMessages() {
    chrome.runtime.onMessage.addListener((message) => {
      console.log('Message received:', message.type, message.data);
      
      if (message.type === 'SELECTION_COMPLETE') {
        this.onSelectionComplete(message.data);
      } else if (message.type === 'SELECTION_CANCELLED') {
        this.onSelectionCancelled();
      }
    });
  }

  // ==================== Selection Management ====================

  async startSelection() {
    if (this.isSelecting) {
      await this.cancelSelection();
      return;
    }

    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (!tab) {
      this.setStatus('No active tab', 'error');
      return;
    }

    try {
      await this.injectContentScriptIfNeeded(tab.id);
      await this.sendMessage(tab.id, { type: 'START_SELECTION' });
      
      this.isSelecting = true;
      this.selectAreaBtn.classList.add('selecting');
      this.selectAreaBtn.querySelector('span').textContent = 'Cancel';
      this.setStatus('Click on an element to select', 'pending');
    } catch (error) {
      console.error('Selection error:', error);
      this.setStatus('Failed to start selection', 'error');
    }
  }

  async cancelSelection() {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (tab) {
      try {
        await this.sendMessage(tab.id, { type: 'CANCEL_SELECTION' });
      } catch (e) {}
    }
    
    this.isSelecting = false;
    this.selectAreaBtn.classList.remove('selecting');
    this.selectAreaBtn.querySelector('span').textContent = 'Select Element';
    this.setStatus('Selection cancelled', 'info');
  }

  onSelectionComplete(data) {
    console.log('Selection complete:', data);
    
    this.isSelecting = false;
    this.selectAreaBtn.classList.remove('selecting');
    this.selectAreaBtn.querySelector('span').textContent = 'Select Element';
    
    const elementType = data.styles?.elementTypes?.[0] || 'element';
    const selector = data.elements?.suggestedSelectors?.[0] || elementType;
    
    const originalBgColor = data.styles?.backgroundColor;
    const originalColor = data.styles?.color;
    const originalBorderRadius = data.styles?.borderRadius;
    const originalFontSize = data.styles?.fontSize;
    const originalBoxShadow = data.styles?.boxShadow;
    
    const selection = {
      id: data.id,
      domain: this.currentDomain,
      tag: elementType,
      selector: selector,
      area: data.area,
      color: originalBgColor || '#6366f1',
      visible: true,
      domDepth: 0,
      originalStyles: {
        backgroundColor: originalBgColor,
        color: originalColor,
        borderRadius: originalBorderRadius,
        fontSize: originalFontSize,
        boxShadow: originalBoxShadow
      },
      appliedStyles: {},
      styles: {
        backgroundColor: originalBgColor,
        color: originalColor,
        borderRadius: originalBorderRadius,
        fontSize: originalFontSize,
        boxShadow: originalBoxShadow
      }
    };
    
    this.selections.push(selection);
    this.saveSelections();
    
    this.setActiveSelection(selection.id);
    
    this.renderSelectionsList();
    this.setStatus(`Selected: ${elementType}`, 'success');
    
    this.saveRevision(`Selected: ${elementType}`);
  }

  onSelectionCancelled() {
    this.isSelecting = false;
    this.selectAreaBtn.classList.remove('selecting');
    this.selectAreaBtn.querySelector('span').textContent = 'Select Element';
    this.setStatus('Ready', 'info');
  }

  setActiveSelection(id) {
    this.activeSelectionId = id;
    const selection = this.selections.find(s => s.id === id);
    
    if (selection) {
      const styles = selection.styles || selection.originalStyles || {};
      
      const bgColor = styles.backgroundColor === 'transparent' || !styles.backgroundColor ? '#ffffff' : styles.backgroundColor;
      this.bgColor.value = bgColor;
      this.bgColorHex.value = bgColor;
      this.textColor.value = styles.color || '#000000';
      this.textColorHex.value = styles.color || '#000000';
      this.borderRadius.value = styles.borderRadius || 0;
      this.borderRadiusValue.textContent = `${styles.borderRadius || 0}px`;
      this.fontSize.value = styles.fontSize || 16;
      this.fontSizeValue.textContent = `${styles.fontSize || 16}px`;
      
      const hAlign = selection.styles.justifyContent || selection.styles.textAlign || '';
      this.currentHorizontalAlign = hAlign;
      this.horizontalAlignGroup?.querySelectorAll('.align-btn').forEach(btn => {
        btn.classList.toggle('active', btn.dataset.value === hAlign);
      });
      
      const vAlign = selection.styles.alignItems || '';
      this.currentVerticalAlign = vAlign;
      this.verticalAlignGroup?.querySelectorAll('.align-btn').forEach(btn => {
        btn.classList.toggle('active', btn.dataset.value === vAlign);
      });
      
      const hoverEffect = selection.styles.hoverEffect || 'none';
      this.currentHoverEffect = hoverEffect;
      this.hoverEffectGroup?.querySelectorAll('.hover-effect-btn').forEach(btn => {
        btn.classList.toggle('active', btn.dataset.value === hoverEffect);
      });
      
      // Show controls and DOM navigation
      this.styleControls.style.display = 'flex';
      this.domNavigation.style.display = 'flex';
      this.noSelection.style.display = 'none';
      
      // Update DOM navigation indicator
      this.updateDOMNavigation();
      
      // Load current alignment values from element
      this.loadAlignmentValues(id);
    } else {
      this.activeSelectionId = null;
      this.styleControls.style.display = 'none';
      this.domNavigation.style.display = 'none';
      this.noSelection.style.display = 'flex';
    }
    
    this.renderSelectionsList();
  }

  async toggleSelectionVisibility(id) {
    const selection = this.selections.find(s => s.id === id);
    if (!selection) return;
    
    selection.visible = !selection.visible;
    this.saveSelections();
    this.renderSelectionsList();
    
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (tab) {
      try {
        await this.injectContentScriptIfNeeded(tab.id);
        
        const stylesToSend = selection.visible ? this.getAppliedStylesOnly(selection) : null;
        
        await this.sendMessage(tab.id, {
          type: 'TOGGLE_SELECTION_VISIBILITY',
          selectionId: id,
          visible: selection.visible,
          styles: stylesToSend
        });
      } catch (e) {
        console.error('Toggle visibility error:', e);
      }
    }
  }

  getAppliedStylesOnly(selection) {
    if (!selection.appliedStyles || Object.keys(selection.appliedStyles).length === 0) {
      return null;
    }
    
    const formatted = {};
    
    Object.entries(selection.appliedStyles).forEach(([key, value]) => {
      if (value === undefined || value === null || value === '') return;
      
      if (['hoverEffect', 'targetSelection', 'className', 'description'].includes(key)) {
        return;
      }
      
      formatted[key] = value;
    });
    
    return Object.keys(formatted).length > 0 ? formatted : null;
  }

  async removeSelection(id) {
    const index = this.selections.findIndex(s => s.id === id);
    if (index === -1) return;
    
    this.selections.splice(index, 1);
    this.saveSelections();
    
    if (this.activeSelectionId === id) {
      this.setActiveSelection(this.selections[0]?.id || null);
    }
    
    this.renderSelectionsList();
    
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (tab) {
      try {
        await this.injectContentScriptIfNeeded(tab.id);
        await this.sendMessage(tab.id, { type: 'REMOVE_SELECTION', id });
      } catch (e) {
        console.error('Remove selection error:', e);
      }
    }
    
    this.setStatus('Selection removed', 'info');
  }

  async clearAllSelections() {
    this.selections = [];
    this.activeSelectionId = null;
    this.saveSelections();
    this.renderSelectionsList();
    
    this.styleControls.style.display = 'none';
    this.noSelection.style.display = 'flex';
    
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (tab) {
      try {
        await this.sendMessage(tab.id, { type: 'CLEAR_ALL_SELECTIONS' });
      } catch (e) {}
    }
    
    this.setStatus('All selections cleared', 'info');
  }

  renderSelectionsList() {
    if (!this.selectionsList) return;
    
    if (this.selections.length === 0) {
      this.selectionsList.innerHTML = '';
      return;
    }
    
    this.selectionsList.innerHTML = this.selections.map(sel => `
      <div class="selection-item ${sel.id === this.activeSelectionId ? 'active' : ''} ${!sel.visible ? 'hidden' : ''}" 
           data-id="${sel.id}">
        <div class="selection-item-color" style="background: ${sel.color}"></div>
        <div class="selection-item-info">
          <div class="selection-item-tag">${sel.tag}</div>
          <div class="selection-item-selector">${sel.selector}</div>
        </div>
        <div class="selection-item-actions">
          <button class="selection-item-btn toggle" title="${sel.visible ? 'Hide' : 'Show'}">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
              ${sel.visible 
                ? '<path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/>'
                : '<path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24"/><line x1="1" y1="1" x2="23" y2="23"/>'
              }
            </svg>
          </button>
          <button class="selection-item-btn delete" title="Remove">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
              <path d="M18 6L6 18M6 6l12 12"/>
            </svg>
          </button>
        </div>
      </div>
    `).join('');
    
    // Bind events
    this.selectionsList.querySelectorAll('.selection-item').forEach(item => {
      const id = parseInt(item.dataset.id);
      
      item.addEventListener('click', (e) => {
        if (!e.target.closest('.selection-item-btn')) {
          this.setActiveSelection(id);
        }
      });
      
      item.querySelector('.toggle')?.addEventListener('click', (e) => {
        e.stopPropagation();
        this.toggleSelectionVisibility(id);
      });
      
      item.querySelector('.delete')?.addEventListener('click', (e) => {
        e.stopPropagation();
        this.removeSelection(id);
      });
    });
    
    this.updateTagifyWhitelist();
  }

  // ==================== Highlight Control ====================

  async hideHighlight() {
    if (!this.activeSelectionId) return;
    
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (tab) {
      try {
        await this.sendMessage(tab.id, {
          type: 'HIDE_SELECTION_HIGHLIGHT',
          selectionId: this.activeSelectionId
        });
      } catch (e) {}
    }
  }

  async showHighlight() {
    if (!this.activeSelectionId) return;
    
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (tab) {
      try {
        await this.sendMessage(tab.id, {
          type: 'SHOW_SELECTION_HIGHLIGHT',
          selectionId: this.activeSelectionId
        });
      } catch (e) {}
    }
  }

  // ==================== Style Application ====================

  async applyLiveStyles() {
    if (!this.activeSelectionId) return;
    
    const selection = this.selections.find(s => s.id === this.activeSelectionId);
    if (!selection) return;
    
    const original = selection.originalStyles || {};
    const changedStyles = {};
    
    const currentBgColor = this.bgColor.value;
    const currentColor = this.textColor.value;
    const currentBorderRadius = parseInt(this.borderRadius.value);
    const currentFontSize = parseInt(this.fontSize.value);
    const currentBoxShadow = this.shadowValues[this.shadow.value] || 'none';
    
    if (currentBgColor !== original.backgroundColor && currentBgColor !== '#ffffff') {
      changedStyles.backgroundColor = currentBgColor;
    }
    if (currentColor !== original.color) {
      changedStyles.color = currentColor;
    }
    if (currentBorderRadius !== original.borderRadius) {
      changedStyles.borderRadius = currentBorderRadius;
    }
    if (currentFontSize !== original.fontSize) {
      changedStyles.fontSize = currentFontSize;
    }
    if (currentBoxShadow !== 'none' && currentBoxShadow !== original.boxShadow) {
      changedStyles.boxShadow = currentBoxShadow;
    }
    if (this.currentHorizontalAlign) {
      const hAlign = this.currentHorizontalAlign;
      if (['left', 'center', 'right'].includes(hAlign)) {
        changedStyles.textAlign = hAlign;
      } else {
        changedStyles.justifyContent = hAlign;
      }
    }
    if (this.currentVerticalAlign) {
      changedStyles.alignItems = this.currentVerticalAlign;
    }
    if (this.currentHoverEffect && this.currentHoverEffect !== 'none') {
      changedStyles.hoverEffect = this.currentHoverEffect;
    }
    
    selection.appliedStyles = changedStyles;
    
    selection.styles = {
      ...original,
      ...changedStyles
    };
    
    selection.color = currentBgColor;
    
    this.saveSelections();
    this.renderSelectionsList();
    
    const stylesToApply = {};
    if (changedStyles.backgroundColor) stylesToApply.backgroundColor = changedStyles.backgroundColor;
    if (changedStyles.color) stylesToApply.color = changedStyles.color;
    if (changedStyles.borderRadius !== undefined) stylesToApply.borderRadius = `${changedStyles.borderRadius}px`;
    if (changedStyles.fontSize !== undefined) stylesToApply.fontSize = `${changedStyles.fontSize}px`;
    if (changedStyles.boxShadow) stylesToApply.boxShadow = changedStyles.boxShadow;
    if (changedStyles.textAlign) stylesToApply.textAlign = changedStyles.textAlign;
    if (changedStyles.justifyContent) stylesToApply.justifyContent = changedStyles.justifyContent;
    if (changedStyles.alignItems) stylesToApply.alignItems = changedStyles.alignItems;
    
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (!tab) return;
    
    try {
      await this.sendMessage(tab.id, {
        type: 'APPLY_STYLES_TO_SELECTION',
        selectionId: this.activeSelectionId,
        styles: stylesToApply,
        hoverEffect: this.currentHoverEffect,
        onlyChanged: true
      });
      
      clearTimeout(this.revisionSaveTimer);
      this.revisionSaveTimer = setTimeout(() => {
        this.saveRevision('Style change');
      }, 1000);
    } catch (error) {
      console.error('Apply styles error:', error);
    }
  }

  async navigateDOM(direction) {
    if (!this.activeSelectionId) return;
    
    const selection = this.selections.find(s => s.id === this.activeSelectionId);
    if (!selection) return;
    
    const currentDepth = selection.domDepth || 0;
    let newDepth = currentDepth;
    
    if (direction === 'up') {
      newDepth = currentDepth - 1;
    } else if (direction === 'down') {
      newDepth = currentDepth + 1;
    }
    
    await this.navigateDOMToDepth(newDepth);
  }

  async navigateDOMToDepth(targetDepth) {
    if (!this.activeSelectionId) return;
    
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (!tab) return;
    
    try {
      const result = await this.sendMessage(tab.id, {
        type: 'NAVIGATE_SELECTION_DOM',
        selectionId: this.activeSelectionId,
        targetDepth: targetDepth
      });
      
      if (result) {
        this.updateDOMNavigation(result.depth, result.elementsCount);
      }
    } catch (error) {
      console.error('DOM navigation error:', error);
    }
  }

  updateDOMNavigation(depth = null, elementsCount = null) {
    if (!this.activeSelectionId) return;
    
    const selection = this.selections.find(s => s.id === this.activeSelectionId);
    if (!selection) return;
    
    if (depth === null) {
      depth = selection.domDepth || 0;
    }
    
    this.domNavIndicator.textContent = depth;
    
    this.isUpdatingSlider = true;
    this.domNavSlider.value = depth;
    this.isUpdatingSlider = false;
  }

  async loadAlignmentValues(selectionId) {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (!tab) return;
    
    try {
      await this.injectContentScriptIfNeeded(tab.id);
      const response = await this.sendMessage(tab.id, {
        type: 'GET_SELECTION_ALIGNMENT',
        selectionId: selectionId
      });
      
      if (response) {
        if (response.justifyContent) {
          this.currentHorizontalAlign = response.justifyContent;
          this.horizontalAlignGroup?.querySelectorAll('.align-btn').forEach(btn => {
            btn.classList.toggle('active', btn.dataset.value === response.justifyContent);
          });
        } else if (response.textAlign) {
          this.currentHorizontalAlign = response.textAlign;
          this.horizontalAlignGroup?.querySelectorAll('.align-btn').forEach(btn => {
            btn.classList.toggle('active', btn.dataset.value === response.textAlign);
          });
        }
        
        if (response.alignItems) {
          this.currentVerticalAlign = response.alignItems;
          this.verticalAlignGroup?.querySelectorAll('.align-btn').forEach(btn => {
            btn.classList.toggle('active', btn.dataset.value === response.alignItems);
          });
        }
      }
    } catch (e) {
      console.warn('Failed to load alignment values:', e);
    }
  }

  async saveCurrentToHistory() {
    await this.saveRevision('Manual save');
    this.setStatus('Saved to history', 'success');
  }

  // ==================== AI ====================

  async sendAIPrompt() {
    if (this.apiKeyInput) this.apiSettings.apiKey = this.apiKeyInput.value.trim();
    if (!this.apiSettings.apiKey) {
      this.setStatus('Set your API key first', 'error');
      return;
    }
    const prompt = this.getPromptValue();
    if (!prompt) return;

    this.aiSendBtn.classList.add('loading');
    this.setStatus('AI is thinking...', 'pending');

    try {
      const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
      if (!tab) throw new Error('No active tab');

      const pageContext = await this.getPageContext(tab.id);
      
      pageContext.selectionsInfo = this.selections.map(s => ({
        id: s.id,
        tag: s.tag,
        selector: s.selector,
        currentStyles: s.styles || {},
        description: `${s.tag} element`
      }));
      
      if (this.activeSelectionId) {
        const selection = this.selections.find(s => s.id === this.activeSelectionId);
        if (selection) {
          pageContext.activeSelection = {
            id: selection.id,
            tag: selection.tag,
            currentStyles: selection.styles || {}
          };
        }
      }

      const response = await chrome.runtime.sendMessage({
        type: 'AI_REQUEST_WITH_CONTEXT',
        data: {
          provider: this.apiSettings.provider,
          apiKey: this.apiSettings.apiKey,
          prompt,
          pageContext
        }
      });

      console.log('🤖 AI Raw Response:', response);
      console.log('🤖 AI Response (JSON):', JSON.stringify(response, null, 2));

      if (response.error) throw new Error(response.error);

      await this.applyAIStyles(response, tab.id, prompt);
      
      this.clearPrompt();
      this.setStatus('AI styles applied!', 'success');
    } catch (error) {
      console.error('AI Error:', error);
      this.setStatus(`AI Error: ${error.message}`, 'error');
    } finally {
      this.aiSendBtn.classList.remove('loading');
    }
  }

  async getPageContext(tabId) {
    try {
      const results = await chrome.scripting.executeScript({
        target: { tabId },
        func: () => {
          const elements = [];
          const designPatterns = {
            colors: new Set(),
            borderRadius: new Set(),
            padding: new Set(),
            fontSize: new Set(),
            fontFamily: new Set()
          };
          
          document.querySelectorAll('button, input, a, .btn, .card, h1, h2, h3, p, div, section').forEach((el, i) => {
            if (i < 30) {
              const style = window.getComputedStyle(el);
              const bgColor = style.backgroundColor;
              const textColor = style.color;
              const borderRadius = style.borderRadius;
              const padding = style.padding;
              const fontSize = style.fontSize;
              const fontFamily = style.fontFamily;
              
              if (bgColor && bgColor !== 'rgba(0, 0, 0, 0)' && bgColor !== 'transparent') {
                designPatterns.colors.add(bgColor);
              }
              if (textColor && textColor !== 'rgba(0, 0, 0, 0)') {
                designPatterns.colors.add(textColor);
              }
              if (borderRadius && borderRadius !== '0px') {
                designPatterns.borderRadius.add(borderRadius);
              }
              if (padding && padding !== '0px') {
                designPatterns.padding.add(padding);
              }
              if (fontSize) {
                designPatterns.fontSize.add(fontSize);
              }
              if (fontFamily) {
                designPatterns.fontFamily.add(fontFamily.split(',')[0].trim());
              }
              
              elements.push({
                tag: el.tagName.toLowerCase(),
                classes: el.className,
                id: el.id
              });
            }
          });
          
          return {
            url: window.location.href,
            title: document.title,
            elements: elements.map(e => `<${e.tag}${e.id ? ` id="${e.id}"` : ''}${e.classes ? ` class="${e.classes}"` : ''}>`).join('\n'),
            designPatterns: {
              colors: Array.from(designPatterns.colors).slice(0, 10),
              borderRadius: Array.from(designPatterns.borderRadius).slice(0, 5),
              padding: Array.from(designPatterns.padding).slice(0, 5),
              fontSize: Array.from(designPatterns.fontSize).slice(0, 5),
              fontFamily: Array.from(designPatterns.fontFamily).slice(0, 3)
            }
          };
        }
      });
      return results[0].result;
    } catch {
      return { url: '', title: '', elements: '', designPatterns: {} };
    }
  }

  async createElementFromAI(tabId, change, promptClassName) {
    await chrome.scripting.executeScript({
      target: { tabId },
      func: (elementType, parentSelector, insertPosition, styles, content, className, promptClassName) => {
        const parent = document.querySelector(parentSelector) || document.body;
        const newEl = document.createElement(elementType || 'div');
        const finalClassName = promptClassName || className || `sw-ai-element-${Date.now()}`;
        const styleId = `sw-ai-styles-${finalClassName}`;
        
        if (content) {
          newEl.innerHTML = content;
        }
        
        newEl.className = finalClassName;
        if (className && className !== finalClassName) {
          newEl.classList.add(className);
        }
        
        // Create style tag for this element
        let styleEl = document.getElementById(styleId);
        if (!styleEl) {
          styleEl = document.createElement('style');
          styleEl.id = styleId;
          styleEl.setAttribute('data-sw-prompt-class', finalClassName);
          document.head.appendChild(styleEl);
        }
        
        const baseCSS = Object.entries(styles || {}).map(([prop, value]) => {
          const cssProp = prop.replace(/([A-Z])/g, '-$1').toLowerCase();
          return `  ${cssProp}: ${value};`;
        }).join('\n');
        
        const transitionCSS = `  transition: all 0.4s ease;`;
        const initialCSS = `  opacity: 0;\n  transform: translateY(20px);`;
        
        styleEl.textContent = `.${finalClassName} {\n${baseCSS}\n${transitionCSS}\n${initialCSS}\n}`;
        
        if (insertPosition === 'beforebegin') {
          parent.parentNode.insertBefore(newEl, parent);
        } else if (insertPosition === 'afterbegin') {
          parent.insertBefore(newEl, parent.firstChild);
        } else if (insertPosition === 'beforeend') {
          parent.appendChild(newEl);
        } else if (insertPosition === 'afterend') {
          parent.parentNode.insertBefore(newEl, parent.nextSibling);
        } else {
          parent.appendChild(newEl);
        }
        
        requestAnimationFrame(() => {
          newEl.style.opacity = '1';
          newEl.style.transform = 'translateY(0)';
        });
        
        return {
          id: newEl.id || null,
          className: newEl.className,
          tag: newEl.tagName.toLowerCase()
        };
      },
      args: [
        change.elementType || 'div',
        change.parentSelector || 'body',
        change.insertPosition || 'beforeend',
        change.styles || {},
        change.content || '',
        change.className || '',
        promptClassName
      ]
    });

    try {
      await this.sendMessage(tabId, {
        type: 'MARK_AI_MODIFIED',
        selector: promptClassName ? `.${promptClassName}` : (change.className ? `.${change.className}` : change.elementType || 'div')
      });
    } catch (e) {
      console.warn('Failed to mark AI-modified elements:', e);
    }
  }

  async applyStylesWithAnimation(tabId, selector, styles, className, hoverStyles = null, promptClassName = null) {
    await chrome.scripting.executeScript({
      target: { tabId },
      func: (selector, styles, className, hoverStyles, promptClassName) => {
        const elements = document.querySelectorAll(selector);
        const transitionDuration = 0.4;
        const finalClassName = promptClassName || className || `sw-ai-style-${Date.now()}`;
        const styleId = `sw-ai-styles-${finalClassName}`;
        
        const parseColor = (color) => {
          if (!color || color === 'transparent') return null;
          const rgbMatch = color.match(/^rgba?\((\d+),\s*(\d+),\s*(\d+)/);
          if (rgbMatch) return { r: parseInt(rgbMatch[1]), g: parseInt(rgbMatch[2]), b: parseInt(rgbMatch[3]) };
          if (color.startsWith('#')) {
            const hex = color.slice(1);
            if (hex.length === 3) return { r: parseInt(hex[0]+hex[0],16), g: parseInt(hex[1]+hex[1],16), b: parseInt(hex[2]+hex[2],16) };
            if (hex.length === 6) return { r: parseInt(hex.slice(0,2),16), g: parseInt(hex.slice(2,4),16), b: parseInt(hex.slice(4,6),16) };
          }
          return null;
        };
        
        const getLuminance = (c) => {
          if (!c) return 0;
          const [rs,gs,bs] = [c.r,c.g,c.b].map(x => { x = x/255; return x <= 0.03928 ? x/12.92 : Math.pow((x+0.055)/1.055, 2.4); });
          return 0.2126*rs + 0.7152*gs + 0.0722*bs;
        };
        
        const getContrast = (c1, c2) => {
          const l1 = getLuminance(c1), l2 = getLuminance(c2);
          return (Math.max(l1,l2)+0.05) / (Math.min(l1,l2)+0.05);
        };
        
        const getBgColor = (el) => {
          let e = el;
          while (e && e !== document.body) {
            const bg = window.getComputedStyle(e).backgroundColor;
            const p = parseColor(bg);
            if (p && (p.r !== 0 || p.g !== 0 || p.b !== 0 || bg.includes('255'))) {
              const a = bg.match(/rgba\([^)]+,\s*([\d.]+)\)/);
              if (!a || parseFloat(a[1]) > 0.1) return p;
            }
            e = e.parentElement;
          }
          return { r: 255, g: 255, b: 255 };
        };
        
        const safeStyles = { ...styles };
        if (safeStyles.color && elements.length > 0) {
          const textColor = parseColor(safeStyles.color);
          const bgColor = safeStyles.backgroundColor ? parseColor(safeStyles.backgroundColor) : getBgColor(elements[0]);
          if (textColor && bgColor && getContrast(textColor, bgColor) < 4.5) {
            const bgLum = getLuminance(bgColor);
            safeStyles.color = bgLum > 0.5 ? '#1f2937' : '#f3f4f6';
            console.log('AI Style: Adjusted text color for readability');
          }
        }
        
        let styleEl = document.getElementById(styleId);
        if (!styleEl) {
          styleEl = document.createElement('style');
          styleEl.id = styleId;
          styleEl.setAttribute('data-sw-prompt-class', finalClassName);
          document.head.appendChild(styleEl);
        }
        
        const baseCSS = Object.entries(safeStyles || {}).map(([prop, value]) => {
          const cssProp = prop.replace(/([A-Z])/g, '-$1').toLowerCase();
          return `  ${cssProp}: ${value};`;
        }).join('\n');
        
        const hoverCSS = hoverStyles ? Object.entries(hoverStyles).map(([prop, value]) => {
          const cssProp = prop.replace(/([A-Z])/g, '-$1').toLowerCase();
          return `  ${cssProp}: ${value};`;
        }).join('\n') : '';
        
        const propertiesToAnimate = Object.keys(safeStyles || {}).filter(prop => {
          return ['backgroundColor', 'color', 'borderRadius', 'padding', 'margin', 'fontSize', 
                  'width', 'height', 'opacity', 'transform', 'boxShadow', 'border', 
                  'backdropFilter', 'filter'].includes(prop);
        });
        
        const transitionProps = propertiesToAnimate.map(p => {
          const cssProp = p.replace(/([A-Z])/g, '-$1').toLowerCase();
          return `${cssProp} ${transitionDuration}s ease`;
        });
        
        if (hoverStyles) {
          Object.keys(hoverStyles).forEach(p => {
            const cssProp = p.replace(/([A-Z])/g, '-$1').toLowerCase();
            transitionProps.push(`${cssProp} ${transitionDuration}s ease`);
          });
        }
        
        const transitionCSS = transitionProps.length > 0 
          ? `  transition: ${transitionProps.join(', ')}, all ${transitionDuration}s ease;`
          : '';
        
        let cssText = `.${finalClassName} {\n${baseCSS}\n${transitionCSS}\n}`;
        
        if (hoverCSS) {
          cssText += `\n\n.${finalClassName}:hover {\n${hoverCSS}\n}`;
        }
        
        styleEl.textContent = cssText;
        
        // Apply class to elements with animation
        elements.forEach(el => {
          el.style.transition = `all ${transitionDuration}s ease`;
          el.style.opacity = '0.8';
          
          el.classList.add(finalClassName);
          
          requestAnimationFrame(() => {
            el.style.opacity = '1';
            setTimeout(() => {
              el.style.transition = '';
            }, transitionDuration * 1000);
          });
        });
        
        return { className: finalClassName, styleId: styleId };
      },
      args: [selector, styles, className, hoverStyles, promptClassName]
    });

    try {
      await this.sendMessage(tabId, {
        type: 'MARK_AI_MODIFIED',
        selector: selector,
        promptClassName: promptClassName
      });
    } catch (e) {
      console.warn('Failed to mark AI-modified elements:', e);
    }
    
    await new Promise(resolve => setTimeout(resolve, 450));
  }

  async applyAIStyles(response, tabId, prompt) {
    const changes = Array.isArray(response) ? response : [response];
    const promptId = Date.now();
    const promptClassName = `sw-ai-prompt-${promptId}`;
    
    console.log('📦 applyAIStyles - changes count:', changes.length);
    console.log('📦 applyAIStyles - changes:', changes);
    
    const promptHistory = {
      id: promptId,
      prompt: prompt,
      response: response,
      className: promptClassName,
      timestamp: new Date().toISOString(),
      visible: true
    };
    
    this.addPromptToHistory(promptHistory);
    
    await this.saveRevision(`AI: ${prompt.substring(0, 30)}...`);
    
    for (const change of changes) {
      console.log('🔄 Processing change:', change);
      console.log('🔄 Action type:', change.action);
      
      if (change.action === 'smartStyle' && change.calls) {
        console.log('✅ Executing smartStyle with calls:', change.calls);
        await this.executeSmartStyleCalls(tabId, change.calls, change.targetSelection, promptClassName);
        console.log('SmartStyle applied:', change.description || 'Style changes');
      } else if (change.action === 'useTools' && change.tools) {
        const targetSelectionId = change.targetSelection || this.activeSelectionId;
        if (targetSelectionId) {
          const selection = this.selections.find(s => s.id === targetSelectionId);
          if (selection) {
            Object.entries(change.tools).forEach(([key, value]) => {
              if (key === 'backgroundColor') {
                this.bgColor.value = value;
                this.bgColorHex.value = value;
              } else if (key === 'color') {
                this.textColor.value = value;
                this.textColorHex.value = value;
              } else if (key === 'borderRadius') {
                this.borderRadius.value = value;
                this.borderRadiusValue.textContent = `${value}px`;
              } else if (key === 'fontSize') {
                this.fontSize.value = value;
                this.fontSizeValue.textContent = `${value}px`;
              } else if (key === 'margin') {
              } else if (key === 'boxShadow') {
                this.shadow.value = value;
              } else if (key === 'justifyContent' || key === 'textAlign') {
                this.currentHorizontalAlign = value;
                this.horizontalAlignGroup?.querySelectorAll('.align-btn').forEach(btn => {
                  btn.classList.toggle('active', btn.dataset.value === value);
                });
              } else if (key === 'alignItems') {
                this.currentVerticalAlign = value;
                this.verticalAlignGroup?.querySelectorAll('.align-btn').forEach(btn => {
                  btn.classList.toggle('active', btn.dataset.value === value);
                });
              }
            });
            
            await this.applyLiveStyles();
          }
        }
      } else if (change.action === 'applyCSS' && change.styles) {
        const targetSelector = change.targetSelection 
          ? (this.selections.find(s => s.id === change.targetSelection)?.selector || change.selector)
          : (this.activeSelectionId 
            ? `.sw-selected-element[data-sw-selection-id="${this.activeSelectionId}"]`
            : change.selector);
        
        await this.applyStylesWithAnimation(tabId, targetSelector, change.styles, change.className, change.hoverStyles, promptClassName);
      } else if (change.action === 'createElement') {
        await this.createElementFromAI(tabId, change, promptClassName);
      } else if (change.selector && change.styles) {
        const targetSelector = this.activeSelectionId 
          ? `.sw-selected-element[data-sw-selection-id="${this.activeSelectionId}"]`
          : change.selector;
        
        await this.applyStylesWithAnimation(tabId, targetSelector, change.styles, change.className, change.hoverStyles, promptClassName);
      }
    }
  }

  async executeSmartStyleCalls(tabId, calls, targetSelection = null, promptClassName = null) {
    console.log('🎯 executeSmartStyleCalls - input calls:', calls);
    
    try {
      await this.injectContentScriptIfNeeded(tabId);
      
      const processedCalls = calls.map(call => {
        const processed = { ...call };
        
        if (targetSelection && processed.args && processed.args[0]) {
          const selector = processed.args[0];
          if (typeof selector === 'string' && !selector.includes('sw-selected-element')) {
            if (selector === '@selection' || selector === '@active') {
              processed.args[0] = `.sw-selected-element[data-sw-selection-id="${targetSelection}"]`;
            }
          }
        }
        
        return processed;
      });
      
      console.log('🎯 executeSmartStyleCalls - processed calls:', processedCalls);
      
      const response = await this.sendMessage(tabId, {
        type: 'SMART_STYLE_BATCH',
        calls: processedCalls,
        promptClassName: promptClassName
      });
      
      console.log('🎯 executeSmartStyleCalls - response:', response);
      
      if (response.success) {
        console.log('✅ SmartStyleCore batch executed:', response.results);
        return response.results;
      } else {
        console.error('❌ SmartStyleCore batch failed:', response.error);
        return null;
      }
    } catch (error) {
      console.error('Failed to execute SmartStyle calls:', error);
      return null;
    }
  }

  async callSmartStyleMethod(tabId, method, args = []) {
    try {
      await this.injectContentScriptIfNeeded(tabId);
      
      const response = await this.sendMessage(tabId, {
        type: 'SMART_STYLE_CALL',
        method,
        args
      });
      
      if (response.success) {
        console.log(`SmartStyleCore.${method} executed:`, response.result);
        return response.result;
      } else {
        console.error(`SmartStyleCore.${method} failed:`, response.error);
        return null;
      }
    } catch (error) {
      console.error(`Failed to call SmartStyleCore.${method}:`, error);
      return null;
    }
  }

  async analyzeElementWithSmartStyle(tabId, selector) {
    try {
      await this.injectContentScriptIfNeeded(tabId);
      
      const response = await this.sendMessage(tabId, {
        type: 'ANALYZE_ELEMENT',
        selector
      });
      
      return response;
    } catch (error) {
      console.error('Failed to analyze element:', error);
      return { success: false, error: error.message };
    }
  }

  // ==================== Prompts History ====================

  addPromptToHistory(promptHistory) {
    this.promptsHistory.unshift(promptHistory);
    this.renderPromptsHistory();
    this.savePromptsHistory();
  }

  renderPromptsHistory() {
    if (!this.promptsCount || !this.promptsList) return;
    
    this.promptsCount.textContent = this.promptsHistory.length;
    
    if (this.promptsHistory.length === 0) {
      this.promptsList.innerHTML = '<div class="prompts-empty">No prompts yet</div>';
      return;
    }
    
    this.promptsList.innerHTML = this.promptsHistory.map(item => {
      const date = new Date(item.timestamp);
      const timeStr = date.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' });
      const promptPreview = item.prompt.length > 60 ? item.prompt.substring(0, 60) + '...' : item.prompt;
      
      return `
        <div class="prompt-item ${!item.visible ? 'hidden' : ''}" data-id="${item.id}">
          <div class="prompt-item-header">
            <div class="prompt-item-info">
              <div class="prompt-item-text">${promptPreview}</div>
              <div class="prompt-item-time">${timeStr}</div>
            </div>
            <div class="prompt-item-actions">
              <button class="prompt-item-btn toggle" title="${item.visible ? 'Hide' : 'Show'}" data-id="${item.id}">
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                  ${item.visible 
                    ? '<path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/>'
                    : '<path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24"/><line x1="1" y1="1" x2="23" y2="23"/>'
                  }
                </svg>
              </button>
              <button class="prompt-item-btn delete" title="Delete" data-id="${item.id}">
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                  <path d="M3 6h18M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/>
                </svg>
              </button>
            </div>
          </div>
        </div>
      `;
    }).join('');
    
    this.promptsList.querySelectorAll('.prompt-item-btn.toggle').forEach(btn => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        this.togglePromptVisibility(parseInt(btn.dataset.id));
      });
    });
    
    this.promptsList.querySelectorAll('.prompt-item-btn.delete').forEach(btn => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        this.removePrompt(parseInt(btn.dataset.id));
      });
    });
  }

  async togglePromptVisibility(promptId) {
    const prompt = this.promptsHistory.find(p => p.id === promptId);
    if (!prompt || !prompt.className) return;
    
    prompt.visible = !prompt.visible;
    this.savePromptsHistory();
    this.renderPromptsHistory();
    
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (tab) {
      try {
        await this.injectContentScriptIfNeeded(tab.id);
        
        if (prompt.visible && prompt.response) {
          await this.reapplyPromptStyles(tab.id, prompt);
        } else {
          await this.sendMessage(tab.id, {
            type: 'HIDE_PROMPT_STYLES',
            className: prompt.className
          });
        }
      } catch (e) {
        console.error('Toggle prompt visibility error:', e);
      }
    }
  }

  async reapplyPromptStyles(tabId, prompt) {
    const changes = Array.isArray(prompt.response) ? prompt.response : [prompt.response];
    
    for (const change of changes) {
      if (change.action === 'smartStyle' && change.calls) {
        await this.executeSmartStyleCalls(tabId, change.calls, change.targetSelection, prompt.className);
      } else if (change.action === 'applyCSS' && change.styles) {
        const targetSelector = change.targetSelection 
          ? (this.selections.find(s => s.id === change.targetSelection)?.selector || change.selector)
          : change.selector;
        
        if (targetSelector) {
          await this.applyStylesWithAnimation(tabId, targetSelector, change.styles, change.className, change.hoverStyles, prompt.className);
        }
      } else if (change.selector && change.styles) {
        await this.applyStylesWithAnimation(tabId, change.selector, change.styles, change.className, change.hoverStyles, prompt.className);
      }
    }
  }

  async removePrompt(promptId) {
    const index = this.promptsHistory.findIndex(p => p.id === promptId);
    if (index === -1) return;
    
    const prompt = this.promptsHistory[index];
    
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (tab) {
      try {
        await this.injectContentScriptIfNeeded(tab.id);
        await this.sendMessage(tab.id, {
          type: 'REMOVE_PROMPT_CLASSES',
          promptId: promptId,
          className: prompt.className
        });
      } catch (e) {
        console.error('Remove prompt error:', e);
      }
    }
    
    this.promptsHistory.splice(index, 1);
    this.savePromptsHistory();
    this.renderPromptsHistory();
    
    this.setStatus('Prompt removed', 'info');
  }

  // ==================== Revisions ====================

  async saveRevision(description = 'Change') {
    if (this.isRestoringRevision) return;
    
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (!tab) return;
    
    try {
      await this.injectContentScriptIfNeeded(tab.id);
      const snapshot = await this.sendMessage(tab.id, {
        type: 'GET_PAGE_SNAPSHOT'
      });
      
      const revision = {
        id: Date.now(),
        timestamp: new Date().toISOString(),
        description: description,
        selections: JSON.parse(JSON.stringify(this.selections)),
        snapshot: snapshot
      };
      
      // Remove revisions after current index (if we're in the middle of history)
      if (this.currentRevisionIndex < this.revisions.length - 1) {
        this.revisions = this.revisions.slice(0, this.currentRevisionIndex + 1);
      }
      
      // Add new revision
      this.revisions.push(revision);
      
      // Keep only last 50 revisions
      if (this.revisions.length > 50) {
        this.revisions.shift();
      } else {
        this.currentRevisionIndex = this.revisions.length - 1;
      }
      
      this.updateHistoryButtons();
    } catch (e) {
      console.warn('Failed to save revision:', e);
    }
  }

  async goBack() {
    if (this.currentRevisionIndex <= 0) return;
    
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (!tab) return;
    
    // Save current state before going back (for forward navigation)
    await this.injectContentScriptIfNeeded(tab.id);
    const currentSnapshot = await this.sendMessage(tab.id, {
      type: 'GET_PAGE_SNAPSHOT'
    });
    
    const currentRevision = {
      id: Date.now(),
      timestamp: new Date().toISOString(),
      description: 'Current state',
      selections: JSON.parse(JSON.stringify(this.selections)),
      snapshot: currentSnapshot
    };
    
    // Insert current state after current index (if not already there)
    if (this.currentRevisionIndex < this.revisions.length - 1) {
      // We're in the middle, replace next revision
      this.revisions[this.currentRevisionIndex + 1] = currentRevision;
    } else {
      // We're at the end, add new revision
      this.revisions.push(currentRevision);
    }
    
    this.currentRevisionIndex--;
    await this.restoreRevision(this.currentRevisionIndex);
  }

  async goForward() {
    if (this.currentRevisionIndex >= this.revisions.length - 1) return;
    
    this.currentRevisionIndex++;
    await this.restoreRevision(this.currentRevisionIndex);
  }

  async restoreRevision(index) {
    if (index < 0 || index >= this.revisions.length) return;
    
    const revision = this.revisions[index];
    if (!revision) return;
    
    this.isRestoringRevision = true;
    
    try {
      const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
      if (!tab) return;
      
      await this.injectContentScriptIfNeeded(tab.id);
      
      // Restore page state first
      await this.sendMessage(tab.id, {
        type: 'RESTORE_PAGE_SNAPSHOT',
        snapshot: revision.snapshot
      });
      
      // Restore selections
      this.selections = JSON.parse(JSON.stringify(revision.selections));
      this.saveSelections();
      this.renderSelectionsList();
      
      // Restore selections on page
      await this.restoreSelectionsOnPage();
      
      if (this.selections.length > 0) {
        this.setActiveSelection(this.selections[0].id);
      } else {
        this.setActiveSelection(null);
      }
      
      this.updateHistoryButtons();
    } catch (e) {
      console.error('Failed to restore revision:', e);
    } finally {
      this.isRestoringRevision = false;
    }
  }

  updateHistoryButtons() {
    if (this.historyBackBtn) {
      this.historyBackBtn.disabled = this.currentRevisionIndex <= 0;
    }
    if (this.historyForwardBtn) {
      this.historyForwardBtn.disabled = this.currentRevisionIndex >= this.revisions.length - 1;
    }
  }

  // ==================== Storage ====================

  saveSelections() {
    if (!this.currentDomain) return;
    
    chrome.storage.local.get(['selectionsByDomain'], (result) => {
      const selectionsByDomain = result.selectionsByDomain || {};
      selectionsByDomain[this.currentDomain] = this.selections;
      chrome.storage.local.set({ selectionsByDomain });
    });
  }

  async loadSelections() {
    if (!this.currentDomain) {
      await this.updateCurrentDomain();
    }
    
    chrome.storage.local.get(['selectionsByDomain'], async (result) => {
      const selectionsByDomain = result.selectionsByDomain || {};
      this.selections = selectionsByDomain[this.currentDomain] || [];
      this.renderSelectionsList();
      
      // Restore selections on the page if any exist
      if (this.selections.length > 0) {
        await this.restoreSelectionsOnPage();
        if (this.selections.length > 0) {
          this.setActiveSelection(this.selections[0].id);
        }
      } else {
        this.setActiveSelection(null);
      }
    });
  }

  async restoreSelectionsOnPage() {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (!tab || !tab.url) return;
    
    const tabDomain = this.getDomainFromUrl(tab.url);
    if (tabDomain !== this.currentDomain) {
      console.warn('Domain mismatch, skipping restore');
      return;
    }
    
    try {
      await this.injectContentScriptIfNeeded(tab.id);
      
      // Send all selections to content script to restore (already filtered by domain)
      for (const selection of this.selections) {
        if (selection.domain === this.currentDomain) {
          await this.sendMessage(tab.id, {
            type: 'RESTORE_SELECTION',
            selection: selection
          });
        }
      }
      
      console.log('Restored', this.selections.length, 'selections on page');
    } catch (error) {
      console.error('Error restoring selections:', error);
    }
  }

  resetRevisions() {
    this.revisions = [];
    this.currentRevisionIndex = -1;
    this.updateHistoryButtons();
  }

  savePromptsHistory() {
    if (!this.currentDomain) return;
    
    chrome.storage.local.get(['promptsHistoryByDomain'], (result) => {
      const promptsHistoryByDomain = result.promptsHistoryByDomain || {};
      promptsHistoryByDomain[this.currentDomain] = this.promptsHistory;
      chrome.storage.local.set({ promptsHistoryByDomain });
    });
  }

  loadPromptsHistory() {
    if (!this.currentDomain) return;
    
    chrome.storage.local.get(['promptsHistoryByDomain'], (result) => {
      const promptsHistoryByDomain = result.promptsHistoryByDomain || {};
      this.promptsHistory = promptsHistoryByDomain[this.currentDomain] || [];
      this.renderPromptsHistory();
    });
  }

  // ==================== Reset & Export ====================

  async resetAll() {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (tab) {
      try {
        await this.injectContentScriptIfNeeded(tab.id);
        await this.sendMessage(tab.id, { type: 'REMOVE_ALL_AI_STYLES' });
        await this.sendMessage(tab.id, { type: 'RESTORE_ORIGINAL_STYLES' });
        await this.sendMessage(tab.id, { type: 'CLEAR_ALL_SELECTIONS' });
      } catch (e) {
        console.error('Reset all error:', e);
      }
    }
    
    this.selections = [];
    this.activeSelectionId = null;
    this.saveSelections();
    this.renderSelectionsList();
    
    this.styleControls.style.display = 'none';
    this.noSelection.style.display = 'flex';
    
    this.resetRevisions();
    
    this.promptsHistory = [];
    this.renderPromptsHistory();
    this.savePromptsHistory();
    
    this.setStatus('All changes reset', 'success');
  }

  openExportModal() {
    this.exportModal?.classList.add('active');
    this.updateExportPreview();
  }

  closeExport() {
    this.exportModal?.classList.remove('active');
  }

  updateExportPreview() {
    if (!this.exportCode) return;
    
    let code = '';
    
    if (this.currentExportFormat === 'css') {
      code = this.generateCSS();
    } else if (this.currentExportFormat === 'html') {
      code = this.generateHTML();
    }
    
    this.exportCode.textContent = code || '/* No changes to export */';
  }

  generateCSS() {
    if (this.selections.length === 0) return '';
    
    return this.selections.map(sel => {
      const styles = Object.entries(sel.styles || {})
        .filter(([key, value]) => value !== null && value !== undefined && value !== '')
        .map(([prop, value]) => {
          const cssProperty = prop.replace(/([A-Z])/g, '-$1').toLowerCase();
          return `  ${cssProperty}: ${value};`;
        })
        .join('\n');
      if (!styles) return '';
      return `/* ${sel.tag} - ${sel.selector} */\n${sel.selector} {\n${styles}\n}`;
    }).filter(Boolean).join('\n\n');
  }

  generateHTML() {
    return '<!-- Export HTML functionality will be added later -->';
  }

  async copyExport() {
    const code = this.exportCode?.textContent || '';
    await navigator.clipboard.writeText(code);
    if (this.copyExportBtn) {
      this.copyExportBtn.textContent = 'Copied!';
      setTimeout(() => {
        this.copyExportBtn.innerHTML = `
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
            <rect x="9" y="9" width="13" height="13" rx="2" ry="2"/>
            <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/>
          </svg>
          Copy to Clipboard
        `;
      }, 2000);
    }
  }

  downloadExport() {
    const code = this.exportCode?.textContent || '';
    const ext = this.currentExportFormat === 'css' ? 'css' : 'html';
    const blob = new Blob([code], { type: 'text/plain' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `style-wizard-export.${ext}`;
    a.click();
    URL.revokeObjectURL(url);
  }

  // ==================== Utils ====================

  async sendMessage(tabId, message) {
    return new Promise((resolve, reject) => {
      chrome.tabs.sendMessage(tabId, message, (response) => {
        if (chrome.runtime.lastError) {
          reject(new Error(chrome.runtime.lastError.message));
        } else {
          resolve(response);
        }
      });
    });
  }

  async injectContentScriptIfNeeded(tabId) {
    if (this._injectionInProgress?.has(tabId)) {
      await this._injectionInProgress.get(tabId);
      return;
    }
    
    if (!this._injectionInProgress) {
      this._injectionInProgress = new Map();
    }
    if (!this._injectedTabs) {
      this._injectedTabs = new Set();
    }
    
    if (this._injectedTabs.has(tabId)) {
      return;
    }
    
    const injectionPromise = (async () => {
      try {
        const results = await chrome.scripting.executeScript({
          target: { tabId },
          func: () => !!window.styleWizardSelector
        });
        
        if (!results[0]?.result) {
          await chrome.scripting.executeScript({
            target: { tabId },
            files: ['content/content.js']
          });
          await chrome.scripting.insertCSS({
            target: { tabId },
            files: ['content/content.css']
          });
        }
        
        this._injectedTabs.add(tabId);
      } catch (error) {
        console.warn('Script injection warning:', error.message);
        if (error.message.includes('Cannot access') || error.message.includes('chrome://')) {
          return;
        }
        throw new Error(`Cannot inject script: ${error.message}`);
      } finally {
        this._injectionInProgress.delete(tabId);
      }
    })();
    
    this._injectionInProgress.set(tabId, injectionPromise);
    await injectionPromise;
  }

  setStatus(text, type = 'info') {
    if (!this.status) return;
    
    const statusText = this.status.querySelector('.status-text');
    if (statusText) statusText.textContent = text;
    this.status.className = `status ${type}`;
    
    if (type === 'error') {
      setTimeout(() => this.setStatus('Ready'), 10000);
    } else if (type === 'success') {
      setTimeout(() => this.setStatus('Ready'), 3000);
    }
  }
}

document.addEventListener('DOMContentLoaded', () => {
  new StyleWizardPanel();
});
