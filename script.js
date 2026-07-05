import { pipeline } from 'https://cdn.jsdelivr.net/npm/@xenova/transformers@2.17.2';

// FLORES-200 language codes used by NLLB-200
const LANGUAGES = [
  ["English","eng_Latn"],["Spanish","spa_Latn"],["French","fra_Latn"],["German","deu_Latn"],
  ["Italian","ita_Latn"],["Portuguese","por_Latn"],["Russian","rus_Cyrl"],["Japanese","jpn_Jpan"],
  ["Korean","kor_Hang"],["Chinese (Simplified)","zho_Hans"],["Arabic","arb_Arab"],
  ["Hindi","hin_Deva"],["Turkish","tur_Latn"],["Dutch","nld_Latn"],["Swedish","swe_Latn"],
  ["Polish","pol_Latn"],["Vietnamese","vie_Latn"],["Thai","tha_Thai"],["Indonesian","ind_Latn"],["Greek","ell_Grek"]
];

const sourceSelect = document.getElementById('sourceLang');
const targetSelect = document.getElementById('targetLang');
[sourceSelect, targetSelect].forEach(select=>{
  LANGUAGES.forEach(([label,code])=>{
    const opt = document.createElement('option');
    opt.value = code; opt.textContent = label;
    select.appendChild(opt);
  });
});
sourceSelect.value = "eng_Latn";
targetSelect.value = "spa_Latn";

const inputEl = document.getElementById('inputText');
const outputEl = document.getElementById('outputText');
const statusLabel = document.getElementById('statusLabel');
const consoleEl = document.getElementById('console');
const loadBtn = document.getElementById('loadBtn');
const modelStatusText = document.getElementById('modelStatusText');
const modelStatusPct = document.getElementById('modelStatusPct');
const progressFill = document.getElementById('progressFill');

let translator = null;
let modelLoading = false;
let debounceTimer = null;
let requestSeq = 0;

// Track download progress across the several files (encoder, decoder, tokenizer, config)
const fileProgress = {};
function onProgress(data){
  if (data.status === 'progress' && data.file){
    fileProgress[data.file] = data.progress || 0;
    const values = Object.values(fileProgress);
    const avg = values.reduce((a,b)=>a+b,0) / values.length;
    progressFill.style.width = avg.toFixed(1) + '%';
    modelStatusPct.textContent = avg.toFixed(0) + '%';
    modelStatusText.textContent = 'Downloading model — ' + data.file;
  } else if (data.status === 'done'){
    modelStatusText.textContent = 'Preparing ' + (data.file || 'model') + '…';
  }
}

async function loadModel(){
  if (translator || modelLoading) return;
  modelLoading = true;
  loadBtn.disabled = true;
  loadBtn.textContent = 'Loading model…';
  modelStatusText.textContent = 'Starting download…';

  try{
    translator = await pipeline('translation', 'Xenova/nllb-200-distilled-600M', {
      quantized: true,
      progress_callback: onProgress
    });
    modelStatusText.textContent = 'Model ready — running locally in this tab';
    modelStatusPct.textContent = '100%';
    progressFill.style.width = '100%';
    loadBtn.style.display = 'none';
    inputEl.disabled = false;
    inputEl.placeholder = 'Start typing...';
    inputEl.focus();
  }catch(err){
    modelStatusText.textContent = 'Model failed to load — check your connection and retry';
    loadBtn.disabled = false;
    loadBtn.textContent = 'Retry loading model';
  }finally{
    modelLoading = false;
  }
}

loadBtn.addEventListener('click', loadModel);

async function translateText(text, srcLang, tgtLang){
  const mySeq = ++requestSeq;
  consoleEl.classList.add('loading');
  statusLabel.textContent = 'translating…';
  statusLabel.classList.remove('error');

  try{
    const output = await translator(text, { src_lang: srcLang, tgt_lang: tgtLang });
    if (mySeq !== requestSeq) return; // a newer request superseded this one

    const translated = (output && output[0] && output[0].translation_text) || "";
    outputEl.textContent = translated;
    outputEl.classList.toggle('empty', !translated);
    statusLabel.textContent = 'translated on-device';
  }catch(err){
    if (mySeq !== requestSeq) return;
    statusLabel.textContent = "couldn't translate — try again";
    statusLabel.classList.add('error');
  }finally{
    if (mySeq === requestSeq) consoleEl.classList.remove('loading');
  }
}

function scheduleTranslate(){
  if (!translator) return;
  const text = inputEl.value.trim();
  if (!text){
    outputEl.textContent = "Translation appears here.";
    outputEl.classList.add('empty');
    statusLabel.textContent = "";
    return;
  }
  clearTimeout(debounceTimer);
  debounceTimer = setTimeout(()=>translateText(text, sourceSelect.value, targetSelect.value), 700);
}

inputEl.addEventListener('input', scheduleTranslate);
sourceSelect.addEventListener('change', scheduleTranslate);
targetSelect.addEventListener('change', scheduleTranslate);

document.getElementById('clearBtn').addEventListener('click', ()=>{
  inputEl.value = "";
  scheduleTranslate();
  inputEl.focus();
});

document.getElementById('copyBtn').addEventListener('click', async ()=>{
  const text = outputEl.textContent;
  if (!text || outputEl.classList.contains('empty')) return;
  try{
    await navigator.clipboard.writeText(text);
    const btn = document.getElementById('copyBtn');
    const original = btn.textContent;
    btn.textContent = "Copied";
    setTimeout(()=>{ btn.textContent = original; }, 1400);
  }catch(e){ /* clipboard unavailable, silently ignore */ }
});

document.getElementById('swapBtn').addEventListener('click', ()=>{
  const currentOutput = outputEl.classList.contains('empty') ? "" : outputEl.textContent;
  const prevSource = sourceSelect.value;
  const prevTarget = targetSelect.value;

  sourceSelect.value = prevTarget;
  targetSelect.value = prevSource;
  if (currentOutput) inputEl.value = currentOutput;

  scheduleTranslate();
  inputEl.focus();
});
