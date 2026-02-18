chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: true });

chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
  if (request.type === 'AI_REQUEST' || request.type === 'AI_REQUEST_WITH_CONTEXT') {
    handleAIRequest(request.data)
      .then(sendResponse)
      .catch(error => sendResponse({ error: error.message }));
    return true;
  }
});

const SYSTEM_PROMPT_SIMPLE = `CSS style generator. Respond with ONLY valid JSON:
{"selector":"CSS selector","styles":{"prop":"value"},"className":"sw-ai-name","description":"Brief"}`;

function buildSystemPrompt(hasSelections) {
  return `AI style assistant. Respond ONLY with valid JSON, no markdown.

RULES: Preserve layout. NEVER call setTextColor when changing backgroundColor - text color adjusts automatically.

METHODS: setBackgroundColor(sel,color), setTextColor(sel,color), setBorderRadius(sel,px), setBoxShadow(sel,sm|md|lg), addHoverEffect(sel,{styles})

EXAMPLE:
{"action":"smartStyle","calls":[{"method":"setBackgroundColor","args":["button","#f5f5dc"]},{"method":"setBorderRadius","args":["button","8"]}],"description":"Made buttons beige with rounded corners"}

SELECTORS:
buttons→"button,[role='button'],a[class*='btn'],[class*='button']"
cards→"[class*='card']"
links→"a"
${hasSelections ? 'selections @N→".sw-selected-element[data-sw-selection-id=\'N\']"' : ''}`;
}

function buildUserMessage(prompt, pageContext) {
  if (!pageContext) return prompt;
  
  let msg = `URL:${pageContext.url}\nTitle:${pageContext.title}\n`;
  
  if (pageContext.selectionsInfo?.length) {
    msg += 'SELECTIONS:\n';
    pageContext.selectionsInfo.forEach(s => {
      msg += `@${s.id}:${s.description} selector:${s.selector||'various'}\n`;
    });
  }
  
  if (pageContext.elements) {
    msg += `Elements:${pageContext.elements}\n`;
  }
  
  msg += `REQUEST:${prompt}`;
  return msg;
}

async function callProvider(provider, apiKey, systemPrompt, userMessage, maxTokens) {
  let endpoint, headers, body;
  
  if (provider === 'anthropic') {
    endpoint = 'https://api.anthropic.com/v1/messages';
    headers = {
      'Content-Type': 'application/json',
      'x-api-key': apiKey,
      'anthropic-version': '2023-06-01',
      'anthropic-dangerous-direct-browser-access': 'true'
    };
    body = {
      model: 'claude-sonnet-4-20250514',
      max_tokens: maxTokens,
      system: systemPrompt,
      messages: [{ role: 'user', content: userMessage }]
    };
  } else if (provider === 'openai') {
    endpoint = 'https://api.openai.com/v1/chat/completions';
    headers = {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${apiKey}`
    };
    body = {
      model: 'gpt-4o-mini',
      messages: [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: userMessage }
      ],
      temperature: 0.7,
      max_tokens: maxTokens
    };
  } else {
    throw new Error('Unknown provider');
  }

  const response = await fetch(endpoint, { method: 'POST', headers, body: JSON.stringify(body) });
  
  if (!response.ok) {
    const err = await response.json().catch(() => ({}));
    throw new Error(err.error?.message || `API Error: ${response.status}`);
  }

  const data = await response.json();
  return provider === 'anthropic' ? data.content?.[0]?.text : data.choices?.[0]?.message?.content;
}

async function handleAIRequest({ provider, apiKey, prompt, pageContext }) {
  const hasContext = !!pageContext;
  const hasSelections = pageContext?.selectionsInfo?.length > 0;
  
  const systemPrompt = hasContext ? buildSystemPrompt(hasSelections) : SYSTEM_PROMPT_SIMPLE;
  const userMessage = buildUserMessage(prompt, pageContext);
  const maxTokens = hasContext ? 2048 : 1024;

  const content = await callProvider(provider, apiKey, systemPrompt, userMessage, maxTokens);
  
  if (!content) throw new Error('Empty AI response');

  let jsonStr = content.replace(/```json\s*/gi, '').replace(/```\s*/g, '').trim();
  
  const jsonMatch = jsonStr.match(/\{[\s\S]*\}/);
  if (!jsonMatch) throw new Error('Invalid response format');

  jsonStr = jsonMatch[0];
  
  try {
    return JSON.parse(jsonStr);
  } catch (e) {
    jsonStr = jsonStr
      .replace(/,\s*}/g, '}')
      .replace(/,\s*]/g, ']')
      .replace(/([{,]\s*)(\w+)(\s*:)/g, '$1"$2"$3')
      .replace(/:\s*'([^']*)'/g, ':"$1"');
    return JSON.parse(jsonStr);
  }
}
