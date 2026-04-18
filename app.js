/* ================================================================
   CineAI — Cinematic Story Engine  |  app.js
   ================================================================ */

'use strict';

// ── API KEYS ────────────────────────────────────────────────────────
const HARDCODED_API_KEY = 'open_ai api key';

// ── AWS POLLY CONFIG ─────────────────────────────────────────────────
const AWS_CONFIG = {
  region: 'us-east-1',
  accessKeyId: 'access_key_id',
  secretAccessKey: 'secret_key_id',
};
const LANGLY_API_KEY = 'langly_api_key';
const POLLY_VOICE = 'voice'; // Premium neural voice
// ──────────────────────────────────────────────────────────────────────

// ── STATE ──────────────────────────────────────────────────────────
const state = {
  apiKey: localStorage.getItem('cineai_key') || '',
  currentStory: null,
  history: JSON.parse(localStorage.getItem('cineai_history') || '[]'),
  ttsUtterance: null,
  isSpeaking: false,
  // Iterative metadata
  storySettings: null,
  isInProgress: false,
  enableAudioTranslation: localStorage.getItem('cineai_translate_audio') === 'true',
};

const I18N_STRINGS = {
  'English': {
    labelGenre: 'Genre',
    labelScenes: 'Number of Scenes',
    labelTone: 'Tone',
    labelProtagonist: 'Protagonist Name',
    labelLanguage: 'Story Language',
    labelPremise: 'Story Premise (optional)',
    phProtagonist: 'e.g. Kael Morrow',
    phPremise: 'e.g. A disgraced soldier discovers an alien signal...',
    btnGenerate: 'Generate Story',
    navGen: 'Generate',
    navHist: 'History',
    navAbt: 'About'
  },
  'Tamil': {
    labelGenre: 'வகை (Genre)',
    labelScenes: 'காட்சிகளின் எண்ணிக்கை',
    labelTone: 'தொனி (Tone)',
    labelProtagonist: 'கதாநாயகன் பெயர்',
    labelLanguage: 'கதை மொழி',
    labelPremise: 'கதைக்கரு (விருப்பப்படியே)',
    phProtagonist: 'உதாரணமாக: கபிலன்',
    phPremise: 'உதாரணமாக: ஒரு இளம் வீரன்...',
    btnGenerate: 'கதையை உருவாக்கு',
    navGen: 'உருவாக்கு',
    navHist: 'வரலாறு',
    navAbt: 'பற்றி'
  }
};

const VOICE_MAPPING = {
  'English':   { polly: 'Matthew', lang: 'en-US', engine: 'neural' },
  'Tamil':     { polly: null,      lang: 'ta-IN', engine: 'standard', googleTTS: true },
  'Hindi':     { polly: 'Aditi',   lang: 'hi-IN', engine: 'neural' },
  'Spanish':   { polly: 'Mia',     lang: 'es-US', engine: 'neural' },
  'French':    { polly: 'Celine',  lang: 'fr-FR', engine: 'neural' },
  'German':    { polly: 'Vicki',   lang: 'de-DE', engine: 'neural' },
  'Malayalam': { polly: null,      lang: 'ml-IN', engine: 'standard' },
  'Telugu':    { polly: null,      lang: 'te-IN', engine: 'standard' },
  'Kannada':   { polly: null,      lang: 'kn-IN', engine: 'standard' }
};

// ── ELEMENT REFS ───────────────────────────────────────────────────
const $ = id => document.getElementById(id);

const elApiInput = $('apiKeyInput');
const elKeyStatus = $('keyStatus');
const elBtnSaveKey = $('btnSaveKey');
const elBtnGenerate = $('btnGenerate');
const elLoading = $('loadingOverlay');
const elLoadingMsg = $('loadingMsg');
const elProgress = $('progressFill');
const elStorySection = $('storySection');
const elStoryTitle = $('storyTitle');
const elStoryGenre = $('storyGenreBadge');
const elCharacters = $('charactersPanel');
const elScenes = $('scenesContainer');
const elJsonOutput = $('jsonOutput');
const elJsonViewer = $('jsonViewer');
const elToastContainer = $('toastContainer');
const elHistoryGrid = $('historyGrid');
const elSceneModal = $('sceneModal');
const elModalBody = $('modalBody');

const sections = {
  generate: $('sectionGenerate'),
  history: $('sectionHistory')
};

// ── HISTORY LOGIC ──────────────────────────────────────────────────
function saveToHistory(story) {
  if (!story || !story.scenes || story.scenes.length === 0) return;
  
  // Don't save if already in history (by title and scene count)
  const exists = state.history.some(h => h.title === story.title && h.scenes.length === story.scenes.length);
  if (exists) return;

  state.history.unshift(story);
  if (state.history.length > 50) state.history.pop(); // Max 50 stories
  
  localStorage.setItem('cineai_history', JSON.stringify(state.history));
}

function renderHistory() {
  if (!elHistoryGrid) return;
  elHistoryGrid.innerHTML = '';
  
  if (state.history.length === 0) {
    $('historyEmpty').classList.remove('hidden');
    return;
  }
  
  $('historyEmpty').classList.add('hidden');

  state.history.forEach((story, index) => {
    const card = document.createElement('div');
    card.className = 'history-card';
    card.innerHTML = `
      <h3>${esc(story.title)}</h3>
      <div class="history-meta">${esc(story.genre)} • ${story.scenes.length} Scenes</div>
      <div class="history-footer">
        <button class="btn-open-history" data-index="${index}">📖 View</button>
        <button class="btn-del-history" data-index="${index}">🗑️ Delete</button>
      </div>
    `;
    
    card.querySelector('.btn-open-history').addEventListener('click', (e) => {
      e.stopPropagation();
      openHistoricStory(index);
    });
    
    card.querySelector('.btn-del-history').addEventListener('click', (e) => {
      e.stopPropagation();
      deleteFromHistory(index);
    });
    
    card.addEventListener('click', () => openHistoricStory(index));
    elHistoryGrid.appendChild(card);
  });
}

function deleteFromHistory(index) {
  if (!confirm('Are you sure you want to delete this story?')) return;
  state.history.splice(index, 1);
  localStorage.setItem('cineai_history', JSON.stringify(state.history));
  renderHistory();
  showToast('🗑️ Story deleted', 'info');
}

function openHistoricStory(index) {
  const story = state.history[index];
  if (!story) return;
  
  state.currentStory = story;
  state.isInProgress = false; // It's finished
  
  renderStory(story);
  switchSection('generate', $('navGenerate'));
  showToast(`📖 Playing: ${story.title}`, 'info');
}

// ── INIT ───────────────────────────────────────────────────────────
function init() {
  initParticles();
  initPolly();
  autoLoadApiKey();   // <-- uses hardcoded key if set
  restoreApiKey();
  renderHistory();
  bindEvents();
  updateUILanguage(); // Initial translation
  showLoading(false);
}

// ── AWS POLLY INIT ─────────────────────────────────────────────────
let pollyClient = null;
let currentAudio = null;

function initPolly() {
  if (typeof AWS === 'undefined') {
    console.warn('AWS SDK not loaded — TTS will fall back to browser speech.');
    return;
  }
  AWS.config.update(AWS_CONFIG);
  pollyClient = new AWS.Polly();
  console.log('✅ AWS Polly initialised');
}
function autoLoadApiKey() {
  const savedKey = localStorage.getItem('cineai_key') || '';
  const key = HARDCODED_API_KEY.trim();

  // Master Key Override: If hardcoded key is valid, use it!
  if (key && key !== 'sk-PASTE-YOUR-KEY-HERE' && key.startsWith('gsk_')) {
    state.apiKey = key;
    localStorage.setItem('cineai_key', key);
  } else if (savedKey) {
    state.apiKey = savedKey;
  }
}
// ── NAVIGATION ─────────────────────────────────────────────────────
function bindEvents() {
  // Nav
  const btnHistory = $('navHistory');
  if (btnHistory) btnHistory.addEventListener('click', () => switchSection('history', btnHistory));

  // Logo returns to home
  const elLogo = document.querySelector('.logo');
  if (elLogo) {
    elLogo.style.cursor = 'pointer';
    elLogo.addEventListener('click', () => switchSection('generate'));
  }

  // API Key
  if (elBtnSaveKey) elBtnSaveKey.addEventListener('click', saveApiKey);
  if (elApiInput) elApiInput.addEventListener('keydown', e => { if (e.key === 'Enter') saveApiKey(); });

  // Generate
  if (elBtnGenerate) elBtnGenerate.addEventListener('click', runGenerate);

  // Story controls
  $('btnTTSAll').addEventListener('click', readAllNarration);
  $('btnStopTTS').addEventListener('click', stopTTS);
  $('btnExportJSON').addEventListener('click', exportJSON);
  $('btnNewStory').addEventListener('click', resetToGenerator);
  $('btnToggleJSON').addEventListener('click', toggleJSONViewer);

  // Stable Diffusion
  $('btnTestSD').addEventListener('click', testSDConnection);
  $('btnGenAllImages').addEventListener('click', generateAllImages);
  
  // Settings Toggle
  const btnSettings = $('btnToggleSettings');
  const panelSettings = $('advancedSettings');
  if (btnSettings && panelSettings) {
    btnSettings.addEventListener('click', () => {
      panelSettings.classList.toggle('hidden');
      btnSettings.classList.toggle('active');
    });
  }

  // Language Translation Toggle
  $('languageSelect').addEventListener('change', updateUILanguage);
  
  // Langbly Toggle
  const elTranslateToggle = $('enableAudioTranslation');
  if (elTranslateToggle) {
    elTranslateToggle.checked = state.enableAudioTranslation;
    elTranslateToggle.addEventListener('change', () => {
      state.enableAudioTranslation = elTranslateToggle.checked;
      localStorage.setItem('cineai_translate_audio', state.enableAudioTranslation);
      showToast(state.enableAudioTranslation ? '🎙️ Audio translation ON' : '🎙️ Audio translation OFF', 'info');
    });
  }

  // Modal close
  $('modalClose').addEventListener('click', closeModal);
  elSceneModal.addEventListener('click', e => { if (e.target === elSceneModal) closeModal(); });

  // Key shortcuts
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape') closeModal();
  });
}

function switchSection(name, btn) {
  Object.values(sections).forEach(s => {
    if (s) s.classList.add('hidden');
  });
  if (sections[name]) sections[name].classList.remove('hidden');
  
  document.querySelectorAll('.nav-btn').forEach(b => b.classList.remove('active'));
  if (btn) btn.classList.add('active');

  if (name === 'history') renderHistory();
}

function updateUILanguage() {
  const elLang = $('languageSelect');
  if (!elLang) return;
  const lang = elLang.value;
  const strings = I18N_STRINGS[lang] || I18N_STRINGS['English'];

  // Text content
  document.querySelectorAll('[data-i18n]').forEach(el => {
    const key = el.dataset.i18n;
    if (strings[key]) el.textContent = strings[key];
  });

  // Placeholders
  document.querySelectorAll('[data-i18n-ph]').forEach(el => {
    const key = el.dataset.i18nPh;
    if (strings[key]) el.placeholder = strings[key];
  });
}

// ── API KEY ────────────────────────────────────────────────────────
function restoreApiKey() {
  if (state.apiKey) {
    elApiInput.value = state.apiKey;
    elKeyStatus.textContent = 'Saved ✓';
    elKeyStatus.classList.add('saved');
  }
}

function saveApiKey() {
  const key = elApiInput.value.trim();
  if (!key.startsWith('gsk_')) { showToast('⚠️ Enter a valid Groq key starting with gsk_', 'error'); return; }
  state.apiKey = key;
  localStorage.setItem('cineai_key', key);
  elKeyStatus.textContent = 'Saved ✓';
  elKeyStatus.classList.add('saved');
  showToast('✅ Groq key saved', 'success');
}

// ── MAIN GENERATE FLOW ─────────────────────────────────────────────
async function runGenerate() {
  if (!state.apiKey) { showToast('🔑 Please enter & save your Groq API key first', 'error'); return; }

  const genre = $('genreSelect').value;
  const sceneCount = $('sceneCount').value;
  const tone = $('toneSelect').value;
  const language = $('languageSelect').value;
  const protagonist = $('protagonistName').value.trim() || 'a nameless wanderer';
  const premise = $('storyPrompt').value.trim();
  const model = $('modelSelect').value;

  elBtnGenerate.disabled = true;
  showLoading(true);
  setProgress(8, 'Building the narrative engine...');

  try {
    state.storySettings = { genre, sceneCount, tone, language, protagonist, premise, model };
    state.isInProgress = true;

    const prompt = buildSystemPrompt(genre, sceneCount, tone, protagonist, premise, language, 'INITIAL');
    const raw = await callGroq(model, prompt);
    const story = parseStory(raw);
    
    // One-Shot setup: we have scenes 1-3, choices, and two possible endings
    story.status = 'waiting_for_user';
    state.currentStory = story;
    
    await sleep(400);
    setProgress(100, 'Tale Prepared!');
    await sleep(500);

    showLoading(false);
    renderStory(story);
    
    showToast('🌿 Your choice is needed!', 'info');

  } catch (err) {
    showLoading(false);
    showToast('❌ ' + (err.message || 'Generation failed'), 'error');
    console.error(err);
  } finally {
    elBtnGenerate.disabled = false;
  }
}

// ── PROMPT BUILDER ─────────────────────────────────────────────────
function buildSystemPrompt(genre, sceneCount, tone, protagonist, premise, language) {
  const isMoralStory = (genre === 'traditional moral story');
  let effectivePremise = premise;
  if (isMoralStory && !premise) effectivePremise = 'Once upon a time, there was a farmer.';
  
  const userInput = effectivePremise ? `USER INPUT: "${effectivePremise}"` : 'No specific premise provided.';
  const N = parseInt(sceneCount) || 4;
  
  return `
-----------------------------------
OBJECTIVE
-----------------------------------
Generate a deep, meaningful story with a logical progression and a branching ending based on user choice.
Genre: "${genre}", Tone: "${tone}", Protagonist: "${protagonist}", Language: ${language}
${userInput}

-----------------------------------
STORY STRUCTURE (STRICT)
-----------------------------------
- Create exactly ${N} total scenes for any single path.
- Scenes 1 to ${N-1} → Progressive story development and problem escalation.
- Scene ${N-1} → The critical decision moment. The narration MUST lead directly to a choice.
- Scene ${N} → The final outcome (provided as two variants based on the choice).

-----------------------------------
CHOICE RULE (CRITICAL)
-----------------------------------
- After Scene ${N-1}, provide exactly 2 choices.
- Choices must be natural, story-based sentences in ${language} (NOT "Option A/B").
- Choices must clearly reflect different actions or decisions.

-----------------------------------
ENDING RULE (VERY IMPORTANT)
-----------------------------------
- Scene ${N} must include TWO different outcomes: ending_if_choice_1 and ending_if_choice_2.
- Each ending must be a FULL SCENE OBJECT (title, narration, image_prompt, sound_design).
- Endings must clearly show consequences of the decision made in Scene ${N-1} and provide a meaningful, satisfying conclusion to the story.

-----------------------------------
SCENE CONTENT RULE (STRICT)
-----------------------------------
Each scene must include:
- title: Short and evocative (in ${language})
- narration: AT LEAST 3 meaningful lines of narrative content in ${language}. Ensure the content is rich, descriptive, and moves the plot forward. Break long sentences. Add pauses using "...".
- image_prompt: ONE CLEAR LINE IN ENGLISH for AI generation. 
  * CRITICAL: The image prompt MUST be highly relevant to the specific narration of THIS scene. 
  * Describe characters, actions, and settings mentioned in the narration.
  * Describe ${protagonist} consistently using: "${protagonist}, detailed cinematic description (e.g., age, clothes, expression)".
- sound_design: Short note on ambient sound/music (in ${language}).

-----------------------------------
CHARACTER CONSISTENCY
-----------------------------------
- Maintain same protagonist in all scenes.

-----------------------------------
OUTPUT FORMAT (STRICT JSON)
-----------------------------------
{
  "title": "Story Title",
  "genre": "${genre}",
  "scenes": [
    // Provide ${N-1} scenes here
    { "scene_number": 1, "title": "...", "narration": "...", "image_prompt": "...", "sound_design": "..." },
    ...
    { "scene_number": ${N-1}, "title": "...", "narration": "...", "image_prompt": "...", "sound_design": "..." }
  ],
  "choices": [
    "Choice Text 1 (Decision A)",
    "Choice Text 2 (Decision B)"
  ],
  "ending_if_choice_1": { "scene_number": ${N}, "title": "...", "narration": "...", "image_prompt": "...", "sound_design": "..." },
  "ending_if_choice_2": { "scene_number": ${N}, "title": "...", "narration": "...", "image_prompt": "...", "sound_design": "..." }
}

${language === 'Tamil' ? 'TAMIL RULE: Use simple SPOKEN Tamil only. Break long sentences into small parts. Add pauses using "..."' : ''}
Return ONLY valid JSON. No markdown.
`;
}


// ── GROQ API CALL ──────────────────────────────────────────────────
async function callGroq(model, systemPrompt) {
  const res = await fetch('https://api.groq.com/openai/v1/chat/completions', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${state.apiKey}`,
    },
    body: JSON.stringify({
      model,
      messages: [
        { role: 'system', content: 'You are a cinematic storytelling AI. You MUST return ONLY valid JSON. No markdown, no prose, no code blocks.' },
        { role: 'user', content: systemPrompt },
      ],
      temperature: 0.7,
      max_tokens: 4096,
      response_format: { type: 'json_object' }
    }),
  });

  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    let msg = err?.error?.message || `Groq error ${res.status}`;
    
    // Smart Rate Limit Handling
    if (res.status === 429) {
      msg = `⏳ Rate limit reached! To continue now, please switch to a different model (like 'Llama 3 8B') in your Settings (⚙️). Original error: ${msg}`;
    }
    throw new Error(msg);
  }

  const data = await res.json();
  return data.choices?.[0]?.message?.content || '';
}

// ── PARSE STORY JSON ───────────────────────────────────────────────
function parseStory(raw) {
  // Strip any accidental markdown fences
  let cleaned = raw.trim();
  cleaned = cleaned.replace(/^```json\s*/i, '').replace(/^```\s*/i, '').replace(/\s*```$/i, '');

  // Try direct parse first
  try {
    return JSON.parse(cleaned);
  } catch (_) { }

  // Extract first { ... } block
  const start = cleaned.indexOf('{');
  const end = cleaned.lastIndexOf('}');
  if (start !== -1 && end !== -1) {
    try {
      return JSON.parse(cleaned.slice(start, end + 1));
    } catch (e) {
      throw new Error('GPT returned malformed JSON. Try again or use GPT-4o for best results.');
    }
  }
  throw new Error('No JSON found in GPT response.');
}

// ── RENDER STORY ───────────────────────────────────────────────────
function renderStory(story) {
  // Header
  elStoryTitle.textContent = story.title || 'Untitled Story';
  elStoryGenre.textContent = story.genre || '';

  // Characters
  elCharacters.innerHTML = '';
  // (Characters panel hidden as it's not present in the new JSON model)

  // Scenes
  elScenes.innerHTML = '';
  const validScenes = (story.scenes || []).filter(s => s.narration && s.narration.trim().length > 0);
  
  validScenes.forEach((scene, index) => {
    // Add choices ONLY to the last scene (Scene 3) if we're not completed
    const isLastGenerated = (index === validScenes.length - 1);
    const showChoices = isLastGenerated && story.choices && story.choices.length > 0 && story.status !== 'completed';
    
    const card = buildSceneCard(scene, index);
    if (showChoices) {
      card.querySelector('.scene-body').insertAdjacentHTML('beforeend', buildChoicesHTML(story.choices, index));
      // Re-bind choice events since we just added HTML
      card.querySelectorAll('.choice-btn').forEach(btn => {
        btn.addEventListener('click', () => {
          if (!state.isInProgress) return;
          const idx = parseInt(btn.dataset.choice);
          handleChoiceSelection(idx);
        });
      });
    }
    elScenes.appendChild(card);
  });

  // Auto-play narration for the newest scene
  if (validScenes.length > 0) {
    const lastIdx = validScenes.length - 1;
    setTimeout(() => {
      const btn = document.querySelector(`.tts-btn[data-narr="${lastIdx}"]`);
      if (btn) speakText(validScenes[lastIdx].narration, btn);
    }, 800);
  }

  // JSON viewer
  elJsonOutput.textContent = JSON.stringify(story, null, 2);

  // Show section
  elStorySection.classList.remove('hidden');
  elStorySection.scrollIntoView({ behavior: 'smooth' });
}

function buildSceneCard(scene, index) {
  const card = document.createElement('div');
  card.className = 'scene-card';
  card.style.animationDelay = `${index * 0.12}s`;

  card.innerHTML = `
    <div class="scene-top-bar">
      <div class="scene-number-badge">${scene.scene_number || index + 1}</div>
      <div class="scene-title-text">${esc(scene.title || 'Scene ' + (index + 1))}</div>
      <button class="scene-expand-btn" title="Expand" data-scene="${index}">⊕</button>
    </div>
    <div class="scene-body">

      <!-- Narration -->
      <div class="narration-box">
        <div class="section-label">🎙️ Narration</div>
        <div class="narration-text" id="narr-${index}">${esc(scene.narration || '')}</div>
        <div class="narration-controls">
          <button class="tts-btn" data-narr="${index}" data-text="${encodeURIComponent(scene.narration || '')}">
            ▶ Play Narration
          </button>
        </div>
      </div>

      <!-- Image Prompt -->
      <div class="image-prompt-box">
        <div class="section-label">🖼️ Image Prompt</div>
        <div class="image-prompt-text">${esc(scene.image_prompt || '')}</div>
        <div class="img-action-row">
          <button class="copy-prompt-btn" data-copy="${encodeURIComponent(scene.image_prompt || '')}">
            📋 Copy Prompt
          </button>
          <button class="sd-gen-btn" id="sdBtn-${index}" data-index="${index}" data-prompt="${encodeURIComponent(scene.image_prompt || '')}">
            🎨 Generate with SD
          </button>
        </div>
        <!-- SD image result renders here -->
        <div class="sd-image-wrap hidden" id="sdImg-${index}"></div>
      </div>

      <!-- Sound Design -->
      <div class="sound-design-box">
        <span class="sound-icon">🎵</span>
        <span>${esc(scene.sound_design || '')}</span>
      </div>

      ${scene.moral ? `
      <div class="moral-box">
        <div class="moral-label">🌱 The Moral of the Story</div>
        <div class="moral-text">${esc(scene.moral)}</div>
      </div>
      ` : ''}
    </div>
  `;

  // Bind Events within card
  card.querySelector('.scene-expand-btn').addEventListener('click', () => openSceneModal(scene));

  card.querySelectorAll('.tts-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      const text = decodeURIComponent(btn.dataset.text);
      speakText(text, btn);
    });
  });

  card.querySelectorAll('.copy-prompt-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      const text = decodeURIComponent(btn.dataset.copy);
      copyToClipboard(text);
    });
  });

  // Image generate button
  const sdBtn = card.querySelector('.sd-gen-btn');
  if (sdBtn) {
    const settings = sdSettings();
    sdBtn.textContent = settings.source === 'cloud' ? '🎨 Generate with Cloud AI' : '🎨 Generate with SD';

    sdBtn.addEventListener('click', () => {
      const prompt = decodeURIComponent(sdBtn.dataset.prompt);
      const idx = sdBtn.dataset.index;
      generateImage(prompt, idx, sdBtn);
    });
  }




  return card;
}

async function handleChoiceSelection(choiceIndex) {
  if (!state.storySettings || !state.currentStory) return;
  
  const story = state.currentStory;
  const choiceLabel = story.choices[choiceIndex];

  // Logic Change: No AI call needed! We already have the endings.
  const endingKey = choiceIndex === 0 ? 'ending_if_choice_1' : 'ending_if_choice_2';
  const finalScene = story[endingKey];

  if (!finalScene) {
    showToast('❌ Error: Finale not found in memory', 'error');
    return;
  }

  showLoading(true);
  setProgress(50, 'Revealing the final act...');
  await sleep(800);

  // Append the ending as Scene 4
  story.scenes.push(finalScene);
  
  // Update state
  state.currentStory.status = 'completed';
  state.isInProgress = false;

  showLoading(false);
  
  // Re-render
  renderStory(story);
  
  // Auto-play narration for the new finale
  setTimeout(() => {
    const idx = story.scenes.length - 1;
    const btn = document.querySelector(`.tts-btn[data-narr="${idx}"]`);
    if (btn) speakText(finalScene.narration, btn);
  }, 600);

  saveToHistory(story);
  showToast('✨ Tale Completed!', 'success');

  // Smooth scroll to the new finale
  const newEl = elScenes.lastElementChild;
  if (newEl) newEl.scrollIntoView({ behavior: 'smooth' });
}

function buildChoicesHTML(choices, idx) {
  const letters = ['A', 'B'];
  const btns = choices.map((c, i) => `
    <button class="choice-btn" data-choice="${i}">
      <span class="choice-letter">${letters[i]}</span>
      <span class="choice-text">${esc(c)}</span>
    </button>
  `).join('');

  return `
    <div class="choices-section">
      <div class="choices-label">🌿 Your Decision — How will this end?</div>
      <div class="choices-grid">${btns}</div>
    </div>
  `;
}


// ── SCENE DETAIL MODAL ─────────────────────────────────────────────
function openSceneModal(scene) {
  elModalBody.innerHTML = `
    <h3 style="font-family:'Cinzel',serif;font-size:1.2rem;margin-bottom:18px;color:var(--accent-1)">
      Scene ${scene.scene_number}: ${esc(scene.title)}
    </h3>
    <div style="display:flex;flex-direction:column;gap:16px;font-size:0.88rem;color:var(--text-secondary);line-height:1.7">
      <div><strong style="color:var(--accent-1)">🎥 Visual:</strong><br>${esc(scene.visual_description)}</div>
      <div><strong style="color:var(--gold)">🎙️ Narration:</strong><br><em style="font-family:'Playfair Display',serif;color:var(--text-primary)">${esc(scene.narration)}</em></div>
      <div><strong style="color:#9b59f5">🖼️ Image Prompt:</strong><br>${esc(scene.image_prompt)}</div>
      <div><strong style="color:var(--success)">🎵 Sound:</strong><br>${esc(scene.sound_design)}</div>
      ${scene.moral ? `<div style="margin-top:10px; padding:12px; background:rgba(46,204,113,0.1); border:1px solid var(--success); border-radius:8px;"><strong style="color:var(--success)">🌱 Moral:</strong><br>${esc(scene.moral)}</div>` : ''}
      ${scene.choices && scene.choices.length ? `<div><strong style="color:var(--accent-3)">🌿 Choices:</strong><br>${scene.choices.map((c, i) => `<div style="margin-top:6px">→ ${esc(c)}</div>`).join('')}</div>` : ''}
    </div>
  `;
  elSceneModal.classList.remove('hidden');
}

function closeModal() {
  elSceneModal.classList.add('hidden');
}

// ── TTS — AWS POLLY ────────────────────────────────────────────────
async function speakText(text, btn) {
  const language = $('languageSelect').value;
  const config = VOICE_MAPPING[language] || VOICE_MAPPING['English'];
  
  let textToSpeak = text;

  // Audio Translation Feature
  if (state.enableAudioTranslation) {
    // Determine the source language of the text. 
    // Usually storySettings.language, but defaults to English.
    const sourceLang = state.storySettings?.language || 'English';
    
    if (language !== sourceLang) {
      if (btn) btn.textContent = '⏳ Translating...';
      try {
        textToSpeak = await translateText(text, language);
        showToast(`🎙️ Translated to ${language}`, 'info');
      } catch (err) {
        console.error('Translation error:', err);
        showToast('⚠️ Translation failed, using original', 'error');
      }
    }
  }

  // TTS Fix: No character limit slicing, we handle chunking for TTS engines that need it.
  const safeText = textToSpeak || '';

  // Stop any in-progress audio first
  if (state.isSpeaking) {
    stopTTS();
    if (btn && btn.classList.contains('playing')) {
       if (btn) btn.textContent = '▶ Play Narration';
       return; 
    }
  }

  // Generate a unique playback ID to prevent overlaps if multiple requests happen
  const playbackId = Date.now();
  state.currentPlaybackId = playbackId;

  // 1. TAMIL SPECIAL HANDLING (Google Free TTS)
  if (config.googleTTS) {
    if (btn) { btn.classList.add('playing'); btn.textContent = '⏳ Loading...'; }
    
    // Chunk Tamil text into smaller parts for Google TTS (~180 chars max)
    const chunks = safeText.match(/[^.!?]+[.!?]+|[^.!?]+/g) || [safeText];
    let chunkIdx = 0;

    const playNextChunk = () => {
      // Stop if cancelled by another play or stop request
      if (state.currentPlaybackId !== playbackId || !state.isSpeaking) {
         if (btn) { btn.classList.remove('playing'); btn.textContent = '▶ Play Narration'; }
         return;
      }

      if (chunkIdx >= chunks.length) {
        state.isSpeaking = false;
        currentAudio = null;
        if (btn) { btn.classList.remove('playing'); btn.textContent = '▶ Play Narration'; }
        return;
      }

      let chunk = chunks[chunkIdx].trim();
      if (!chunk) {
        chunkIdx++;
        return playNextChunk();
      }
      
      // If a single sentence is still too long, fall back to simple chunking
      if (chunk.length > 180) chunk = chunk.substring(0, 180);

      const url = `https://translate.google.com/translate_tts?ie=UTF-8&q=${encodeURIComponent(chunk)}&tl=ta&client=tw-ob`;
      const audio = new Audio(url);
      currentAudio = audio;
      state.isSpeaking = true;
      if (btn) { btn.textContent = '⏹ Stop'; }

      audio.onended = () => {
        chunkIdx++;
        playNextChunk();
      };

      audio.onerror = (err) => {
        console.error("Google TTS Error on chunk:", err);
        chunkIdx++;
        playNextChunk(); // skip the failing chunk
      };

      audio.play().catch(err => {
        console.error("Audio playback error:", err);
        chunkIdx++;
        playNextChunk();
      });
    };

    playNextChunk();
    return;
  }

  // 2. AWS POLLY HANDLING
  if (pollyClient && config.polly) {
    const params = {
      Text: safeText,
      OutputFormat: 'mp3',
      VoiceId: config.polly,
      Engine: config.engine || 'neural',
    };

    if (btn) { btn.classList.add('playing'); btn.textContent = '⏳ Loading...'; }

    pollyClient.synthesizeSpeech(params, (err, data) => {
      if (err) {
        console.error('Polly error:', err);
        speakWithBrowser(safeText, config.lang, btn);
        return;
      }
      const blob = new Blob([data.AudioStream], { type: 'audio/mpeg' });
      const url = URL.createObjectURL(blob);
      const audio = new Audio(url);
      currentAudio = audio;
      state.isSpeaking = true;
      if (btn) { btn.textContent = '⏹ Stop'; }
      audio.onended = () => {
        state.isSpeaking = false;
        URL.revokeObjectURL(url);
        currentAudio = null;
        if (btn) { btn.classList.remove('playing'); btn.textContent = '▶ Play Narration'; }
      };
      audio.play();
    });
    return;
  }

  // 3. BROWSER FALLBACK
  speakWithBrowser(safeText, config.lang, btn);
}

/** Langbly Translation API Call (Google v2 compatible) */
async function translateText(text, targetLang) {
  const langCodeMap = { 'English': 'en', 'Tamil': 'ta', 'Hindi': 'hi' };
  const target = langCodeMap[targetLang] || 'en';
  
  try {
    const url = `https://api.langbly.com/v2?key=${LANGLY_API_KEY}`;
    const response = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ q: text, target })
    });
    
    if (!response.ok) throw new Error('Langbly API error');
    const data = await response.json();
    return data.data?.translations?.[0]?.translatedText || text;
  } catch (err) {
    throw err;
  }
}

function speakWithBrowser(safeText, langCode, btn) {
  if (!window.speechSynthesis) { showToast('⚠️ TTS not supported', 'error'); return; }
  if (btn) { btn.classList.add('playing'); btn.textContent = '⏹ Stop'; }
  
  const utterance = new SpeechSynthesisUtterance(safeText);
  utterance.lang = langCode; 
  utterance.rate = 0.95;
  
  // Voice loading fix: wait for voices or use fallback
  const getPreferredVoice = () => {
    const voices = window.speechSynthesis.getVoices();
    return voices.find(v => v.lang.startsWith(langCode.split('-')[0])) || voices[0];
  };

  const setVoice = () => {
    const preferred = getPreferredVoice();
    if (preferred) utterance.voice = preferred;
    
    utterance.onstart = () => { state.isSpeaking = true; };
    utterance.onend = utterance.onerror = () => { 
      state.isSpeaking = false; 
      if (btn) { btn.classList.remove('playing'); btn.textContent = '▶ Play Narration'; } 
    };
    
    state.ttsUtterance = utterance;
    window.speechSynthesis.speak(utterance);
  };

  if (window.speechSynthesis.getVoices().length === 0) {
    window.speechSynthesis.onvoiceschanged = () => {
      window.speechSynthesis.onvoiceschanged = null; // Clean up
      setVoice();
    };
  } else {
    setVoice();
  }
}

function readAllNarration() {
  if (!state.currentStory) return;
  const fullText = state.currentStory.scenes.map(s => s.narration).join(' ... ');
  speakText(fullText, null);
  showToast('🔊 Reading all narration with AWS Polly...', 'info');
}

function stopTTS() {
  // Stop Polly audio
  if (currentAudio) {
    currentAudio.pause();
    currentAudio = null;
  }
  // Stop browser TTS fallback
  if (window.speechSynthesis) window.speechSynthesis.cancel();
  state.isSpeaking = false;
  document.querySelectorAll('.tts-btn.playing').forEach(b => {
    b.classList.remove('playing');
    b.textContent = '▶ Play Narration';
  });
}

// ── JSON / EXPORT ──────────────────────────────────────────────────
function toggleJSONViewer() {
  elJsonViewer.classList.toggle('hidden');
}

function exportJSON() {
  if (!state.currentStory) return;
  const blob = new Blob([JSON.stringify(state.currentStory, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${(state.currentStory.title || 'story').replace(/\s+/g, '_')}.json`;
  a.click();
  URL.revokeObjectURL(url);
  showToast('📥 JSON exported!', 'success');
}

function copyToClipboard(text) {
  navigator.clipboard.writeText(text).then(() => {
    showToast('📋 Copied to clipboard!', 'success');
  }).catch(() => {
    showToast('⚠️ Could not copy (check browser permissions)', 'error');
  });
}

// ── HISTORY ────────────────────────────────────────────────────────
function saveToHistory(story) {
  const entry = {
    id: Date.now(),
    title: story.title,
    genre: story.genre,
    date: new Date().toLocaleString(),
    story,
  };
  state.history.unshift(entry);
  if (state.history.length > 20) state.history = state.history.slice(0, 20);
  localStorage.setItem('cineai_history', JSON.stringify(state.history));
  renderHistory();
}

function renderHistory() {
  if (!state.history.length) {
    elHistoryGrid.innerHTML = '<p class="empty-state">No stories generated yet. Create your first story!</p>';
    return;
  }
  elHistoryGrid.innerHTML = '';
  state.history.forEach(entry => {
    const item = document.createElement('div');
    item.className = 'history-item';
    item.innerHTML = `
      <div class="history-item-title">${esc(entry.title || 'Untitled')}</div>
      <div class="history-item-meta">📚 ${esc(entry.genre || '')} &nbsp;·&nbsp; ${entry.date}</div>
    `;
    item.addEventListener('click', () => {
      state.currentStory = entry.story;
      renderStory(entry.story);
      switchSection('generate', $('navGenerate'));
      showToast('📖 Story loaded from history', 'info');
    });
    elHistoryGrid.appendChild(item);
  });
}

// ── LOADING ────────────────────────────────────────────────────────
const loadingMessages = [
  'Consulting the narrative oracle...',
  'Weaving cinematic threads...',
  'Crafting character arcs...',
  'Writing image prompts...',
  'Composing narration...',
  'Adding sound design...',
  'Finalizing branching choices...',
];
let loadingMsgTimer = null;

function showLoading(show) {
  if (show) {
    elLoading.classList.remove('hidden');
    let i = 0;
    loadingMsgTimer = setInterval(() => {
      elLoadingMsg.textContent = loadingMessages[i % loadingMessages.length];
      i++;
    }, 1400);
  } else {
    elLoading.classList.add('hidden');
    clearInterval(loadingMsgTimer);
    elLoadingMsg.textContent = '';
    elProgress.style.width = '0%';
  }
}

function setProgress(pct, msg) {
  elProgress.style.width = pct + '%';
  if (msg) elLoadingMsg.textContent = msg;
}

// ── RESET ──────────────────────────────────────────────────────────
function resetToGenerator() {
  elStorySection.classList.add('hidden');
  $('sectionGenerate').classList.remove('hidden');
  state.currentStory = null;
  stopTTS();
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

// ── STABLE DIFFUSION ───────────────────────────────────────────────

/** Read current SD settings from the UI */
function sdSettings() {
  const source = document.querySelector('input[name="imageSource"]:checked')?.value || 'cloud';
  const getVal = (id, def) => {
    const el = $(id);
    return el ? el.value : def;
  };

  return {
    source,
    url: (getVal('sdUrl', 'http://127.0.0.1:7860')).replace(/\/$/, ''),
    sampler: getVal('sdSampler', 'DPM++ 2M Karras'),
    steps: parseInt(getVal('sdSteps', '25')) || 25,
    cfg: parseFloat(getVal('sdCfg', '7')) || 7,
    width: parseInt(getVal('sdWidth', '768')) || 768,
    height: parseInt(getVal('sdHeight', '768')) || 768,
  };
}

/** Ping the SD WebUI to check if it's running */
async function testSDConnection() {
  const { url } = sdSettings();
  const btn = $('btnTestSD');
  const status = $('sdStatus');
  btn.textContent = '⏳ Testing...';
  btn.disabled = true;
  try {
    const res = await fetch(`${url}/sdapi/v1/samplers`, { signal: AbortSignal.timeout(5000) });
    if (res.ok) {
      status.textContent = 'Connected ✓';
      status.style.cssText = 'background:rgba(46,204,113,0.15);color:#2ecc71';
      showToast('✅ SD WebUI is online!', 'success');
    } else {
      throw new Error(`HTTP ${res.status}`);
    }
  } catch (e) {
    status.textContent = 'Offline';
    status.style.cssText = 'background:rgba(255,107,107,0.15);color:#ff6b6b';
    showToast('❌ Cannot reach SD. Is it running with --api flag?', 'error');
  } finally {
    btn.textContent = '🔌 Test Connection';
    btn.disabled = false;
  }
}

/** Generate one image for a scene using local SD */
/** Generate one image for a scene using either Cloud or Local SD */
async function generateImage(prompt, sceneIndex, triggerBtn) {
  const cfg = sdSettings();

  if (triggerBtn) triggerBtn.disabled = true;

  if (cfg.source === 'cloud') {
    await generateCloudImage(prompt, sceneIndex, triggerBtn);
  } else {
    await generateLocalSDImage(prompt, sceneIndex, triggerBtn);
  }

  if (triggerBtn) {
    triggerBtn.disabled = false;
    triggerBtn.textContent = cfg.source === 'cloud' ? '🎨 Generate with Cloud AI' : '🎨 Generate with SD';
  }
}

/** Generate images via Pollinations.ai (Free Cloud) */
async function generateCloudImage(prompt, sceneIndex, triggerBtn) {
  const wrap = $(`sdImg-${sceneIndex}`);
  if (wrap) {
    wrap.classList.remove('hidden');
    wrap.innerHTML = `<div class="sd-loading-box"><div class="sd-spinner"></div><span>🎨 Fetching from Cloud AI...</span></div>`;
  }

  const seed = Math.floor(Math.random() * 999999);
  const cleanPrompt = prompt.trim().replace(/\n/g, ' ').replace(/[^\x00-\x7F]/g, "").replace(/["']/g, '');
  
  // Try Turbo model first (Fastest)
  let imageUrl = `https://image.pollinations.ai/prompt/${encodeURIComponent(cleanPrompt)}?width=1024&height=1024&seed=${seed}&nologo=true&model=turbo`;

  try {
    // Attempt to fetch the image as a blob to bypass localized browser security / referer issues
    const response = await fetch(imageUrl);
    if (!response.ok) throw new Error('Cloud AI returned an error');
    
    const blob = await response.blob();
    const localUrl = URL.createObjectURL(blob);

    showCloudImage(wrap, localUrl, sceneIndex);
    showToast(`🖼️ Scene ${parseInt(sceneIndex) + 1} image ready!`, 'success');
  } catch (e) {
    console.warn('Turbo failed, trying Flux fallback...', e);
    
    // Fallback to Flux model if Turbo fails
    try {
      const fallbackUrl = `https://image.pollinations.ai/prompt/${encodeURIComponent(cleanPrompt)}?width=1024&height=1024&seed=${seed}&nologo=true&model=flux`;
      const fallbackResp = await fetch(fallbackUrl);
      if (!fallbackResp.ok) throw new Error('Fallback failed');
      
      const blob = await fallbackResp.blob();
      const localUrl = URL.createObjectURL(blob);
      
      showCloudImage(wrap, localUrl, sceneIndex);
      showToast(`🖼️ Scene ${parseInt(sceneIndex) + 1} ready (Fallback)!`, 'success');
    } catch (err2) {
      if (wrap) wrap.innerHTML = `
        <div class="sd-error-box">
          ❌ Cloud AI is currently busy. <br>
          <button class="sd-retry-btn" onclick="generateImage('${encodeURIComponent(prompt)}', ${sceneIndex}, this)">🔄 Retry Now</button>
        </div>`;
      showToast('❌ Image failed. Check connection.', 'error');
    }
  }
}

/** Original Local SD generation logic */
async function generateLocalSDImage(prompt, sceneIndex, triggerBtn) {
  const cfg = sdSettings();
  const negativePrompt = 'blurry, low quality, watermark, text, logo, deformed, ugly, extra limbs, bad anatomy, low resolution, jpeg artifacts';

  if (triggerBtn) triggerBtn.textContent = '⏳ Generating...';

  const wrap = $(`sdImg-${sceneIndex}`);
  if (wrap) {
    wrap.classList.remove('hidden');
    wrap.innerHTML = `
      <div class="sd-loading-box">
        <div class="sd-spinner"></div>
        <span>Generating scene image… (~${Math.round(cfg.steps * 0.6)}s)</span>
      </div>`;
  }

  try {
    const body = {
      prompt,
      negative_prompt: negativePrompt,
      sampler_name: cfg.sampler,
      steps: cfg.steps,
      cfg_scale: cfg.cfg,
      width: cfg.width,
      height: cfg.height,
      save_images: false,
    };

    const res = await fetch(`${cfg.url}/sdapi/v1/txt2img`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });

    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err?.detail || `SD error ${res.status}`);
    }

    const data = await res.json();
    const base64 = data.images?.[0];
    if (!base64) throw new Error('No image returned from SD');

    showSDImage(wrap, base64, sceneIndex);
    showToast(`🖼️ Scene ${parseInt(sceneIndex) + 1} image ready!`, 'success');
  } catch (e) {
    if (wrap) wrap.innerHTML = `<div class="sd-error-box">❌ ${esc(e.message)}<br><small>Make sure SD is running with <code>--api --cors-allow-origins=*</code></small></div>`;
    showToast('❌ SD generation failed: ' + e.message, 'error');
  }
}

/** Render the base64 image in the scene card */
function showSDImage(wrap, base64, sceneIndex) {
  const src = `data:image/png;base64,${base64}`;
  wrap.innerHTML = `
    <div class="sd-result">
      <img src="${src}" alt="Scene ${parseInt(sceneIndex) + 1}" class="sd-image" />
      <div class="sd-img-controls">
        <a href="${src}" download="scene_${parseInt(sceneIndex) + 1}.png" class="sd-download-btn">⬇ Download</a>
        <button class="sd-regen-btn" data-index="${sceneIndex}">🔄 Regenerate</button>
      </div>
    </div>`;

  // Regen button
  wrap.querySelector('.sd-regen-btn').addEventListener('click', () => {
    const scenes = state.currentStory?.scenes;
    if (scenes && scenes[sceneIndex]) {
      generateSDImage(scenes[sceneIndex].image_prompt, sceneIndex, null);
    }
  });
}

/** Render the cloud image url in the scene card */
function showCloudImage(wrap, url, sceneIndex) {
  wrap.innerHTML = `
    <div class="sd-result">
      <img src="${url}" 
           alt="Scene ${parseInt(sceneIndex) + 1}" 
           class="sd-image" 
           onerror="if(!this.dataset.retried){ this.dataset.retried=true; this.src=this.src.replace('model=turbo','model=flux'); console.log('Retrying with flux...'); } else { this.style.display='none'; this.parentElement.innerHTML+='<div class=\'sd-error-box\'>⚠️ Connection unstable. Please click Regenerate.</div>'; }" />
      <div class="sd-img-controls">
        <a href="${url}" target="_blank" class="sd-download-btn">🔗 View Original</a>
        <button class="sd-regen-btn" data-index="${sceneIndex}">🔄 Regenerate</button>
      </div>
    </div>`;

  // Regen button
  wrap.querySelector('.sd-regen-btn').addEventListener('click', () => {
    const scenes = state.currentStory?.scenes;
    if (scenes && scenes[sceneIndex]) {
      generateImage(scenes[sceneIndex].image_prompt, sceneIndex, null);
    }
  });
}

/** Generate images for every scene sequentially */
async function generateAllImages() {
  if (!state.currentStory) { showToast('⚠️ Generate a story first', 'error'); return; }
  const scenes = state.currentStory.scenes;
  const btn = $('btnGenAllImages');
  btn.disabled = true;
  btn.textContent = '⏳ Generating...';
  
  const source = sdSettings().source;
  showToast(`🎨 Generating ${scenes.length} ${source} images… please wait`, 'info');

  for (let i = 0; i < scenes.length; i++) {
    const sdBtn = $(`sdBtn-${i}`);
    await generateImage(scenes[i].image_prompt, i, sdBtn);
    await sleep(source === 'cloud' ? 100 : 300); // cloud is faster
  }

  btn.disabled = false;
  btn.textContent = '🎨 Generate All Images';
  showToast('✅ All scene images generated!', 'success');
}

// ── TOAST ──────────────────────────────────────────────────────────
function showToast(msg, type = 'info') {
  const icons = { success: '✅', error: '❌', info: 'ℹ️' };
  const toast = document.createElement('div');
  toast.className = `toast ${type}`;
  toast.innerHTML = `<span>${icons[type] || ''}</span><span>${msg}</span>`;
  elToastContainer.appendChild(toast);
  setTimeout(() => toast.remove(), 3800);
}

// ── UTILS ──────────────────────────────────────────────────────────
function esc(str) {
  if (!str) return '';
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function sleep(ms) { return new Promise(r => setTimeout(r, ms)); }

// ── PARTICLE CANVAS ────────────────────────────────────────────────
function initParticles() {
  const canvas = $('particleCanvas');
  const ctx = canvas.getContext('2d');

  const resize = () => {
    canvas.width = window.innerWidth;
    canvas.height = window.innerHeight;
  };
  resize();
  window.addEventListener('resize', resize);

  const count = Math.min(80, Math.floor(window.innerWidth / 18));
  const particles = Array.from({ length: count }, () => ({
    x: Math.random() * window.innerWidth,
    y: Math.random() * window.innerHeight,
    r: Math.random() * 1.5 + 0.4,
    dx: (Math.random() - 0.5) * 0.25,
    dy: -(Math.random() * 0.3 + 0.1),
    life: Math.random(),
    alpha: Math.random() * 0.6 + 0.1,
    hue: Math.random() > 0.5 ? 220 : 270,
  }));

  function tick() {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    particles.forEach(p => {
      p.x += p.dx;
      p.y += p.dy;
      p.life += 0.003;
      if (p.y < -4) { p.y = canvas.height + 4; p.x = Math.random() * canvas.width; }
      if (p.x < -4) p.x = canvas.width + 4;
      if (p.x > canvas.width + 4) p.x = -4;

      const pulse = (Math.sin(p.life * Math.PI * 2) + 1) / 2;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r + pulse * 0.5, 0, Math.PI * 2);
      ctx.fillStyle = `hsla(${p.hue}, 80%, 70%, ${p.alpha * (0.5 + pulse * 0.5)})`;
      ctx.fill();
    });
    requestAnimationFrame(tick);
  }
  tick();
}

// ── START ──────────────────────────────────────────────────────────
document.addEventListener('DOMContentLoaded', init);
