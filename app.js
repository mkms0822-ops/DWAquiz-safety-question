(function () {
'use strict';
const TAU = Math.PI * 2;
const $ = id => document.getElementById(id), { QUIZ, LINES, RUBY, VOICE = {} } = window;
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const store = { get(k, d) { try { const v = localStorage.getItem('dwaQuiz.' + k); return v === null ? d : JSON.parse(v); } catch (e) { return d; } }, set(k, v) { try { localStorage.setItem('dwaQuiz.' + k, JSON.stringify(v)); } catch (e) {} } };
const set = Object.assign({ prize: 'perfect', count: '3', pool: 'all', gender: 'on', idle: '60', unit: 'A', bgm: 'random', bgmVol: .28, voiceVol: 1, mimiVoice: true, tts: '' }, store.get('set', {}), { pool: 'all' });
const saveSet = () => store.set('set', set);

const AGES = [
  { k: 'kids', lv: 'E', e: '🐣', t: 'ようちえん・ほいくえん', s: 'ぜんぶ ひらがな', c: '#e59a00' },
  { k: 'elem', lv: 'EM', e: '🎒', t: '{小学生|しょうがくせい}', s: 'ふりがなつき', c: '#f4701e' },
  { k: 'teen', lv: 'MH', e: '🏫', t: '中学・高校生', s: 'レベルアップ問題', c: '#0f8a72' },
  { k: 'adult', lv: 'HS', e: '🧑', t: 'おとな', s: 'くらしと家族の防災', c: '#1a6fb5' },
  { k: 'senior', lv: 'HS', e: '🧓', t: 'シニア', s: '60代〜 安心の備え', c: '#7a49c2' }];
const CATS = [
  { k: 'earthquake', e: '🏠', t: '{地震|じしん}', s: 'ゆれから{身|み}を{守|まも}る', c: '#e59a00' },
  { k: 'water', e: '🌊', t: '{津波|つなみ}・{大雨|おおあめ}', s: 'はやめのひなん', c: '#1a6fb5' },
  { k: 'goods', e: '🔦', t: 'そなえ', s: '{水|みず}・ライト・{食|た}べ{物|もの}', c: '#0f8a72' },
  { k: 'safety', e: '🚒', t: '{火事|かじ}・{安全|あんぜん}', s: 'にげかた・119{番|ばん}', c: '#d9263a' },
  { k: 'mix', e: '🎪', t: 'おまかせ', s: 'ぜんぶのテーマから', c: '#7a49c2' }];
const GENDERS = [{ k: 'm', e: '👦', t: 'おとこのこ・{男性|だんせい}', c: '#1a6fb5' }, { k: 'f', e: '👧', t: 'おんなのこ・{女性|じょせい}', c: '#d9263a' }, { k: 'n', e: '😊', t: 'こたえない・そのほか', c: '#e59a00' }];

const st = { screen: 'title', step: 'gender', age: AGES[1], cat: CATS[4], qs: [], i: 0, score: 0, marks: [], locked: true, seq: null, ansSeq: null, session: 0 };
const fmt = s => st.age.k === 'kids' ? s.split('／').map(p => `<span class="ph">${esc(RUBY.kana(p))}</span>`).join(' ') : 'EM'.includes(st.age.lv[0]) && st.age.k === 'elem' ? RUBY.ruby(s) : esc(RUBY.plain(s));

/* ===== 音 ===== */
let ac = null;
function audio() { if (!ac) { const A = window.AudioContext || window.webkitAudioContext; if (A) ac = new A(); } if (ac && ac.state === 'suspended') ac.resume().catch(() => {}); return ac; }
function tone(f, at, dur, vol, type) { const c = audio(); if (!c) return; const o = c.createOscillator(), g = c.createGain(), t = c.currentTime + at; o.type = type || 'sine'; o.frequency.value = f; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + .008); g.gain.exponentialRampToValueAtTime(.0008, t + dur); o.connect(g).connect(c.destination); o.start(t); o.stop(t + dur + .03); }
function drum(at, vol) { const c = audio(); if (!c) return; const o = c.createOscillator(), g = c.createGain(), t = c.currentTime + at; o.frequency.setValueAtTime(170, t); o.frequency.exponentialRampToValueAtTime(55, t + .16); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(.001, t + .34); o.connect(g).connect(c.destination); o.start(t); o.stop(t + .36); }
const SFX = {
  tap() { tone(784, 0, .1, .14, 'triangle'); tone(1175, .05, .13, .12, 'triangle'); return 120; },
  start() { [523, 659, 784, 1047].forEach((f, i) => tone(f, i * .08, .35, .15, 'triangle')); drum(0, .55); drum(.32, .6); return 520; },
  ok() { [[988, 0], [784, .15], [988, .3], [1319, .45]].forEach(n => { tone(n[0], n[1], .5, .2); tone(n[0] * 2, n[1], .3, .05); }); return 850; },
  ng() { tone(330, 0, .22, .16, 'triangle'); tone(262, .2, .36, .16, 'triangle'); return 560; },
  clear() { drum(0, .7); drum(.16, .6); drum(.32, .8); [523, 659, 784, 1047, 784, 1047, 1319].forEach((f, i) => tone(f, .32 + i * .11, .5, .16, 'triangle')); return 1300; }
};
const wait = (ms, id) => new Promise(r => setTimeout(() => r(id === undefined || id === playId), ms));

/* 声：ミミの音声ファイル → なければ端末の日本語音声。playId が変わったら必ず止まる */
const voiceEl = new Audio(); voiceEl.preload = 'auto';
const SILENT = 'data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YQAAAAA=';
let playId = 0, clip = null, tts = 0, voiceOn = store.get('voiceOn', true), finishClip = null, unlocked = false; const extra = {};
function unlock() { audio(); if (unlocked) return; unlocked = true; if (!clip) { voiceEl.src = SILENT; voiceEl.play().catch(() => {}); } if ('speechSynthesis' in window) { try { const u = new SpeechSynthesisUtterance(' '); u.volume = 0; speechSynthesis.speak(u); } catch (e) {} } }
addEventListener('pointerdown', unlock, { capture: true, passive: true }); addEventListener('keydown', unlock, true);
const voiceFile = n => { if (extra[n]) return { url: extra[n], env: null }; if (!set.mimiVoice) return null; for (const x of ['.mp3', '.wav']) if (VOICE[n + x] !== undefined) return { url: 'voice/' + n + x, env: VOICE[n + x] }; return null; };
const jaVoices = () => ('speechSynthesis' in window ? speechSynthesis.getVoices() : []).filter(v => /^ja/i.test(v.lang));
function bestVoice() { const vs = jaVoices(); return vs.find(v => v.voiceURI === set.tts) || ['Nanami', 'O-Ren', 'Kyoko', 'Google 日本語', 'Haruka', 'Ayumi', 'Sayaka'].map(k => vs.find(v => v.name.includes(k))).find(Boolean) || vs[0]; }
const readable = s => s.replace(/DWA/g, 'ディーダブリューエー').replace(/171/g, 'いち なな いち ').replace(/119番/g, 'ひゃくじゅうきゅう番').replace(/110番/g, 'ひゃくとお番').replace(/1人1日/g, 'ひとり いちにち').replace(/1日と15日/g, 'ついたちと じゅうごにち').replace(/「お・か・し・も」/g, '「おかしも」').replace(/[「」]/g, ' ');
function stopVoice() { playId++; clip = null; tts = 0; if (finishClip) { const f = finishClip; finishClip = null; f(); } try { voiceEl.pause(); } catch (e) {} if ('speechSynthesis' in window) speechSynthesis.cancel(); talking(false); highlight(-1); duck(false); }
function talking(on) { Mimi.all.forEach(m => m.setTalking(on)); }
function playClip(f, id) { return new Promise(res => { let t; const done = ok => { if (finishClip !== end) return; finishClip = null; clearTimeout(t); voiceEl.onended = voiceEl.onerror = null; clip = null; res(ok); }, end = () => done(true); finishClip = end;
  voiceEl.onended = end; voiceEl.onerror = () => done(false); voiceEl.src = f.url; voiceEl.volume = +set.voiceVol; clip = f; t = setTimeout(end, 25000); voiceEl.play().catch(() => { if (id === playId) done(false); }); }); }
function playTTS(text, id) { return new Promise(res => { const v = 'speechSynthesis' in window && bestVoice(); if (!v) { tts = 1; setTimeout(() => { tts = 0; res(); }, Math.min(1600, 300 + text.length * 25)); return; }
  const u = new SpeechSynthesisUtterance(readable(text)); u.lang = 'ja-JP'; u.voice = v; u.pitch = 1.25; u.rate = 1; u.volume = +set.voiceVol; let end = false; const done = () => { if (end) return; end = true; clearTimeout(t); tts = 0; res(); }; const t = setTimeout(done, 2500 + text.length * 260);
  u.onstart = () => { if (id === playId) tts = 1; }; u.onend = u.onerror = done; playTTS.keep = u; speechSynthesis.speak(u); }); }
async function speak(seq) { stopVoice(); if (!voiceOn || !seq) return; const id = playId; duck(true); talking(true);
  for (const s of seq) { if (id !== playId) return; if (s.hi !== undefined) highlight(s.hi); const f = voiceFile(s.n); let ok = false; if (f) ok = await playClip(f, id); if (id !== playId) return; if (!ok) await playTTS(s.t, id); if (id !== playId) return; if (s.gap && !(await wait(s.gap, id))) return; }
  talking(false); highlight(-1); duck(false); }
const line = (n, gap) => ({ n, t: LINES[n], gap });
let tphase = 0;
Mimi.onFrame = dt => { if (clip && !voiceEl.paused) { const t = voiceEl.currentTime; if (clip.env) return (+clip.env[Math.floor(t * 25)] || 0) / 9; tts = 0; tphase += dt; return .35 + .35 * Math.sin(tphase * 21) * Math.sin(tphase * 6.3); } if (tts) { tphase += dt; return Math.max(0, .42 + .4 * Math.sin(tphase * 19) + .2 * Math.sin(tphase * 7.7)); } return 0; };

/* BGM */
const bgm = $('bgm'); let bgmOn = store.get('bgmOn', true), bgmIdx = -1, ducked = false, started = false, fest = '';
function festival() { if (fest) return fest; const sr = 22050, b = 60 / 132, N = Math.floor(sr * b * 16), a = new Float32Array(N), n = { C: 523.25, D: 587.33, E: 659.25, G: 783.99, A: 880, c: 1046.5, g: 392 };
  [[0, .5, 'G'], [.5, .5, 'E'], [1, .5, 'G'], [1.5, .5, 'A'], [2, 1, 'c'], [3, .5, 'A'], [3.5, .5, 'G'], [4, .5, 'E'], [4.5, .5, 'D'], [5, .5, 'C'], [5.5, .5, 'D'], [6, 1.5, 'E'], [7.5, .5, 'G'], [8, .5, 'A'], [8.5, .5, 'G'], [9, .5, 'E'], [9.5, .5, 'G'], [10, 1, 'A'], [11, .5, 'c'], [11.5, .5, 'A'], [12, .5, 'G'], [12.5, .5, 'E'], [13, .5, 'D'], [13.5, .5, 'E'], [14, 1.5, 'C'], [15.5, .5, 'g']].forEach(m => { const s = Math.floor(m[0] * b * sr), L = m[1] * b * sr, f = n[m[2]]; for (let i = 0; i < L && s + i < N; i++) { const t = i / sr; a[s + i] += (Math.sin(TAU * f * t + Math.sin(TAU * 5.5 * t) * .35) * .22 + Math.sin(TAU * 2 * f * t) * .05) * Math.min(1, t / .02) * Math.exp(-t * 2.2) * Math.min(1, (L - i) / 300); } });
  for (let k = 0; k < 16; k++) { const s = Math.floor(k * b * sr); for (let i = 0; i < sr * .32 && s + i < N; i++) { const t = i / sr; a[s + i] += k % 2 ? (Math.sin(TAU * 680 * t) * .2 + (Math.random() - .5) * .2) * Math.exp(-t * 28) : Math.sin(TAU * (52 * t + 145 / 14 * (1 - Math.exp(-14 * t)))) * .4 * Math.exp(-t * 11); } }
  const d = new DataView(new ArrayBuffer(44 + N * 2)), w = (o, s) => [...s].forEach((c, i) => d.setUint8(o + i, c.charCodeAt(0))); w(0, 'RIFF'); d.setUint32(4, 36 + N * 2, true); w(8, 'WAVEfmt '); d.setUint32(16, 16, true); d.setUint16(20, 1, true); d.setUint16(22, 1, true); d.setUint32(24, sr, true); d.setUint32(28, sr * 2, true); d.setUint16(32, 2, true); d.setUint16(34, 16, true); w(36, 'data'); d.setUint32(40, N * 2, true); for (let i = 0; i < N; i++) d.setInt16(44 + i * 2, Math.max(-1, Math.min(1, a[i])) * 32767, true);
  return fest = URL.createObjectURL(new Blob([d], { type: 'audio/wav' })); }

function loadBgm() { bgm.onended = bgm.onerror = null; bgm.loop = set.bgm !== 'random'; if (set.bgm === 'none') { bgm.pause(); return false; } if (set.bgm === 'festival') { bgm.src = festival(); return true; }
  let i = +set.bgm - 1; if (set.bgm === 'random') { do i = Math.random() * 3 | 0; while (i === bgmIdx); bgm.onended = () => { if (loadBgm()) playBgm(); }; } bgmIdx = i;
  bgm.onerror = () => { bgm.onerror = null; bgm.loop = true; bgm.src = festival(); playBgm(); }; bgm.src = 'bgm/bgm' + (i + 1) + '.mp3'; return true; }
function playBgm() { if (bgmOn && started && set.bgm !== 'none') { bgm.volume = vol(); bgm.play().catch(() => {}); } }
const vol = () => Math.min(1, +set.bgmVol * (ducked ? .35 : 1)); function duck(on) { ducked = on; bgm.volume = vol(); }
function startBgm() { if (!started) { started = true; if (loadBgm()) playBgm(); } else if (bgm.paused) playBgm(); }

/* ===== ミミ ===== */
const M = {}; let customImg = null; try { customImg = localStorage.getItem('dwaQuiz.img'); } catch (e) {}
const MOOD = { title: 'title', setup: 'guide', quiz: 'ask', answer: 'correct', result: 'result', idle: 'title' };
function buildMimi() { Object.keys(MOOD).forEach(k => { const h = $('m-' + k); if (M[k]) { Mimi.remove(M[k]); delete M[k]; } h.textContent = ''; if (customImg) { const i = new Image(); i.alt = 'ミミ'; i.src = customImg; h.append(i); } else M[k] = Mimi.create(h, { mood: MOOD[k] }); }); $('btn-img-reset').hidden = !customImg; }
let lastPet = 0, petN = -1, stroke = null;
function pet(host) { const m = Object.values(M).find(x => x.host === host); if (m) m.pet(); const now = Date.now(); if (now - lastPet < 2600 || clip || tts) return; lastPet = now; let n; if (Math.random() < .09) n = 10; else do n = Math.random() * 10 | 0; while (n === petN); petN = n;
  host.querySelectorAll('.say').forEach(e => e.remove()); const b = document.createElement('div'); b.className = 'say'; b.textContent = LINES['pet_' + n]; host.append(b); setTimeout(() => b.remove(), 3200); if (st.screen !== 'quiz' || !clip) speak([line('pet_' + n)]); }
addEventListener('pointerdown', e => { const h = e.target.closest && e.target.closest('.mimi'); if (h) { stroke = { h, x: e.clientX, y: e.clientY, d: 0 }; pet(h); } });
addEventListener('pointermove', e => { if (!stroke) return; stroke.d += Math.hypot(e.clientX - stroke.x, e.clientY - stroke.y); stroke.x = e.clientX; stroke.y = e.clientY; if (stroke.d > 160) { stroke.d = 0; pet(stroke.h); } }, { passive: true });
['pointerup', 'pointercancel'].forEach(n => addEventListener(n, () => { stroke = null; }));
function highlight(i) { document.querySelectorAll('.opt').forEach((b, j) => b.classList.toggle('read', i === j)); if (M.quiz) M.quiz.setChoice(i >= 0 ? i : null); }

/* ===== 画面 ===== */
function show(name) { st.screen = name; document.body.dataset.screen = name; document.querySelectorAll('.screen').forEach(s => s.classList.toggle('on', s.id === 's-' + name)); $('btn-home').hidden = name === 'title'; scrollTo(0, 0); touch(); }
let guardUntil = 0; const guard = ms => { guardUntil = performance.now() + ms; }, blocked = () => performance.now() < guardUntil;
function home() { stopVoice(); st.session++; ['o-answer', 'o-idle'].forEach(i => $(i).classList.remove('on')); $('steps').textContent = ''; lead(); if (M.title) M.title.setMood('title'); show('title'); }
function lead() { const n = set.count; $('t-lead').innerHTML = set.prize === 'all' ? `ぜんぶで<b>${n}{問|もん}</b>！ さいごまで{答|こた}えて<br><b>{景品|けいひん}</b>をもらおう！`.replace(/\{([^|]+)\|([^}]+)\}/g, '<ruby>$1<rt>$2</rt></ruby>') : `<b>${n}{問|もん}</b>ぜんぶ{正解|せいかい}すると<br>すてきな<b>{景品|けいひん}</b>をプレゼント！`.replace(/\{([^|]+)\|([^}]+)\}/g, '<ruby>$1<rt>$2</rt></ruby>'); }
const STEPS = { gender: { l: 'せいべつ', q: 'まずは、きみの<br>「せいべつ」を{教|おし}えてね！', v: 'voice_start', list: GENDERS, n: 3 }, age: { l: 'ねんれい', q: 'つぎは、「ねんれい」を<br>えらんでね！', v: 'voice_age', list: AGES, n: 5 }, cat: { l: 'テーマ', q: 'さいごに、ちょうせんする<br>テーマをえらぼう！', v: 'voice_cat', list: CATS, n: 5 } };
const stepKeys = () => set.gender === 'on' ? ['gender', 'age', 'cat'] : ['age', 'cat'];
function setup(step, quiet) { st.step = step; const S = STEPS[step], ks = stepKeys(), at = ks.indexOf(step);
  $('steps').innerHTML = ks.map((k, i) => `<li class="${i < at ? 'done' : i === at ? 'now' : ''}">${i + 1} ${STEPS[k].l}</li>`).join('');
  const kana = step === 'cat' && st.age.k === 'kids'; const f = s => kana ? esc(RUBY.kana(s)) : RUBY.ruby(s);
  $('setup-q').innerHTML = RUBY.ruby(S.q); const box = $('setup-choices'); box.style.setProperty('--n', S.n); box.style.setProperty('--m', 1); box.textContent = '';
  S.list.forEach(o => { const b = document.createElement('button'); b.type = 'button'; b.className = 'pick rowy'; b.style.setProperty('--c', o.c); b.innerHTML = `<span class="e" aria-hidden="true">${o.e}</span><span>${f(o.t)}${o.s ? `<br><small>${f(o.s)}</small>` : ''}</span>`; b.onclick = () => { if (blocked()) return; SFX.tap(); pickStep(step, o); }; box.append(b); });
  guard(350); if (st.screen !== 'setup') show('setup'); else scrollTo(0, 0); if (M.setup) M.setup.setMood('guide');
  if (!quiet) { const sid = ++st.session; stopVoice(); const seq = step === 'age' && set.gender === 'off' ? [line('voice_hello', 200), line('voice_age')] : [line(S.v)]; wait(at ? 150 : 480).then(() => { if (sid === st.session) speak(seq); }); } }
function pickStep(step, o) { if (step === 'gender') setup('age'); else if (step === 'age') { st.age = o; setup('cat'); } else { st.cat = o; begin(); } }
const shuffle = a => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.random() * (i + 1) | 0;[a[i], a[j]] = [a[j], a[i]]; } return a; };
const voiced = q => ['q', 'c1', 'exp'].every(k => VOICE['q' + q.id + '_' + k + '.mp3'] !== undefined || VOICE['q' + q.id + '_' + k + '.wav'] !== undefined || extra['q' + q.id + '_' + k]);

/* 出題：年齢に合う問題から、最近出ていないものを優先。ミックスは別テーマから1問ずつ */
function choose() { const n = +set.count, seen = store.get('seen', []); const ok = q => (set.pool !== 'voiced' || voiced(q));
  const lvs = st.age.lv.split(''); let pool = QUIZ.filter(q => lvs.includes(q.lv) && ok(q)); if (st.cat.k !== 'mix') pool = pool.filter(q => q.cat === st.cat.k);
  if (pool.length < n) { const rest = QUIZ.filter(q => ok(q) && !pool.includes(q) && (st.cat.k === 'mix' || q.cat === st.cat.k)); const o = 'EMHS', d = q => Math.min(...lvs.map(l => Math.abs(o.indexOf(l) - o.indexOf(q.lv)))); pool = pool.concat(shuffle(rest).sort((a, b) => d(a) - d(b)).slice(0, n - pool.length)); }
  const age = q => seen.lastIndexOf(q.id); let list = shuffle(pool).sort((a, b) => age(a) - age(b)), out = [];
  if (st.cat.k === 'mix') { const cats = shuffle(['earthquake', 'water', 'goods', 'safety']); for (let r = 0; out.length < n && r < 9; r++) { const c = cats[r % 4], q = list.find(x => x.cat === c && !out.includes(x)); if (q) out.push(q); } } else out = list.slice(0, n);
  if (out.length < n) out = out.concat(list.filter(q => !out.includes(q)).slice(0, n - out.length));
  store.set('seen', seen.concat(out.map(q => q.id)).slice(-60)); return shuffle(out); }
function begin() { let slots = []; while (slots.length < +set.count) slots = slots.concat(shuffle([0, 1, 2])); 
  st.qs = choose().map((q, i) => { const w = shuffle([1, 2]), order = []; order[slots[i]] = 0; for (let k = 0; k < 3; k++) if (order[k] === undefined) order[k] = w.pop(); return { q, order, slot: slots[i] }; });
  st.i = 0; st.score = 0; st.marks = []; show('quiz'); question(SFX.start()); }
function dots(now) { $('q-dots').innerHTML = st.qs.map((_, i) => `<i class="${st.marks[i] === true ? 'o' : st.marks[i] === false ? 'x' : i === now ? 'now' : ''}">${st.marks[i] === true ? '○' : st.marks[i] === false ? '×' : i + 1}</i>`).join(''); }
function question(delay) { const { q, order } = st.qs[st.i]; $('q-num').textContent = `第${st.i + 1}問`; if (st.age.k === 'kids') $('q-num').textContent = `${st.i + 1}もんめ`; dots(st.i); $('q-tag').textContent = RUBY.kana(CATS.find(c => c.k === q.cat).t); if (st.age.k !== 'kids') $('q-tag').textContent = RUBY.plain(CATS.find(c => c.k === q.cat).t);
  $('q-text').innerHTML = fmt(q.q); const box = $('opts'); box.textContent = '';
  order.forEach((ci, i) => { const b = document.createElement('button'); b.type = 'button'; b.className = 'opt'; b.innerHTML = `<b>${'ABC'[i]}</b><span>${fmt(q.c[ci])}</span>`; b.onclick = () => answer(i); box.append(b); });
  const p = 'q' + q.id + '_'; st.seq = [{ n: p + 'q', t: RUBY.plain(q.q), hi: -1, gap: 320 }]; order.forEach((ci, i) => st.seq.push({ n: 'label_' + i, t: LINES['label_' + i], hi: i, gap: 30 }, { n: p + 'c' + (ci + 1), t: RUBY.plain(q.c[ci]), gap: 240 }));
  if (M.quiz) M.quiz.setMood('ask'); st.locked = false; guard(550); scrollTo(0, 0); const sid = ++st.session; stopVoice(); wait(delay || 250).then(() => { if (sid === st.session && !st.locked) speak(st.seq); }); }
function answer(i) { if (st.locked || blocked()) return; st.locked = true; st.session++; stopVoice(); const { q, slot } = st.qs[st.i], ok = i === slot; st.marks[st.i] = ok; if (ok) st.score++; dots(-1); record(q.id, ok);
  document.querySelectorAll('.opt').forEach((b, j) => b.classList.add(j === slot ? 'ok' : 'ng'));
  const box = $('o-answer').firstElementChild; box.className = 'answer ' + (ok ? 'good' : 'bad'); $('a-title').textContent = ok ? '⭕ だいせいかい！' : 'おしい！ ざんねん'; $('a-correct').innerHTML = `せいかいは <b>${'ABC'[slot]}</b>：${fmt(q.c[0])}`; $('a-exp').innerHTML = fmt(q.exp); $('a-tip').innerHTML = q.tip ? fmt(q.tip) : ''; $('a-src').textContent = '参考：' + q.src; $('btn-next').textContent = st.i + 1 < st.qs.length ? 'つぎの もんだいへ ▶' : 'けっかを みる！ 🎁';
  const p = 'q' + q.id + '_', exp = { n: p + 'exp', t: RUBY.plain(q.exp) }; st.ansSeq = ok ? [line('voice_ok', 240), exp] : [line('voice_ng', 40), line('label_' + slot, 20), { n: p + 'c1', t: RUBY.plain(q.c[0]), gap: 20 }, line('voice_dayo', 260), exp];
  if (M.answer) M.answer.setMood(ok ? 'correct' : 'wrong'); $('o-answer').classList.add('on'); $('o-answer').scrollTop = 0; $('a-title').focus({ preventScroll: true }); guard(700); if (ok) burst(2);
  const sid = st.session; wait(ok ? SFX.ok() : SFX.ng()).then(() => { if (sid === st.session) speak(st.ansSeq); }); touch(); }
function next() { if (blocked() || !$('o-answer').classList.contains('on')) return; SFX.tap(); stopVoice(); $('o-answer').classList.remove('on'); st.i++; if (st.i < st.qs.length) { const s = $('s-quiz'); s.classList.remove('on'); void s.offsetWidth; s.classList.add('on'); question(); } else result(); }

/* ===== けっか・受付番号・記録 ===== */
const day = d => { d = d || new Date(); return `${d.getFullYear()}/${String(d.getMonth() + 1).padStart(2, '0')}/${String(d.getDate()).padStart(2, '0')}`; };
function record(id, ok) { const s = store.get('perQ', {}); s[id] = s[id] || [0, 0]; s[id][0]++; if (ok) s[id][1]++; store.set('perQ', s); }
let current = null;
function result() { const n = st.qs.length, win = set.prize === 'all' || st.score === n, d = new Date(), log = store.get('log', []); let no = ''; if (win) { const c = store.get('no', 0) + 1; store.set('no', c); no = set.unit + '-' + String(c).padStart(3, '0'); }
  current = { t: day(d) + ' ' + d.toTimeString().slice(0, 5), age: RUBY.plain(st.age.t), cat: RUBY.plain(st.cat.t), score: st.score, n, no, given: 0 }; log.push(current); store.set('log', log.slice(-5000));
  const perfect = st.score === n; $('r-rank').innerHTML = RUBY.ruby(perfect ? '{防災|ぼうさい}マスター' : st.score * 2 >= n ? '{防災|ぼうさい}めいじん' : '{防災|ぼうさい}チャレンジャー'); $('r-head').innerHTML = RUBY.ruby(perfect ? 'おめでとう！<br>{全問正解|ぜんもんせいかい}！' : st.score * 2 >= n ? 'よくがんばったね！<br>あと すこし！' : 'ちょうせん<br>ありがとう！'); $('r-score').innerHTML = `${n}もんちゅう <b>${st.score}</b> もん せいかい`;
  $('ticket').hidden = !win; $('tk-n').textContent = no; $('tk-s').innerHTML = `${current.t} ／ ${esc(current.age)} ／ ${st.score}問正解<br>このがめんを うけつけで みせてね`; const s = $('btn-stamp'); s.className = 'stamp'; s.innerHTML = '<span>スタッフ用</span><b>長押しで<br>お渡し済み</b>';
  $('learned').open = false; $('learned-list').innerHTML = st.qs.map(({ q }) => `<li>${fmt(q.q)}<br><b>→ ${fmt(q.c[0])}</b></li>`).join('');
  $('btn-retry').className = 'big-btn small' + (win ? ' ghost' : ''); $('btn-finish').className = 'big-btn small' + (win ? '' : ' ghost');
  if (M.result) M.result.setMood(win ? 'result' : 'resultTry'); show('result'); guard(600); if (win) burst(7); const sid = ++st.session; wait(SFX.clear()).then(() => { if (sid === st.session) speak([line(win ? 'voice_clear' : 'voice_try')]); }); }
function long(btn, fn, tap) { let t = 0; const off = () => { clearTimeout(t); t = 0; btn.classList.remove('hold'); }; btn.addEventListener('pointerdown', e => { if (btn.classList.contains('done')) return; e.preventDefault(); btn.classList.add('hold'); t = setTimeout(() => { off(); fn(); btn._l = 1; }, 800); }); btn.addEventListener('pointerup', () => { if (t && tap) tap(); off(); }); ['pointerleave', 'pointercancel'].forEach(n => btn.addEventListener(n, off)); btn.addEventListener('contextmenu', e => e.preventDefault()); btn.addEventListener('keydown', e => { if (e.key === 'Enter' && !e.repeat) { e.preventDefault(); fn(); } }); }
long($('btn-stamp'), () => { const s = $('btn-stamp'); s.className = 'stamp done'; s.innerHTML = '<b>景品<br>お渡し済</b>'; SFX.tap(); drum(0, .5); if (current) { current.given = 1; const l = store.get('log', []); for (let i = l.length - 1; i >= 0; i--) if (l[i].no === current.no && l[i].t === current.t) { l[i].given = 1; break; } store.set('log', l); } }, () => toast('スタッフが長押しすると「お渡し済み」になります'));
function stats() { const l = store.get('log', []), t = l.filter(x => x.t.startsWith(day())), w = t.filter(x => x.no), g = t.filter(x => x.given), p = store.get('perQ', {}); const hard = Object.keys(p).filter(k => p[k][0] >= 3).map(k => [k, p[k][1] / p[k][0]]).sort((a, b) => a[1] - b[1]).slice(0, 3); const by = AGES.map(a => { const n = RUBY.plain(a.t); return n + ' ' + t.filter(x => x.age === n).length; }).join(' ／ ');
  $('stats').innerHTML = `<div><b>${t.length}</b>きょうの挑戦</div><div><b>${w.length}</b>チケット発行</div><div><b>${g.length}</b>景品お渡し</div><div><b>${l.length}</b>累計の挑戦</div><div class="w">年齢別：${by}</div>` + (hard.length ? `<div class="w">まちがいが多い問題：<br>${hard.map(h => `・${esc(RUBY.plain(QUIZ.find(q => q.id == h[0]).q))}（正解率${Math.round(h[1] * 100)}%）`).join('<br>')}</div>` : ''); }

/* ===== スタッフ設定 ===== */
function toast(m) { const t = $('toast'); t.textContent = m; t.classList.add('on'); clearTimeout(toast.t); toast.t = setTimeout(() => t.classList.remove('on'), 2600); }
function voiceNote() { const v = QUIZ.filter(voiced).length; $('voice-note').textContent = `ミミの声がそろっている問題：${v} / ${QUIZ.length}問${v < QUIZ.length ? '。残りは端末の日本語音声が読みます' + (jaVoices().length ? '' : '（この端末には日本語音声が見つかりません）') : ''}。`; }
function openStaff() { stopVoice(); stats(); voiceNote(); fillVoices(); offlineNote(); document.querySelectorAll('[data-set]').forEach(e => { const k = e.dataset.set; if (e.type === 'checkbox') e.checked = !!set[k]; else e.value = set[k]; }); $('o-staff').classList.add('on'); }
document.querySelectorAll('[data-set]').forEach(e => e.addEventListener(e.type === 'range' ? 'input' : 'change', () => { const k = e.dataset.set; set[k] = e.type === 'checkbox' ? e.checked : e.value; saveSet(); if (k === 'bgm') { started = true; if (loadBgm()) playBgm(); syncBtns(); } if (k === 'bgmVol') bgm.volume = vol(); lead(); }));
function fillVoices() { const s = $('tts-voice'); s.innerHTML = '<option value="">自動</option>' + jaVoices().map(v => `<option value="${esc(v.voiceURI)}">${esc(v.name)}</option>`).join(''); s.value = set.tts; }
$('tts-voice').onchange = e => { set.tts = e.target.value; saveSet(); };
if ('speechSynthesis' in window) speechSynthesis.onvoiceschanged = () => { if ($('o-staff').classList.contains('on')) { fillVoices(); voiceNote(); } };
long($('btn-staff'), openStaff, () => toast('スタッフ用の設定です。長押しで開きます'));
$('btn-staff-close').onclick = () => { $('o-staff').classList.remove('on'); stopVoice(); if (st.screen !== 'title') home(); touch(); };
$('btn-test').onclick = () => { startBgm(); wait(SFX.ok()).then(() => speak([line('voice_test')])); };
$('btn-csv').onclick = () => { const l = store.get('log', []); const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob(['\ufeff日時,年齢,テーマ,正解数,問題数,受付番号,景品お渡し\r\n' + l.map(x => [x.t, x.age, x.cat, x.score, x.n, x.no, x.given ? '済' : ''].join(',')).join('\r\n')], { type: 'text/csv' })); a.download = `quiz_${set.unit}_${day().replace(/\//g, '')}.csv`; a.click(); };
let sure = 0; $('btn-clear').onclick = () => { if (Date.now() - sure > 4000) { sure = Date.now(); toast('もう一度おすと、記録と受付番号を消します'); return; } ['log', 'no', 'perQ', 'seen'].forEach(k => { try { localStorage.removeItem('dwaQuiz.' + k); } catch (e) {} }); sure = 0; stats(); toast('リセットしました。次の番号は001です'); };
$('in-audio').onchange = e => { let n = 0; for (const f of e.target.files) { const m = f.name.match(/^(.+)\.(mp3|wav|ogg|m4a)$/i); if (m) { extra[m[1]] = URL.createObjectURL(f); n++; } } voiceNote(); toast(n + '個の音声を読み込みました（この画面を閉じるまで有効）'); };
$('in-img').onchange = e => { const f = e.target.files[0]; if (!f) return; const r = new FileReader(); r.onload = () => { customImg = r.result; try { localStorage.setItem('dwaQuiz.img', customImg); } catch (x) {} buildMimi(); toast('画像を差し替えました'); }; r.readAsDataURL(f); e.target.value = ''; };
$('btn-img-reset').onclick = () => { customImg = null; try { localStorage.removeItem('dwaQuiz.img'); } catch (e) {} buildMimi(); };

/* オフライン */
const FILES = ['./', 'index.html', 'style.css', 'app.js', 'mimi.js', 'questions.js', 'voice/manifest.js', 'manifest.webmanifest', 'icons/icon-192.png', 'icons/icon-512.png', 'bgm/bgm1.mp3', 'bgm/bgm2.mp3', 'bgm/bgm3.mp3'].concat(Object.keys(VOICE).map(f => 'voice/' + f)), CACHE = 'dwa-quiz-v3';
const canCache = location.protocol.startsWith('http') && 'serviceWorker' in navigator && 'caches' in window;
async function offlineNote() { const n = $('offline-note'); if (!canCache) { n.textContent = location.protocol === 'file:' ? 'パソコンに保存したファイルで動いています。インターネットは不要です。' : 'この表示方法ではオフライン保存は使えません。'; $('btn-offline').hidden = true; return; } const c = await caches.open(CACHE), k = await c.keys(); n.textContent = k.length >= FILES.length ? 'オフライン保存ずみ。電波がなくても遊べます。' : '会場の電波が弱いときのために、前日までに保存しておくと安心です（約35MB）。'; }
$('btn-offline').onclick = async () => { const b = $('btn-offline'); b.disabled = true; try { const c = await caches.open(CACHE); for (let i = 0; i < FILES.length; i++) { const r = await fetch(FILES[i], { cache: 'reload' }); if (!r.ok) throw 0; await c.put(new URL(FILES[i], location.href).href, r); b.textContent = `保存中 ${i + 1}/${FILES.length}`; } toast('保存できました'); } catch (e) { toast('保存できませんでした。電波を確認してもう一度おしてください'); } b.disabled = false; b.textContent = 'オフライン用に全部保存'; offlineNote(); };
if (canCache) navigator.serviceWorker.register('sw.js').catch(() => {});

/* ===== ボタン ===== */
$('btn-start').onclick = () => { if (blocked()) return; guard(500); startBgm(); SFX.start(); wake(); setup(stepKeys()[0]); };
$('btn-back').onclick = () => { if (blocked()) return; SFX.tap(); const k = stepKeys(), i = k.indexOf(st.step); if (i > 0) setup(k[i - 1]); else home(); };
$('btn-home').onclick = () => { SFX.tap(); home(); }; $('btn-next').onclick = next; $('btn-again').onclick = () => speak(st.seq); $('btn-again2').onclick = () => speak(st.ansSeq);
$('btn-retry').onclick = () => { if (blocked()) return; SFX.tap(); setup('cat'); }; $('btn-finish').onclick = () => { if (blocked()) return; SFX.tap(); home(); };
function syncBtns() { $('btn-bgm').setAttribute('aria-pressed', bgmOn && set.bgm !== 'none'); $('btn-voice').setAttribute('aria-pressed', voiceOn); }
$('btn-bgm').onclick = () => { if (set.bgm === 'none') { set.bgm = 'random'; saveSet(); bgmOn = false; } bgmOn = !bgmOn; store.set('bgmOn', bgmOn); syncBtns(); if (bgmOn) { started = true; if (!bgm.src) loadBgm(); playBgm(); } else bgm.pause(); };
$('btn-voice').onclick = () => { voiceOn = !voiceOn; store.set('voiceOn', voiceOn); syncBtns(); if (!voiceOn) stopVoice(); toast(voiceOn ? 'ミミの声：オン' : 'ミミの声：オフ'); };
$('btn-full').onclick = () => { const d = document, e = d.documentElement; if (d.fullscreenElement || d.webkitFullscreenElement) (d.exitFullscreen || d.webkitExitFullscreen).call(d); else { const f = e.requestFullscreen || e.webkitRequestFullscreen; if (f) { const p = f.call(e); if (p && p.catch) p.catch(() => {}); } else toast('ホーム画面に追加すると全画面で使えます'); } };
addEventListener('keydown', e => { if (e.repeat && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); return; } if (st.screen !== 'quiz' || $('o-answer').classList.contains('on') || $('o-staff').classList.contains('on')) return; const i = 'abc'.indexOf(e.key.toLowerCase()), n = '123'.indexOf(e.key); const k = e.key.length === 1 ? Math.max(i, n) : -1; if (k >= 0) answer(k); });

/* 放置されたら最初の画面へ（しゃべっている間は数えない） */
let lastTouch = Date.now(), idleLeft = 0; const touch = () => { lastTouch = Date.now(); };
['pointerdown', 'keydown', 'wheel'].forEach(n => addEventListener(n, touch, { passive: true }));
setInterval(() => { const lim = +set.idle; if (st.screen === 'title' || !lim || $('o-staff').classList.contains('on')) return; if ($('o-idle').classList.contains('on')) { $('idle-count').textContent = --idleLeft; if (idleLeft <= 0) home(); return; } if (clip || tts) { touch(); return; } if (Date.now() - lastTouch > lim * (st.screen === 'result' ? 1.5 : 1) * 1000) { idleLeft = 15; $('idle-count').textContent = 15; $('o-idle').classList.add('on'); } }, 1000);
$('btn-stay').onclick = () => { $('o-idle').classList.remove('on'); guard(300); touch(); };
let wl = null; async function wake() { try { if ('wakeLock' in navigator) wl = await navigator.wakeLock.request('screen'); } catch (e) {} }
document.addEventListener('visibilitychange', () => { if (document.hidden) { stopVoice(); bgm.pause(); } else { if (wl) wake(); playBgm(); } });

/* ===== 花火と紙吹雪 ===== */
const cv = $('fx'), cx = cv.getContext('2d'); let W = 0, H = 0, P = [], fxLast = 0, fxNext = 0; const calm = matchMedia('(prefers-reduced-motion:reduce)').matches, COL = ['#ffd23f', '#ff6b7d', '#6fe0c0', '#7cc8ff', '#ffffff', '#ff9a3d'];
function size() { const r = Math.min(1.5, devicePixelRatio || 1); W = innerWidth; H = innerHeight; cv.width = W * r; cv.height = H * r; cx.setTransform(r, 0, 0, r, 0, 0); } addEventListener('resize', size); size();
function fire(x, y, big) { const c = COL[Math.random() * COL.length | 0], n = big ? 46 : 30, s = big ? 190 : 125; for (let i = 0; i < n; i++) { const a = TAU * i / n, k = i % 2 ? 1 : .58; P.push({ x, y, vx: Math.cos(a) * s * k, vy: Math.sin(a) * s * k, c: i % 2 ? c : '#fff', t: 0, l: 1.5, f: 1 }); } }
function burst(n) { if (calm) return; for (let i = 0; i < n; i++) setTimeout(() => fire(W * (.12 + Math.random() * .76), H * (.1 + Math.random() * .35), 1), i * 260); for (let i = 0; i < n * 14; i++) P.push({ x: Math.random() * W, y: -20 - Math.random() * H * .5, vx: (Math.random() - .5) * 40, vy: 110 + Math.random() * 90, c: COL[i % COL.length], t: 0, l: 7, f: 0, r: Math.random() * 6, s: 6 + Math.random() * 7 }); }
function fx(now) { requestAnimationFrame(fx); const dt = Math.min(.05, (now - fxLast) / 1000); fxLast = now; if (!calm && st.screen === 'title' && now > fxNext) { fxNext = now + 1300 + Math.random() * 1500; fire(W * (.08 + Math.random() * .84), H * (.1 + Math.random() * .3)); } if (!P.length) { if (fx.d) { cx.clearRect(0, 0, W, H); fx.d = 0; } return; } fx.d = 1; cx.clearRect(0, 0, W, H);
  P = P.filter(p => { p.t += dt; if (p.t > p.l || p.y > H + 20) return false; if (p.f) { p.vx *= 1 - 1.5 * dt; p.vy = p.vy * (1 - 1.5 * dt) + 42 * dt; } p.x += p.vx * dt; p.y += p.vy * dt; cx.globalAlpha = p.f ? Math.max(0, 1 - p.t / p.l) * .9 : .95; cx.fillStyle = p.c; if (p.f) { cx.beginPath(); cx.arc(p.x, p.y, 2.6, 0, TAU); cx.fill(); } else { p.r += dt * 3; cx.save(); cx.translate(p.x + Math.sin(p.r) * 12, p.y); cx.rotate(p.r); cx.fillRect(-p.s / 2, -p.s / 4, p.s, p.s * .5 * Math.abs(Math.cos(p.r * 1.4)) + 1); cx.restore(); } return true; }); cx.globalAlpha = 1; }
requestAnimationFrame(fx);
function lanterns() { const w = Math.max(120, innerWidth - 236), n = Math.max(2, Math.round(w / 130)), T = ['祭', '防', '災', '安', '全']; let s = `<path d="M0 0 Q${w / 2} ${innerWidth < 760 ? 20 : 58} ${w} 0" fill="none" stroke="#1a0f35" stroke-width="3"/>`; for (let i = 0; i < n; i++) { const k = (i + .5) / n, x = k * w, y = (innerWidth < 760 ? 40 : 116) * k * (1 - k), sc = innerWidth < 760 ? .6 : .9, r = i % 2; s += `<g transform="translate(${x} ${y}) scale(${sc})"><g class="lan" style="animation-delay:${-i * .7}s"><path d="M0 0v10" stroke="#1a0f35" stroke-width="3"/><ellipse cy="42" rx="42" ry="44" fill="${r ? '#ffd23f' : '#ff5a4e'}" opacity=".22"/><rect x="-13" y="8" width="26" height="8" rx="2" fill="#1a0f35"/><ellipse cy="42" rx="27" ry="29" fill="${r ? '#ffd23f' : '#ea2f3d'}"/><path d="M-25 32q25 8 50 0M-25 52q25 8 50 0" fill="none" stroke="#0002" stroke-width="2"/><rect x="-13" y="68" width="26" height="7" rx="2" fill="#1a0f35"/><text y="52" text-anchor="middle" font-size="27" font-weight="900" fill="${r ? '#1a0f35' : '#fff'}">${T[i % 5]}</text></g></g>`; } $('lanterns').innerHTML = `<svg>${s}</svg>`; } addEventListener('resize', lanterns); lanterns();

buildMimi(); syncBtns(); lead(); window.__quiz = { st, set, choose, QUIZ, AGES, CATS, speaking: () => !!(clip || tts) };
})();
