// Emberfin Cove — One Golden Day of Fishing.
// A complete original fishing game in one canvas: aim and charge a cast, watch real fish
// shadows cruise the cove and home in on the bobber, strike on the plunge, then fight the
// fish on a tension line — reel to gain, ease off through its surges or the line snaps.
// Every catch is weighed, priced and written into the day's catch log; coins buy rod, lure
// and line upgrades at the dockside shop (keys 1/2/3 or click). Dawn runs to dusk in one
// sitting, the light, the species and the legendary Emberfin all change with the hour.
// Controls: hold/release mouse or Space to cast, press to hook, hold to reel.
//           1/2/3 shop · P pause · M mute · R new day.  ?shot=cover|bite|catch|dusk stages screenshots.
const W = 1280, H = 720, WATER_Y = 408, DOCK_X = 238;
const canvas = document.getElementById('game');
const statusEl = document.getElementById('status');
const ctx = canvas.getContext('2d');
const params = new URLSearchParams(location.search);
const shot = params.get('shot');
let seed = (parseInt(params.get('seed') ?? '7', 10) || 7) >>> 0;
const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
const rr = (a, b) => a + rnd() * (b - a);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;
const TAU = Math.PI * 2;

// ---------- species: the cove's twelve, common to legendary ----------
const SPECIES = [
  { name: 'Pebble Minnow',  rarity: 0, w: [0.1, 0.5],  base: 4,   body: '#9db8c4', fin: '#5f7f8f', belly: '#e8f2f4', str: 0.35, depth: [470, 560] },
  { name: 'Sunny Perch',    rarity: 0, w: [0.3, 1.1],  base: 9,   body: '#e8b64c', fin: '#c47b2a', belly: '#fdf0c8', str: 0.5,  depth: [455, 545], stripes: 4 },
  { name: 'Moss Carp',      rarity: 0, w: [0.8, 2.6],  base: 14,  body: '#7d9b5a', fin: '#4c6b34', belly: '#e3ecc9', str: 0.75, depth: [540, 650], scales: 1 },
  { name: 'Silver Dace',    rarity: 1, w: [0.4, 1.4],  base: 22,  body: '#c9d6e2', fin: '#7e97ad', belly: '#ffffff', str: 0.65, depth: [450, 530] },
  { name: 'Coral Trout',    rarity: 1, w: [0.7, 2.2],  base: 34,  body: '#e07856', fin: '#a8482e', belly: '#ffe3d3', str: 0.9,  depth: [480, 580], spots: 9 },
  { name: 'Lantern Eel',    rarity: 1, w: [0.5, 1.8],  base: 41,  body: '#3d5a80', fin: '#22364f', belly: '#bcd6f2', str: 1.0,  depth: [560, 665], eel: 1, glow: '#ffd97a' },
  { name: 'Violet Bream',   rarity: 2, w: [1.0, 3.2],  base: 58,  body: '#8a6fc9', fin: '#5b4396', belly: '#e6dcff', str: 1.15, depth: [500, 610], stripes: 3 },
  { name: 'Ember Koi',      rarity: 2, w: [1.2, 3.8],  base: 84,  body: '#f2ede4', fin: '#e4572e', belly: '#ffffff', str: 1.25, depth: [470, 570], patches: 1 },
  { name: 'Storm Pike',     rarity: 2, w: [1.8, 5.5],  base: 96,  body: '#4a6b6b', fin: '#2c4444', belly: '#d7e8e2', str: 1.5,  depth: [520, 640], spots: 12 },
  { name: 'Gilded Sturgeon',rarity: 3, w: [3.0, 8.0],  base: 170, body: '#c9a227', fin: '#8a6d14', belly: '#f7ead0', str: 1.9,  depth: [580, 675], scales: 1 },
  { name: 'Moonfin Ray',    rarity: 3, w: [2.5, 7.0],  base: 210, body: '#5a6fa8', fin: '#39497a', belly: '#dbe4ff', str: 2.1,  depth: [590, 680], ray: 1, glow: '#cfe0ff' },
  { name: 'The Emberfin',   rarity: 4, w: [6.0, 12.0], base: 500, body: '#ff7a2f', fin: '#c63d12', belly: '#ffe9c9', str: 2.8,  depth: [540, 660], glow: '#ffb347', patches: 1 },
];
const RARITY = ['Common', 'Uncommon', 'Rare', 'Epic', 'LEGENDARY'];
const RARITY_C = ['#b8c7ce', '#7fd08a', '#6fc3ff', '#c792ff', '#ffb347'];

// ---------- state ----------
const S = {
  mode: 'title', t: 0, dayT: 0.06, dayLen: 360, paused: false, muted: false,
  coins: 0, earned: 0, catches: 0, best: 0, log: [], journal: new Set(),
  rod: 1, lure: 1, line: 1, aimX: 720, charge: 0, charging: false,
  bob: null, lureFly: null, biteT: 0, nibbles: 0, target: null,
  fight: null, caught: null, toast: '', toastT: 0, questsDone: new Set(),
  ripples: [], splashes: [], sparks: [], birds: [], clouds: [], fish: [],
  shopRects: [], message: 'Hold to charge your cast — release to throw!',
};
function pickSpecies() {
  const duskBoost = S.dayT > 0.78 ? 2.2 : 1;
  const weights = SPECIES.map((s, i) => {
    let w = [26, 22, 18, 11, 9, 7, 5, 4, 3.4, 1.6, 1.2, 0.35][i];
    w *= 1 + (S.lure - 1) * 0.35 * s.rarity;
    if (s.rarity >= 3) w *= duskBoost;
    if (i === 11 && S.dayT < 0.7) w *= 0.15;
    return w;
  });
  let sum = weights.reduce((a, b) => a + b, 0), x = rnd() * sum;
  for (let i = 0; i < weights.length; i++) { x -= weights[i]; if (x <= 0) return i; }
  return 0;
}
function makeFish(x) {
  const si = pickSpecies(), sp = SPECIES[si];
  return { si, x: x ?? rr(330, 950), y: rr(sp.depth[0], sp.depth[1]),
    dir: rnd() < 0.5 ? -1 : 1, sp: rr(14, 34) * (1.25 - sp.str * 0.12),
    size: rr(0.75, 1.3), phase: rr(0, TAU), curious: 0 };
}
for (let i = 0; i < 15; i++) S.fish.push(makeFish());
for (let i = 0; i < 7; i++) S.clouds.push({ x: rr(0, W), y: rr(36, 170), s: rr(0.6, 1.5), v: rr(3, 9) });
for (let i = 0; i < 6; i++) S.birds.push({ x: rr(0, W), y: rr(70, 200), v: rr(22, 40), ph: rr(0, TAU) });

function announce(m) { statusEl.textContent = m; }
function toast(m, sec = 2.6) { S.toast = m; S.toastT = sec; announce(m); }
function splash(x, y, n = 16, col = '#dff4ff') {
  for (let i = 0; i < n; i++) S.splashes.push({ x, y, vx: rr(-70, 70), vy: rr(-190, -40), life: rr(0.35, 0.8), col });
  S.ripples.push({ x, y: WATER_Y + 4, r: 6, a: 0.75 });
}
function sparks(x, y, n = 22, col = '#ffd97a') {
  for (let i = 0; i < n; i++) { const a = rr(0, TAU), v = rr(30, 170);
    S.sparks.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 50, life: rr(0.4, 1), col }); }
}

// ---------- sound: tiny synth, no assets ----------
let AC = null;
function beep(f, d = 0.12, type = 'sine', g = 0.08, slide = 0) {
  if (S.muted) return;
  try {
    AC = AC || new (window.AudioContext || window.webkitAudioContext)();
    const o = AC.createOscillator(), gn = AC.createGain(), t = AC.currentTime;
    o.type = type; o.frequency.setValueAtTime(f, t);
    if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, f + slide), t + d);
    gn.gain.setValueAtTime(g, t); gn.gain.exponentialRampToValueAtTime(0.0001, t + d);
    o.connect(gn).connect(AC.destination); o.start(t); o.stop(t + d);
  } catch { /* audio is a garnish */ }
}
const sfx = {
  cast: () => beep(520, 0.22, 'sine', 0.05, 420),
  plop: () => { beep(240, 0.14, 'sine', 0.1, -140); },
  nibble: () => beep(880, 0.07, 'triangle', 0.06),
  bite: () => { beep(1240, 0.1, 'square', 0.05); setTimeout(() => beep(1560, 0.14, 'square', 0.05), 90); },
  reel: () => beep(190, 0.05, 'triangle', 0.025, 60),
  snap: () => beep(1500, 0.25, 'sawtooth', 0.07, -1300),
  catch: () => [523, 659, 784, 1046].forEach((f, i) => setTimeout(() => beep(f, 0.18, 'triangle', 0.09), i * 95)),
  coin: () => { beep(1568, 0.09, 'square', 0.045); setTimeout(() => beep(2093, 0.16, 'square', 0.045), 70); },
  buy: () => [784, 1046].forEach((f, i) => setTimeout(() => beep(f, 0.14, 'triangle', 0.08), i * 80)),
};

// ---------- flow ----------
function startDay() {
  Object.assign(S, { mode: 'aim', dayT: 0.06, coins: 0, earned: 0, catches: 0, best: 0,
    log: [], journal: new Set(), rod: 1, lure: 1, line: 1, bob: null, fight: null,
    caught: null, questsDone: new Set(), message: 'Hold to charge your cast — release to throw!' });
  S.fish = []; for (let i = 0; i < 15; i++) S.fish.push(makeFish());
  announce('A new day at Emberfin Cove. Hold to cast.');
}
function cast() {
  const power = 0.25 + S.charge * 0.75;
  const tx = clamp(360 + power * (S.aimX - 360) * (0.82 + S.rod * 0.09), 380, 945);
  S.lureFly = { x: DOCK_X + 92, y: 268, tx, t: 0, dur: 0.55 + power * 0.45 };
  S.mode = 'flying'; S.charge = 0; S.charging = false; sfx.cast();
  S.message = 'Away it goes…';
}
function landBobber(x) {
  S.bob = { x, y: WATER_Y + 3, dip: 0 };
  S.mode = 'waiting'; splash(x, WATER_Y, 18); sfx.plop();
  S.biteT = rr(2.2, 5.2) / (0.75 + S.lure * 0.3); S.nibbles = 0;
  // the nearest shadow turns curious — deeper casts meet bigger fish
  let bestF = null, bd = 1e9;
  for (const f of S.fish) { const d = Math.abs(f.x - x) + (x > 760 ? (640 - f.y) * 0.4 : 0);
    if (d < bd) { bd = d; bestF = f; } }
  S.target = bestF; if (bestF) bestF.curious = 1;
  S.message = 'Watch the shadows… a fish is circling your lure.';
}
function hook() {
  const f = S.target || makeFish(S.bob.x);
  const sp = SPECIES[f.si];
  const weight = +(rr(sp.w[0], sp.w[1]) * f.size).toFixed(2);
  S.fight = { fish: f, sp, weight, dist: Math.max(120, S.bob.x - DOCK_X - 60),
    tension: 34, stamina: 0.55 + sp.str * 0.5, surgeT: rr(1.6, 2.8), surging: 0,
    jumpT: rr(1.2, 2.4), jump: 0, reeling: false, perfect: S.biteWindow > 0.45 };
  S.mode = 'fight'; splash(S.bob.x, WATER_Y, 26); sfx.bite();
  S.message = `HOOKED! Hold to reel — ease off when the ${sp.name} surges!`;
  announce(S.message);
}
function endFight(kind) {
  const F = S.fight; S.fight = null; S.bob = null; S.target = null;
  if (kind === 'snap') { sfx.snap(); toast('💥 The line snapped! Ease off during surges.'); }
  if (kind === 'escape') toast('It shook the hook and slipped away…');
  if (kind !== 'caught') { S.mode = 'aim'; S.message = 'Hold to charge your cast — release to throw!'; return; }
  const sp = F.sp;
  const value = Math.round(sp.base * (0.55 + F.weight / sp.w[1]) * (F.perfect ? 1.25 : 1));
  const isNew = !S.journal.has(sp.name);
  S.journal.add(sp.name); S.catches++; S.coins += value; S.earned += value;
  S.best = Math.max(S.best, value);
  const entry = { name: sp.name, weight: F.weight, value, rarity: sp.rarity, si: F.fish.si,
    clock: clockText(), perfect: F.perfect, isNew };
  S.log.unshift(entry);
  S.caught = { ...entry, t: 0 };
  S.mode = 'caught'; sfx.catch(); setTimeout(() => sfx.coin(), 420);
  sparks(DOCK_X + 120, 300, sp.rarity >= 3 ? 46 : 24, RARITY_C[sp.rarity]);
  splash(DOCK_X + 130, WATER_Y, 22);
  S.message = `${sp.name} landed! +${value} coins${F.perfect ? ' (perfect hook ×1.25)' : ''}`;
  announce(S.message);
  checkQuests();
  const idx = S.fish.indexOf(F.fish); if (idx >= 0) S.fish[idx] = makeFish(rr(820, 950));
}
function checkQuests() {
  const qs = [
    ['five', S.catches >= 5, 60, 'Quest: 5 catches — +60 coins!'],
    ['rich', S.earned >= 350, 90, 'Quest: earn 350 — +90 coins!'],
    ['rare', [...S.journal].some(n => SPECIES.find(s => s.name === n).rarity >= 2), 80, 'Quest: a Rare fish — +80 coins!'],
    ['six', S.journal.size >= 6, 120, 'Quest: 6 species in the journal — +120 coins!'],
  ];
  for (const [id, done, bonus, msg] of qs)
    if (done && !S.questsDone.has(id)) { S.questsDone.add(id); S.coins += bonus; S.earned += bonus; toast('★ ' + msg, 3.4); }
}
const SHOP = [
  { key: 'rod',  icon: '🎣', name: 'Rod',  desc: 'farther casts, faster reel', base: 70 },
  { key: 'lure', icon: '✨', name: 'Lure', desc: 'quicker bites, rarer fish',  base: 60 },
  { key: 'line', icon: '🧵', name: 'Line', desc: 'tougher line, calmer tension', base: 55 },
];
const shopCost = it => Math.round(it.base * Math.pow(1.85, S[it.key] - 1));
function buy(i) {
  const it = SHOP[i]; if (!it || S[it.key] >= 5) return;
  const c = shopCost(it);
  if (S.coins < c) { toast(`Need ${c} coins for ${it.name} Lv${S[it.key] + 1}.`); return; }
  S.coins -= c; S[it.key]++; sfx.buy();
  toast(`${it.icon} ${it.name} upgraded to Lv${S[it.key]}!`);
}
function clockText() {
  const mins = 360 + S.dayT * 780; // 06:00 → 19:00
  return `${String(Math.floor(mins / 60)).padStart(2, '0')}:${String(Math.floor(mins % 60)).padStart(2, '0')}`;
}

// ---------- update ----------
let held = false, reelTick = 0;
function press() {
  if (S.mode === 'title') { startDay(); return; }
  if (S.mode === 'dayend') { startDay(); return; }
  if (S.mode === 'caught') { S.caught = null; S.mode = 'aim'; S.message = 'Hold to charge your cast — release to throw!'; return; }
  if (S.mode === 'aim') { S.charging = true; S.charge = 0; }
  else if (S.mode === 'bite') hook();
  else if (S.mode === 'waiting') { S.bob = null; S.target = null; S.mode = 'aim'; S.message = 'Reeled in empty. Cast again!'; }
  else if (S.mode === 'fight') S.fight.reeling = true;
}
function release() {
  if (S.mode === 'aim' && S.charging) cast();
  if (S.mode === 'fight' && S.fight) S.fight.reeling = false;
  S.charging = false;
}
function update(dt) {
  S.t += dt;
  if (S.toastT > 0) S.toastT -= dt;
  for (const c of S.clouds) { c.x += c.v * dt; if (c.x > W + 160) c.x = -160; }
  for (const b of S.birds) { b.x += b.v * dt; b.ph += dt * 7; if (b.x > W + 40) { b.x = -40; b.y = rr(70, 200); } }
  for (const r of S.ripples) { r.r += 46 * dt; r.a -= dt * 0.55; }
  S.ripples = S.ripples.filter(r => r.a > 0);
  for (const p of S.splashes) { p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 620 * dt; p.life -= dt; }
  S.splashes = S.splashes.filter(p => p.life > 0);
  for (const p of S.sparks) { p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 190 * dt; p.life -= dt; }
  S.sparks = S.sparks.filter(p => p.life > 0);
  if (rnd() < dt * 1.6) S.ripples.push({ x: rr(320, 950), y: WATER_Y + rr(6, 60), r: 4, a: 0.4 });

  const inDay = !['title', 'dayend'].includes(S.mode);
  if (inDay && !shot) {
    S.dayT += dt / S.dayLen;
    if (S.dayT >= 1) { S.dayT = 1; S.mode = 'dayend'; S.fight = null; S.bob = null;
      announce(`Day over. ${S.catches} catches, ${S.earned} coins earned.`); }
  }
  // ambient fish cruise; the curious one homes in on the bobber
  for (const f of S.fish) {
    if (S.fight && S.fight.fish === f) continue;
    if (f.curious && S.bob && (S.mode === 'waiting' || S.mode === 'bite')) {
      const tx = S.bob.x + Math.sin(S.t * 1.7) * 34, ty = WATER_Y + 46 + Math.sin(S.t * 2.3) * 9;
      f.x += clamp(tx - f.x, -1, 1) * 62 * dt; f.y += clamp(ty - f.y, -1, 1) * 40 * dt;
      f.dir = tx >= f.x ? 1 : -1;
    } else {
      f.x += f.dir * f.sp * dt; f.y += Math.sin(S.t * 0.9 + f.phase) * 7 * dt;
      if (f.x > 960) f.dir = -1; if (f.x < 320) f.dir = 1;
      const sp = SPECIES[f.si]; f.y = clamp(f.y, sp.depth[0], sp.depth[1]);
    }
    f.phase += dt * 6;
  }
  if (S.mode === 'aim' && S.charging) S.charge = clamp(S.charge + dt * 0.85, 0, 1);
  if (S.mode === 'flying' && S.lureFly) {
    const L = S.lureFly; L.t += dt / L.dur;
    if (L.t >= 1) { landBobber(L.tx); S.lureFly = null; }
  }
  if (S.mode === 'waiting' && S.bob) {
    S.bob.dip = Math.sin(S.t * 3.1) * 2.2;
    S.biteT -= dt;
    if (S.biteT < 1.15 && S.nibbles === 0) { S.nibbles = 1; S.bob.dip = 7; sfx.nibble();
      S.ripples.push({ x: S.bob.x, y: WATER_Y + 4, r: 8, a: 0.8 }); S.message = 'A nibble… wait for the plunge!'; }
    if (S.biteT < 0.45 && S.nibbles === 1) { S.nibbles = 2; S.bob.dip = 9; sfx.nibble();
      S.ripples.push({ x: S.bob.x, y: WATER_Y + 4, r: 10, a: 0.9 }); }
    if (S.biteT <= 0) { S.mode = 'bite'; S.biteWindow = 0.95; S.bob.dip = 17; sfx.bite();
      splash(S.bob.x, WATER_Y, 14); S.message = '❗ IT PLUNGES — PRESS NOW TO HOOK!'; announce(S.message); }
  }
  if (S.mode === 'bite') {
    S.biteWindow -= dt; if (S.bob) S.bob.dip = 15 + Math.sin(S.t * 22) * 3;
    if (S.biteWindow <= 0) { toast('Too slow — it stole the bait!'); S.bob = null; S.target = null;
      S.mode = 'aim'; S.message = 'Hold to charge your cast — release to throw!'; }
  }
  if (S.mode === 'fight' && S.fight) {
    const F = S.fight, sp = F.sp;
    F.surgeT -= dt; F.jumpT -= dt;
    if (F.surgeT <= 0 && F.surging <= 0) { F.surging = rr(0.75, 1.25); F.surgeT = rr(1.7, 3.1) / (0.6 + sp.str * 0.35);
      S.message = `⚠ ${sp.name} SURGES — ease off the reel!`; }
    if (F.surging > 0) F.surging -= dt;
    if (F.jumpT <= 0 && F.jump <= 0) { F.jump = 0.85; F.jumpT = rr(2.2, 4.2);
      splash(DOCK_X + 60 + F.dist, WATER_Y, 20); }
    if (F.jump > 0) F.jump -= dt;
    const tough = 1 + (S.line - 1) * 0.22;
    if (F.reeling) {
      const gain = (46 + S.rod * 13) * (F.surging > 0 ? 0.32 : 1) / (0.7 + sp.str * 0.45);
      F.dist -= gain * dt; F.stamina -= dt * 0.055 * (1 + S.rod * 0.12);
      F.tension += (F.surging > 0 ? 46 * sp.str : 13 * sp.str) * dt / tough;
      reelTick -= dt; if (reelTick <= 0) { reelTick = 0.11; sfx.reel(); }
      if (rnd() < dt * 9) S.ripples.push({ x: DOCK_X + 60 + F.dist, y: WATER_Y + 4, r: 7, a: 0.7 });
    } else {
      F.tension -= 34 * dt;
      F.dist += (F.surging > 0 ? 30 * sp.str : 7 * sp.str) * (0.45 + F.stamina) * dt;
      F.stamina = Math.min(1.6, F.stamina + dt * 0.02);
    }
    F.tension = clamp(F.tension, 4, 112);
    F.fish.x = DOCK_X + 60 + F.dist;
    F.fish.y = WATER_Y + 58 + Math.sin(S.t * 5.2) * 16 + (F.surging > 0 ? Math.sin(S.t * 17) * 8 : 0);
    F.fish.dir = -1; F.fish.phase += dt * (F.surging > 0 ? 17 : 10);
    if (F.tension >= 100) endFight('snap');
    else if (F.dist > 720) endFight('escape');
    else if (F.dist <= 26) endFight('caught');
  }
  if (S.mode === 'caught' && S.caught) S.caught.t += dt;
}

// ---------- palette by hour: dawn → noon → golden → dusk ----------
const SKY_KEYS = [
  { t: 0.0, top: '#2e4a7a', mid: '#e88ca0', low: '#ffd9a0', sun: '#fff3c4', water: '#2a5a7c', deep: '#12283f', hill: '#3a5a6e', hill2: '#27455a' },
  { t: 0.3, top: '#3d8fd1', mid: '#8fd0f2', low: '#e8f7ff', sun: '#fffbe8', water: '#2e86ab', deep: '#14425e', hill: '#4a7d8c', hill2: '#33606f' },
  { t: 0.62, top: '#4a7fc9', mid: '#a8c8e8', low: '#ffe8bd', sun: '#fff6d8', water: '#2a7296', deep: '#123a52', hill: '#466b7d', hill2: '#2f5063' },
  { t: 0.85, top: '#4a3a7a', mid: '#e87a5a', low: '#ffb347', sun: '#ffd97a', water: '#3a5a8c', deep: '#16263f', hill: '#3d4666', hill2: '#29324d' },
  { t: 1.0, top: '#1c2447', mid: '#7a4a7d', low: '#e88a5a', sun: '#ffb37a', water: '#243a63', deep: '#0d1830', hill: '#2a3352', hill2: '#1d243d' },
];
function hexRgb(h) { return [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)]; }
function mix(a, b, t) { const A = hexRgb(a), B = hexRgb(b);
  return `rgb(${A.map((v, i) => Math.round(lerp(v, B[i], t))).join(',')})`; }
function palette() {
  let i = 0; while (i < SKY_KEYS.length - 2 && S.dayT > SKY_KEYS[i + 1].t) i++;
  const a = SKY_KEYS[i], b = SKY_KEYS[i + 1], t = clamp((S.dayT - a.t) / (b.t - a.t), 0, 1), o = {};
  for (const k of Object.keys(a)) if (k !== 't') o[k] = mix(a[k], b[k], t);
  return o;
}
function rr2(x, y, w, h, r) { ctx.beginPath(); ctx.roundRect(x, y, w, h, r); }
function panel(x, y, w, h, fill = 'rgba(10,24,40,0.78)') {
  ctx.fillStyle = fill; rr2(x, y, w, h, 14); ctx.fill();
  ctx.strokeStyle = 'rgba(255,217,122,0.35)'; ctx.lineWidth = 1.5; ctx.stroke();
}
function text(str, x, y, size = 16, col = '#f4f8ff', bold = false, align = 'left') {
  ctx.fillStyle = col; ctx.font = `${bold ? '700 ' : ''}${size}px system-ui, "Segoe UI", sans-serif`;
  ctx.textAlign = align; ctx.textBaseline = 'middle'; ctx.fillText(str, x, y);
}

// ---------- drawing a fish (species colours, stripes, spots, eel, ray…) ----------
function drawFish(x, y, size, dir, sp, phase, alpha = 1, shadow = false) {
  ctx.save(); ctx.translate(x, y); ctx.scale(dir * size, size); ctx.globalAlpha = alpha;
  const wag = Math.sin(phase) * 0.16;
  const body = shadow ? 'rgba(8,30,48,0.55)' : sp.body;
  const fin = shadow ? 'rgba(8,30,48,0.5)' : sp.fin;
  if (sp.glow && !shadow) { ctx.shadowColor = sp.glow; ctx.shadowBlur = 26; }
  if (sp.ray) {
    ctx.fillStyle = body; ctx.beginPath();
    ctx.moveTo(46, 0); ctx.quadraticCurveTo(6, -34 - wag * 40, -38, -8);
    ctx.quadraticCurveTo(-16, 4, -38, 12); ctx.quadraticCurveTo(4, 30 + wag * 40, 46, 0); ctx.fill();
    ctx.strokeStyle = fin; ctx.lineWidth = 4; ctx.beginPath();
    ctx.moveTo(-36, 4); ctx.quadraticCurveTo(-70, 12 + wag * 60, -96, 26 + wag * 70); ctx.stroke();
  } else if (sp.eel) {
    ctx.strokeStyle = body; ctx.lineCap = 'round';
    for (let i = 0; i < 7; i++) {
      ctx.lineWidth = 17 - i * 1.9; ctx.beginPath();
      const x1 = 34 - i * 15, y1 = Math.sin(phase - i * 0.75) * 9;
      ctx.moveTo(x1, y1); ctx.lineTo(x1 - 16, Math.sin(phase - (i + 1) * 0.75) * 9); ctx.stroke();
    }
    ctx.fillStyle = sp.glow || '#ffd97a'; ctx.beginPath(); ctx.arc(30, -3, 4.5, 0, TAU); ctx.fill();
  } else {
    // tail
    ctx.fillStyle = fin; ctx.beginPath();
    ctx.moveTo(-34, 0); ctx.lineTo(-58, -19 + wag * 46); ctx.lineTo(-52, 0); ctx.lineTo(-58, 19 + wag * 46);
    ctx.closePath(); ctx.fill();
    // body
    const g = ctx.createLinearGradient(0, -22, 0, 22);
    g.addColorStop(0, body); g.addColorStop(0.62, body); g.addColorStop(1, shadow ? body : sp.belly);
    ctx.fillStyle = g; ctx.beginPath();
    ctx.moveTo(48, 0); ctx.quadraticCurveTo(22, -23, -14, -17);
    ctx.quadraticCurveTo(-38, -8, -38, 0); ctx.quadraticCurveTo(-38, 10, -12, 17);
    ctx.quadraticCurveTo(24, 22, 48, 0); ctx.fill();
    ctx.shadowBlur = 0;
    if (!shadow && sp.stripes) { ctx.fillStyle = fin; ctx.globalAlpha = alpha * 0.55;
      for (let i = 0; i < sp.stripes; i++) { const sx = 22 - i * 15;
        ctx.beginPath(); ctx.ellipse(sx, 0, 4.6, 16 - Math.abs(i - 1) * 2, 0.25, 0, TAU); ctx.fill(); }
      ctx.globalAlpha = alpha; }
    if (!shadow && sp.spots) { ctx.fillStyle = fin; ctx.globalAlpha = alpha * 0.6;
      for (let i = 0; i < sp.spots; i++) { const sx = 30 - (i * 67 % 62), sy = ((i * 37) % 22) - 11;
        ctx.beginPath(); ctx.arc(sx, sy, 3, 0, TAU); ctx.fill(); }
      ctx.globalAlpha = alpha; }
    if (!shadow && sp.patches) { ctx.fillStyle = sp.fin; ctx.globalAlpha = alpha * 0.85;
      ctx.beginPath(); ctx.ellipse(16, -8, 15, 8, -0.4, 0, TAU); ctx.fill();
      ctx.beginPath(); ctx.ellipse(-18, 7, 12, 7, 0.3, 0, TAU); ctx.fill(); ctx.globalAlpha = alpha; }
    if (!shadow && sp.scales) { ctx.strokeStyle = fin; ctx.lineWidth = 1.4; ctx.globalAlpha = alpha * 0.5;
      for (let r2 = 0; r2 < 3; r2++) for (let i = 0; i < 5; i++) {
        ctx.beginPath(); ctx.arc(26 - i * 13, -8 + r2 * 8, 7, 0.3, 2.6); ctx.stroke(); }
      ctx.globalAlpha = alpha; }
    // dorsal + pectoral fins, gill, eye
    ctx.fillStyle = fin; ctx.beginPath();
    ctx.moveTo(8, -17); ctx.quadraticCurveTo(-6, -30, -22, -15); ctx.quadraticCurveTo(-6, -12, 8, -17); ctx.fill();
    ctx.beginPath(); ctx.ellipse(16, 9, 12, 5.5, 0.7 + wag, 0, TAU); ctx.fill();
    if (!shadow) {
      ctx.strokeStyle = 'rgba(0,0,0,0.28)'; ctx.lineWidth = 2.4; ctx.beginPath();
      ctx.arc(28, 0, 13, -1.15, 1.15); ctx.stroke();
      ctx.fillStyle = '#10202e'; ctx.beginPath(); ctx.arc(37, -5, 3.6, 0, TAU); ctx.fill();
      ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(38.2, -6.2, 1.3, 0, TAU); ctx.fill();
    }
  }
  ctx.restore();
}

// ---------- scene ----------
function drawScene(P) {
  const sky = ctx.createLinearGradient(0, 0, 0, WATER_Y);
  sky.addColorStop(0, P.top); sky.addColorStop(0.62, P.mid); sky.addColorStop(1, P.low);
  ctx.fillStyle = sky; ctx.fillRect(0, 0, W, WATER_Y + 2);
  // sun on its arc + halo
  const sunX = lerp(180, 900, S.dayT), sunY = 330 - Math.sin(S.dayT * Math.PI) * 235;
  const halo = ctx.createRadialGradient(sunX, sunY, 8, sunX, sunY, 150);
  halo.addColorStop(0, 'rgba(255,240,190,0.85)'); halo.addColorStop(1, 'rgba(255,240,190,0)');
  ctx.fillStyle = halo; ctx.fillRect(sunX - 160, sunY - 160, 320, 320);
  ctx.fillStyle = P.sun; ctx.beginPath(); ctx.arc(sunX, sunY, 34, 0, TAU); ctx.fill();
  // clouds
  ctx.fillStyle = 'rgba(255,255,255,0.82)';
  for (const c of S.clouds) { ctx.save(); ctx.translate(c.x, c.y); ctx.scale(c.s, c.s * 0.62);
    for (const [cx, cy, r] of [[0, 0, 34], [34, 6, 26], [-36, 8, 24], [8, -14, 26]]) {
      ctx.beginPath(); ctx.arc(cx, cy, r, 0, TAU); ctx.fill(); }
    ctx.restore(); }
  // birds
  ctx.strokeStyle = 'rgba(20,40,60,0.75)'; ctx.lineWidth = 2.4; ctx.lineCap = 'round';
  for (const b of S.birds) { const f = Math.sin(b.ph) * 6;
    ctx.beginPath(); ctx.moveTo(b.x - 11, b.y + f); ctx.quadraticCurveTo(b.x, b.y - 4, b.x + 2, b.y);
    ctx.quadraticCurveTo(b.x + 6, b.y - 4, b.x + 15, b.y + f); ctx.stroke(); }
  // mountain layers + pine ridge
  const ridge = (base, amp, col, off) => { ctx.fillStyle = col; ctx.beginPath(); ctx.moveTo(0, WATER_Y);
    for (let x = 0; x <= W; x += 40) ctx.lineTo(x, base - Math.abs(Math.sin(x * 0.004 + off)) * amp - Math.sin(x * 0.011 + off * 2) * amp * 0.32);
    ctx.lineTo(W, WATER_Y); ctx.closePath(); ctx.fill(); };
  ridge(392, 150, P.hill, 1.3); ridge(402, 92, P.hill2, 4.1);
  ctx.fillStyle = P.hill2;
  for (let i = 0; i < 46; i++) { const x = (i * 173) % 980 + 8, hgt = 26 + (i * 37) % 30, y = WATER_Y - 4 - (i * 53) % 26;
    ctx.beginPath(); ctx.moveTo(x, y - hgt); ctx.lineTo(x - 9, y); ctx.lineTo(x + 9, y); ctx.closePath(); ctx.fill(); }
  // lighthouse on the point
  ctx.save(); ctx.translate(928, WATER_Y);
  ctx.fillStyle = '#f4f1e8'; ctx.beginPath(); ctx.moveTo(-13, 0); ctx.lineTo(-9, -96); ctx.lineTo(9, -96); ctx.lineTo(13, 0); ctx.fill();
  ctx.fillStyle = '#d64541'; ctx.fillRect(-11, -72, 22, 16); ctx.fillRect(-12, -38, 24, 16);
  ctx.fillStyle = '#26324a'; ctx.fillRect(-11, -112, 22, 16);
  ctx.fillStyle = '#ffd97a'; ctx.beginPath(); ctx.arc(0, -104, 6, 0, TAU); ctx.fill();
  if (S.dayT > 0.72) { const lg = ctx.createRadialGradient(0, -104, 4, 0, -104, 130);
    lg.addColorStop(0, 'rgba(255,217,122,0.5)'); lg.addColorStop(1, 'rgba(255,217,122,0)');
    ctx.fillStyle = lg; ctx.fillRect(-140, -240, 280, 280); }
  ctx.restore();
  // water
  const wg = ctx.createLinearGradient(0, WATER_Y, 0, H);
  wg.addColorStop(0, P.water); wg.addColorStop(1, P.deep);
  ctx.fillStyle = wg; ctx.fillRect(0, WATER_Y, W, H - WATER_Y);
  // sun glitter path
  for (let i = 0; i < 90; i++) { const y = WATER_Y + 8 + (i * 47) % 290;
    const spread = 26 + (y - WATER_Y) * 0.55, x = sunX + Math.sin(i * 12.9898) * spread;
    ctx.fillStyle = `rgba(255,236,180,${0.10 + 0.16 * Math.abs(Math.sin(S.t * 1.8 + i))})`;
    ctx.fillRect(x - 9 - (i % 5) * 3, y, 18 + (i % 5) * 6, 2.6); }
  // god rays + seaweed + rocks
  ctx.fillStyle = 'rgba(190,230,255,0.055)';
  for (let i = 0; i < 5; i++) { const x = 380 + i * 135 + Math.sin(S.t * 0.4 + i) * 12;
    ctx.beginPath(); ctx.moveTo(x, WATER_Y); ctx.lineTo(x + 52, WATER_Y); ctx.lineTo(x + 118, H); ctx.lineTo(x + 30, H); ctx.fill(); }
  ctx.strokeStyle = 'rgba(46,120,84,0.8)'; ctx.lineWidth = 5; ctx.lineCap = 'round';
  for (let i = 0; i < 16; i++) { const x = 330 + (i * 61) % 620, hgt = 44 + (i * 29) % 62;
    ctx.beginPath(); ctx.moveTo(x, H);
    ctx.quadraticCurveTo(x + Math.sin(S.t * 1.3 + i) * 13, H - hgt * 0.6, x + Math.sin(S.t * 1.3 + i + 1) * 18, H - hgt); ctx.stroke(); }
  ctx.fillStyle = 'rgba(18,38,56,0.85)';
  for (const [x, w2, h2] of [[420, 130, 34], [660, 170, 42], [880, 120, 30]]) {
    ctx.beginPath(); ctx.ellipse(x, H + 6, w2 / 2, h2, 0, Math.PI, TAU); ctx.fill(); }
  // surface wave lines
  ctx.strokeStyle = 'rgba(255,255,255,0.35)'; ctx.lineWidth = 2;
  for (let i = 0; i < 26; i++) { const y = WATER_Y + 6 + (i * 31) % 120, x = ((i * 197 + S.t * 22) % 1010);
    ctx.beginPath(); ctx.moveTo(x, y); ctx.quadraticCurveTo(x + 16, y - 3.4, x + 34, y); ctx.stroke(); }
  // ripples
  for (const r of S.ripples) { ctx.strokeStyle = `rgba(230,248,255,${clamp(r.a, 0, 1)})`; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.ellipse(r.x, r.y, r.r, r.r * 0.26, 0, 0, TAU); ctx.stroke(); }
}
function drawDockAndAngler() {
  // dock
  ctx.fillStyle = '#6b4a2f';
  for (let i = 0; i < 7; i++) ctx.fillRect(28 + i * 42, 428, 38, 13);
  ctx.fillStyle = '#54381f'; ctx.fillRect(20, 441, 300, 9);
  for (const x of [52, 168, 292]) { ctx.fillStyle = '#4a3018'; ctx.fillRect(x, 441, 15, 118);
    ctx.fillStyle = 'rgba(255,255,255,0.25)'; ctx.fillRect(x - 7, 512, 29, 3); }
  // crate, bucket of the day's fish, lantern post
  ctx.fillStyle = '#8a613c'; ctx.fillRect(48, 386, 52, 42);
  ctx.strokeStyle = '#5f3f22'; ctx.lineWidth = 3; ctx.strokeRect(48, 386, 52, 42);
  ctx.beginPath(); ctx.moveTo(48, 386); ctx.lineTo(100, 428); ctx.moveTo(100, 386); ctx.lineTo(48, 428); ctx.stroke();
  ctx.fillStyle = '#3f6d8e'; ctx.beginPath(); ctx.moveTo(118, 396); ctx.lineTo(160, 396); ctx.lineTo(154, 430); ctx.lineTo(124, 430); ctx.fill();
  ctx.fillStyle = '#bfe3f5'; ctx.beginPath(); ctx.ellipse(139, 397, 21, 5, 0, 0, TAU); ctx.fill();
  if (S.catches > 0) drawFish(139, 390, 0.42, 1, SPECIES[S.log[0].si], S.t * 8);
  ctx.fillStyle = '#3a2c1c'; ctx.fillRect(306, 322, 7, 108);
  const lampGlow = S.dayT > 0.66 ? 0.85 : 0.25;
  const lg = ctx.createRadialGradient(310, 314, 3, 310, 314, 74);
  lg.addColorStop(0, `rgba(255,205,110,${lampGlow})`); lg.addColorStop(1, 'rgba(255,205,110,0)');
  ctx.fillStyle = lg; ctx.fillRect(232, 236, 156, 156);
  ctx.fillStyle = '#26324a'; rr2(298, 298, 24, 32, 5); ctx.fill();
  ctx.fillStyle = '#ffd97a'; rr2(303, 304, 14, 20, 3); ctx.fill();
  // angler
  const ax = 212, ay = 428, tension = S.fight ? S.fight.tension : 0;
  const lean = S.mode === 'fight' ? -0.06 - tension * 0.0009 : Math.sin(S.t * 1.4) * 0.015;
  ctx.save(); ctx.translate(ax, ay); ctx.rotate(lean);
  ctx.strokeStyle = '#2e3d55'; ctx.lineWidth = 13; ctx.lineCap = 'round'; // legs
  ctx.beginPath(); ctx.moveTo(0, -52); ctx.lineTo(-13, -4); ctx.moveTo(2, -52); ctx.lineTo(17, -4); ctx.stroke();
  ctx.fillStyle = '#1d2738'; ctx.fillRect(-24, -8, 22, 8); ctx.fillRect(8, -8, 24, 8); // boots
  ctx.fillStyle = '#d96f32'; rr2(-17, -108, 36, 60, 13); ctx.fill(); // coat
  ctx.fillStyle = '#b8551f'; rr2(-17, -66, 36, 10, 4); ctx.fill();
  ctx.fillStyle = '#f2c79b'; ctx.beginPath(); ctx.arc(3, -124, 15, 0, TAU); ctx.fill(); // head
  ctx.fillStyle = '#2e6f6a'; ctx.beginPath(); ctx.ellipse(3, -136, 25, 7, 0, 0, TAU); ctx.fill(); // hat
  ctx.beginPath(); ctx.arc(3, -138, 15, Math.PI, TAU); ctx.fill();
  ctx.fillStyle = '#c63d4e'; rr2(-12, -114, 30, 11, 5); ctx.fill(); // scarf
  ctx.strokeStyle = '#d96f32'; ctx.lineWidth = 11; // arms to the rod grip
  ctx.beginPath(); ctx.moveTo(10, -96); ctx.lineTo(38, -74); ctx.moveTo(6, -88); ctx.lineTo(30, -62); ctx.stroke();
  ctx.fillStyle = '#f2c79b'; ctx.beginPath(); ctx.arc(39, -73, 6.5, 0, TAU); ctx.arc(31, -61, 6, 0, TAU); ctx.fill();
  ctx.restore();
  // rod: bends with tension / charge
  const grip = { x: ax + 38, y: ay - 74 };
  const bend = S.mode === 'fight' ? tension * 0.55 : S.charging ? -S.charge * 46 : Math.sin(S.t * 1.4) * 3;
  const tip = { x: grip.x + 118 - bend * 0.35, y: grip.y - 104 + bend * 0.72 };
  ctx.strokeStyle = '#26324a'; ctx.lineWidth = 4.6; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(grip.x - 16, grip.y + 13);
  ctx.quadraticCurveTo(grip.x + 62, grip.y - 66 + bend * 0.3, tip.x, tip.y); ctx.stroke();
  ctx.strokeStyle = '#c9a227'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(grip.x - 16, grip.y + 13);
  ctx.quadraticCurveTo(grip.x + 62, grip.y - 68 + bend * 0.3, tip.x, tip.y); ctx.stroke();
  ctx.fillStyle = '#8a97a8'; ctx.beginPath(); ctx.arc(grip.x + 4, grip.y + 8, 8, 0, TAU); ctx.fill();
  ctx.fillStyle = '#26324a'; ctx.beginPath(); ctx.arc(grip.x + 4, grip.y + 8, 3.4, 0, TAU); ctx.fill();
  return tip;
}
function drawLineAndBobber(tip) {
  let end = null;
  if (S.mode === 'flying' && S.lureFly) { const L = S.lureFly, t = L.t;
    end = { x: lerp(tip.x, L.tx, t), y: lerp(tip.y, WATER_Y, t) - Math.sin(t * Math.PI) * 150 }; }
  else if (S.bob && ['waiting', 'bite'].includes(S.mode)) end = { x: S.bob.x, y: WATER_Y + S.bob.dip };
  else if (S.mode === 'fight' && S.fight) { const F = S.fight;
    const jy = F.jump > 0 ? Math.sin((0.85 - F.jump) / 0.85 * Math.PI) * 118 : 0;
    end = { x: F.fish.x - 44 * F.fish.size, y: (F.jump > 0 ? WATER_Y - jy : F.fish.y - 6) }; }
  else if (S.mode === 'caught') end = { x: DOCK_X + 96, y: 318 + Math.sin(S.t * 6) * 5 };
  if (!end) { // idle lure dangling
    end = { x: tip.x + 7, y: tip.y + 44 + Math.sin(S.t * 2.2) * 4 };
  }
  const taut = S.mode === 'fight';
  const sag = taut ? clamp(26 - S.fight.tension * 0.24, 2, 26) : 34;
  ctx.strokeStyle = taut && S.fight.tension > 74 ? 'rgba(255,120,90,0.95)' : 'rgba(245,250,255,0.88)';
  ctx.lineWidth = taut ? 2.2 : 1.6;
  ctx.beginPath(); ctx.moveTo(tip.x, tip.y);
  ctx.quadraticCurveTo((tip.x + end.x) / 2, Math.max(tip.y, end.y) + sag, end.x, end.y); ctx.stroke();
  if (S.bob && ['waiting', 'bite'].includes(S.mode)) {
    ctx.fillStyle = '#e64541'; ctx.beginPath(); ctx.arc(end.x, end.y, 8, Math.PI, TAU); ctx.fill();
    ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.arc(end.x, end.y, 8, 0, Math.PI); ctx.fill();
    ctx.strokeStyle = 'rgba(20,40,60,0.5)'; ctx.lineWidth = 1.4;
    ctx.beginPath(); ctx.arc(end.x, end.y, 8, 0, TAU); ctx.stroke();
    if (S.mode === 'bite') { text('❗', end.x, end.y - 44 + Math.sin(S.t * 14) * 5, 40, '#ffd97a', true, 'center'); }
    else if (S.nibbles > 0) text('…', end.x, end.y - 34, 30, '#ffffff', true, 'center');
  } else { // lure
    ctx.fillStyle = '#ffd97a'; ctx.beginPath(); ctx.ellipse(end.x, end.y, 7, 4, 0.6, 0, TAU); ctx.fill();
    ctx.strokeStyle = '#c9a227'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(end.x + 4, end.y + 6, 5, 0.4, 4.4); ctx.stroke();
  }
  return end;
}

// ---------- HUD, catch log, dockside shop ----------
function drawHUD() {
  panel(16, 14, 700, 58);
  text('🎣 EMBERFIN COVE', 34, 36, 21, '#ffd97a', true);
  text(`${clockText()}  ${S.dayT < 0.3 ? '🌅 morning' : S.dayT < 0.62 ? '☀ midday' : S.dayT < 0.85 ? '🌇 golden hour' : '🌙 dusk — legends stir'}`, 34, 60, 14.5, '#cfe4f5');
  // day progress
  ctx.fillStyle = 'rgba(255,255,255,0.18)'; rr2(268, 52, 190, 9, 5); ctx.fill();
  const dg = ctx.createLinearGradient(268, 0, 458, 0);
  dg.addColorStop(0, '#ffb37a'); dg.addColorStop(0.5, '#ffe89a'); dg.addColorStop(1, '#c792ff');
  ctx.fillStyle = dg; rr2(268, 52, 190 * clamp(S.dayT, 0, 1), 9, 5); ctx.fill();
  text(`🪙 ${S.coins}`, 492, 36, 21, '#ffd97a', true);
  text(`🐟 ${S.catches} caught · best ${S.best}`, 492, 60, 14.5, '#cfe4f5');
  text(`📖 ${S.journal.size}/12 species`, 636, 36, 16, '#a8e6b0', true);
  // message ribbon
  panel(16, 82, 700, 40, 'rgba(10,24,40,0.66)');
  text(S.message, 366, 102, 17.5, '#ffffff', true, 'center');
  if (S.toastT > 0) { panel(196, 132, 440, 42, 'rgba(90,52,10,0.88)');
    text(S.toast, 416, 153, 16.5, '#ffe9bd', true, 'center'); }
  // controls footer
  panel(16, 664, 700, 42, 'rgba(10,24,40,0.62)');
  text('HOLD: charge cast · release: throw · press on plunge: hook · HOLD: reel, ease off on surges · 1/2/3 shop',
    366, 685, 13.5, '#cfe4f5', false, 'center');
  // cast power / tension meters
  if (S.mode === 'aim' && S.charging) {
    panel(246, 596, 340, 46);
    text('CAST POWER', 262, 610, 13, '#cfe4f5', true);
    ctx.fillStyle = 'rgba(255,255,255,0.18)'; rr2(262, 622, 308, 13, 6); ctx.fill();
    const pg = ctx.createLinearGradient(262, 0, 570, 0);
    pg.addColorStop(0, '#7fd08a'); pg.addColorStop(0.7, '#ffd97a'); pg.addColorStop(1, '#ff7a5a');
    ctx.fillStyle = pg; rr2(262, 622, 308 * S.charge, 13, 6); ctx.fill();
    const tx = clamp(360 + (0.25 + S.charge * 0.75) * (S.aimX - 360) * (0.82 + S.rod * 0.09), 380, 945);
    ctx.strokeStyle = 'rgba(255,217,122,0.9)'; ctx.lineWidth = 2.4;
    ctx.beginPath(); ctx.ellipse(tx, WATER_Y + 8, 30 + Math.sin(S.t * 6) * 5, 8, 0, 0, TAU); ctx.stroke();
    text('🎯', tx, WATER_Y - 22, 22, '#ffd97a', true, 'center');
  }
  if (S.mode === 'fight' && S.fight) {
    const F = S.fight;
    panel(196, 560, 440, 88);
    text(`${F.sp.name} · ${F.weight.toFixed(2)} kg · ${Math.max(0, Math.round(F.dist / 9))} m out`,
      416, 578, 16.5, RARITY_C[F.sp.rarity], true, 'center');
    text('LINE TENSION', 216, 602, 12.5, '#cfe4f5', true);
    ctx.fillStyle = 'rgba(255,255,255,0.18)'; rr2(216, 614, 400, 15, 7); ctx.fill();
    const tg = ctx.createLinearGradient(216, 0, 616, 0);
    tg.addColorStop(0, '#7fd08a'); tg.addColorStop(0.62, '#ffd97a'); tg.addColorStop(0.85, '#ff7a5a'); tg.addColorStop(1, '#ff3b30');
    ctx.fillStyle = tg; rr2(216, 614, 400 * clamp(F.tension / 100, 0, 1), 15, 7); ctx.fill();
    ctx.fillStyle = '#ffffff'; ctx.fillRect(216 + 400 * 0.82, 612, 2.4, 19);
    text(F.surging > 0 ? '⚠ SURGE — LET GO!' : F.reeling ? 'Reeling… watch the needle' : 'Hold to reel',
      416, 640, 14.5, F.surging > 0 ? '#ff9a7a' : '#cfe4f5', true, 'center');
  }
}
function drawSidePanel() {
  const x = 972, w = 292;
  panel(x, 14, w, 692);
  text('🧺 CATCH LOG', x + 20, 42, 19, '#ffd97a', true);
  text(`${S.catches} fish · ${S.earned} coins earned`, x + 20, 66, 13.5, '#cfe4f5');
  if (!S.log.length) text('Nothing yet — the cove is waiting…', x + 20, 104, 14, '#9fb8cc');
  S.log.slice(0, 6).forEach((e, i) => {
    const y = 100 + i * 47;
    ctx.fillStyle = i % 2 ? 'rgba(255,255,255,0.05)' : 'rgba(255,255,255,0.10)';
    rr2(x + 12, y - 19, w - 24, 42, 9); ctx.fill();
    drawFish(x + 46, y + 2, 0.52, 1, SPECIES[e.si], S.t * 7 + i);
    text(e.name + (e.isNew ? ' ★' : ''), x + 88, y - 7, 14.5, RARITY_C[e.rarity], true);
    text(`${e.weight.toFixed(2)} kg · ${e.clock}${e.perfect ? ' · perfect' : ''}`, x + 88, y + 12, 12.5, '#cfe4f5');
    text(`+${e.value} 🪙`, x + w - 22, y + 2, 15, '#ffd97a', true, 'right');
  });
  const qy = 392;
  text('★ DAY QUESTS', x + 20, qy, 16, '#ffd97a', true);
  const quests = [
    ['five', `Catch 5 fish (${Math.min(S.catches, 5)}/5) +60`],
    ['rich', `Earn 350 coins (${Math.min(S.earned, 350)}/350) +90`],
    ['rare', 'Land a Rare-or-better fish +80'],
    ['six', `Journal 6 species (${Math.min(S.journal.size, 6)}/6) +120`],
  ];
  quests.forEach(([id, label], i) => {
    const done = S.questsDone.has(id);
    text(done ? '✅' : '⬜', x + 22, qy + 26 + i * 24, 14, '#fff');
    text(label, x + 48, qy + 26 + i * 24, 13.5, done ? '#7fd08a' : '#e6f0f8', done);
  });
  const sy = 528;
  text('🏪 DOCKSIDE SHOP', x + 20, sy, 17, '#ffd97a', true);
  text(`🪙 ${S.coins} coins — keys 1·2·3 or click`, x + 20, sy + 24, 13, '#cfe4f5');
  S.shopRects = [];
  SHOP.forEach((it, i) => {
    const y = sy + 40 + i * 40, lvl = S[it.key], maxed = lvl >= 5, cost = shopCost(it);
    const afford = S.coins >= cost;
    ctx.fillStyle = maxed ? 'rgba(127,208,138,0.16)' : afford ? 'rgba(255,217,122,0.16)' : 'rgba(255,255,255,0.06)';
    rr2(x + 12, y, w - 24, 34, 9); ctx.fill();
    ctx.strokeStyle = afford && !maxed ? 'rgba(255,217,122,0.65)' : 'rgba(255,255,255,0.14)';
    ctx.lineWidth = 1.4; ctx.stroke();
    text(`${i + 1} ${it.icon} ${it.name} Lv${lvl}`, x + 22, y + 11, 14.5, '#ffffff', true);
    text(it.desc, x + 22, y + 26, 11.5, '#9fb8cc');
    text('●'.repeat(lvl) + '○'.repeat(5 - lvl), x + 176, y + 11, 12, '#ffd97a');
    text(maxed ? 'MAX' : `${cost} 🪙`, x + w - 22, y + 17, 15, maxed ? '#7fd08a' : afford ? '#ffd97a' : '#8fa5b8', true, 'right');
    S.shopRects.push({ x: x + 12, y, w: w - 24, h: 34, i });
  });
}
function drawCaughtCard() {
  if (S.mode !== 'caught' || !S.caught) return;
  const c = S.caught, pop = clamp(c.t * 3.2, 0, 1), ease = 1 - Math.pow(1 - pop, 3);
  ctx.save(); ctx.translate(416, 330); ctx.scale(0.8 + ease * 0.2, 0.8 + ease * 0.2);
  panel(-252, -128, 504, 256, 'rgba(12,28,46,0.92)');
  ctx.strokeStyle = RARITY_C[c.rarity]; ctx.lineWidth = 3; rr2(-252, -128, 504, 256, 14); ctx.stroke();
  text(c.isNew ? '★ NEW SPECIES! ★' : 'CAUGHT!', 0, -102, 19, '#ffd97a', true, 'center');
  drawFish(0, -34, 1.85, 1, SPECIES[c.si], S.t * 9);
  text(c.name, 0, 34, 31, RARITY_C[c.rarity], true, 'center');
  text(`${'★'.repeat(c.rarity + 1)} ${RARITY[c.rarity]} · ${c.weight.toFixed(2)} kg · ${(c.weight * 23 + 18).toFixed(0)} cm`,
    0, 66, 16.5, '#e6f0f8', false, 'center');
  text(`+${c.value} coins${c.perfect ? '  ·  perfect hook ×1.25' : ''}`, 0, 94, 19, '#ffd97a', true, 'center');
  text('press any key / click to cast again', 0, 118, 13, '#9fb8cc', false, 'center');
  ctx.restore();
}
function drawTitle() {
  if (S.mode !== 'title') return;
  ctx.fillStyle = 'rgba(8,18,34,0.42)'; ctx.fillRect(0, 0, 972, H);
  panel(126, 128, 580, 392, 'rgba(10,26,44,0.9)');
  text('🎣', 416, 186, 52, '#ffd97a', true, 'center');
  text('EMBERFIN COVE', 416, 242, 52, '#ffd97a', true, 'center');
  text('One golden day of fishing', 416, 282, 21, '#cfe4f5', false, 'center');
  const lines = [
    'Cast into the shadows, strike when the bobber plunges,',
    'then fight the fish on a singing line — reel to gain,',
    'ease off through its surges, or the line will snap.',
    '',
    '12 species · a catch log · a dockside shop · day quests',
    'and, at dusk, something legendary with ember fins…',
  ];
  lines.forEach((l, i) => text(l, 416, 322 + i * 26, 16.5, '#e6f0f8', false, 'center'));
  const pulse = 1 + Math.sin(S.t * 4) * 0.035;
  ctx.save(); ctx.translate(416, 492); ctx.scale(pulse, pulse);
  ctx.fillStyle = '#e4572e'; rr2(-168, -25, 336, 50, 25); ctx.fill();
  text('▶  CLICK OR PRESS SPACE TO FISH', 0, 1, 17, '#ffffff', true, 'center');
  ctx.restore();
}
function drawDayEnd() {
  if (S.mode !== 'dayend') return;
  ctx.fillStyle = 'rgba(8,14,30,0.55)'; ctx.fillRect(0, 0, 972, H);
  panel(156, 118, 520, 430, 'rgba(10,26,44,0.93)');
  text('🌙 THE DAY IS DONE', 416, 168, 36, '#ffd97a', true, 'center');
  text(`You landed ${S.catches} fish worth ${S.earned} coins`, 416, 212, 19, '#ffffff', true, 'center');
  text(`Species in your journal: ${S.journal.size} / 12 · best fish ${S.best} coins`, 416, 244, 16, '#cfe4f5', false, 'center');
  const title = S.earned >= 1200 ? '🏆 Legend of Emberfin Cove!' : S.earned >= 700 ? '🎖 Master angler of the cove'
    : S.earned >= 350 ? '🐟 A fine day on the dock' : '🌅 The fish were crafty today';
  text(title, 416, 292, 23, '#a8e6b0', true, 'center');
  S.log.slice(0, 5).forEach((e, i) => {
    drawFish(268, 344 + i * 40, 0.55, 1, SPECIES[e.si], S.t * 7 + i);
    text(`${e.name} — ${e.weight.toFixed(2)} kg`, 312, 344 + i * 40, 15.5, RARITY_C[e.rarity], true);
    text(`+${e.value} 🪙`, 610, 344 + i * 40, 15.5, '#ffd97a', true, 'right');
  });
  text('Click or press Space for a new dawn', 416, 520, 16, '#9fb8cc', false, 'center');
}
function draw() {
  const P = palette();
  ctx.clearRect(0, 0, W, H);
  drawScene(P);
  // fish under the surface: coloured near the top, shadows deeper
  for (const f of S.fish) {
    if (S.fight && S.fight.fish === f) continue;
    const sp = SPECIES[f.si], depthT = clamp((f.y - 450) / 220, 0, 1);
    drawFish(f.x, f.y, f.size * (0.62 + sp.str * 0.16), f.dir, sp, f.phase,
      0.95 - depthT * 0.38, depthT > 0.72);
  }
  drawDockAndAngler();
  const tip = drawDockTip();
  drawLineAndBobber(tip);
  if (S.mode === 'fight' && S.fight) {
    const F = S.fight;
    const jy = F.jump > 0 ? Math.sin((0.85 - F.jump) / 0.85 * Math.PI) * 118 : 0;
    const fy = F.jump > 0 ? WATER_Y - jy : F.fish.y;
    drawFish(F.fish.x, fy, F.fish.size * (0.85 + F.sp.str * 0.22), -1, F.sp, F.fish.phase,
      1, false);
    if (F.jump > 0 && rnd() < 0.6) splash(F.fish.x, WATER_Y, 3);
  }
  for (const p of S.splashes) { ctx.fillStyle = p.col; ctx.globalAlpha = clamp(p.life * 1.6, 0, 1);
    ctx.beginPath(); ctx.arc(p.x, p.y, 2.6, 0, TAU); ctx.fill(); }
  ctx.globalAlpha = 1;
  for (const p of S.sparks) { ctx.fillStyle = p.col; ctx.globalAlpha = clamp(p.life, 0, 1);
    ctx.beginPath(); ctx.arc(p.x, p.y, 3, 0, TAU); ctx.fill(); }
  ctx.globalAlpha = 1;
  if (S.dayT > 0.8) { // fireflies at dusk
    for (let i = 0; i < 26; i++) { const x = (i * 173 + Math.sin(S.t * 0.7 + i * 2.1) * 40) % 960 + 10;
      const y = 300 + (i * 61) % 150 + Math.cos(S.t * 0.9 + i) * 14;
      ctx.fillStyle = `rgba(255,230,140,${0.35 + 0.45 * Math.abs(Math.sin(S.t * 2 + i * 1.7))})`;
      ctx.beginPath(); ctx.arc(x, y, 2.6, 0, TAU); ctx.fill(); }
  }
  drawHUD(); drawSidePanel(); drawCaughtCard(); drawTitle(); drawDayEnd();
  if (S.paused) { ctx.fillStyle = 'rgba(6,14,26,0.55)'; ctx.fillRect(0, 0, W, H);
    text('⏸ PAUSED — press P to resume', 640, 360, 34, '#ffffff', true, 'center'); }
}
// rod tip recomputed for the line (same maths as the angler drawing)
function drawDockTip() {
  const tension = S.fight ? S.fight.tension : 0;
  const bend = S.mode === 'fight' ? tension * 0.55 : S.charging ? -S.charge * 46 : Math.sin(S.t * 1.4) * 3;
  const grip = { x: 250, y: 354 };
  return { x: grip.x + 118 - bend * 0.35, y: grip.y - 104 + bend * 0.72 };
}

// ---------- input ----------
function toGame(e) {
  const r = canvas.getBoundingClientRect();
  return { x: (e.clientX - r.left) / r.width * W, y: (e.clientY - r.top) / r.height * H };
}
canvas.addEventListener('pointermove', e => { const p = toGame(e); S.aimX = clamp(p.x, 430, 945); });
canvas.addEventListener('pointerdown', e => {
  const p = toGame(e);
  const shopHit = S.shopRects.find(r => p.x >= r.x && p.x <= r.x + r.w && p.y >= r.y && p.y <= r.y + r.h);
  if (shopHit && !['title', 'dayend'].includes(S.mode)) { buy(shopHit.i); return; }
  held = true; press();
});
window.addEventListener('pointerup', () => { if (held) release(); held = false; });
window.addEventListener('keydown', e => {
  if (e.repeat) return;
  const k = e.key.toLowerCase();
  if (k === ' ' || k === 'enter') { e.preventDefault(); held = true; press(); }
  else if (k === '1' || k === '2' || k === '3') buy(Number(k) - 1);
  else if (k === 'p') S.paused = !S.paused;
  else if (k === 'm') { S.muted = !S.muted; toast(S.muted ? '🔇 Sound off' : '🔊 Sound on'); }
  else if (k === 'r') startDay();
  else if (k === 'arrowleft') S.aimX = clamp(S.aimX - 46, 430, 945);
  else if (k === 'arrowright') S.aimX = clamp(S.aimX + 46, 430, 945);
});
window.addEventListener('keyup', e => {
  if (e.key === ' ' || e.key === 'Enter') { if (held) release(); held = false; }
});
function fit() {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = Math.round(innerWidth * dpr); canvas.height = Math.round(innerHeight * dpr);
  ctx.setTransform(canvas.width / W, 0, 0, canvas.height / H, 0, 0);
}
window.addEventListener('resize', fit); fit();

// ---------- screenshot staging: real scenes, seeded ----------
function stageLog(entries) {
  S.log = entries; S.catches = entries.length;
  S.earned = entries.reduce((a, e) => a + e.value, 0);
  S.best = Math.max(...entries.map(e => e.value));
  S.journal = new Set(entries.map(e => e.name));
}
function stageShot(name) {
  S.t = 12.4;
  if (name === 'cover' || name === 'dusk') {
    S.dayT = name === 'dusk' ? 0.92 : 0.8; S.coins = 186; S.rod = 3; S.lure = 2; S.line = 2;
    stageLog([
      { name: 'Ember Koi', weight: 3.42, value: 118, rarity: 2, si: 7, clock: '17:42', perfect: true, isNew: true },
      { name: 'Coral Trout', weight: 1.86, value: 52, rarity: 1, si: 4, clock: '16:58', perfect: false, isNew: false },
      { name: 'Violet Bream', weight: 2.64, value: 79, rarity: 2, si: 6, clock: '15:31', perfect: false, isNew: true },
      { name: 'Moss Carp', weight: 2.18, value: 24, rarity: 0, si: 2, clock: '14:07', perfect: false, isNew: false },
      { name: 'Sunny Perch', weight: 0.94, value: 15, rarity: 0, si: 1, clock: '11:20', perfect: false, isNew: false },
    ]);
    S.questsDone = new Set(['five', 'rare']);
    const si = name === 'dusk' ? 11 : 8, sp = SPECIES[si];
    const f = { si, x: 640, y: 520, dir: -1, sp: 20, size: 1.25, phase: 2.2, curious: 0 };
    S.fish[0] = f;
    S.mode = 'fight';
    S.fight = { fish: f, sp, weight: name === 'dusk' ? 9.84 : 4.72, dist: 330, tension: 68,
      stamina: 0.9, surgeT: 9, surging: 0.8, jumpT: 9, jump: 0.55, reeling: false, perfect: true };
    S.message = name === 'dusk'
      ? '⚠ THE EMBERFIN SURGES — ease off the reel!'
      : '⚠ Storm Pike SURGES — ease off the reel!';
  } else if (name === 'bite') {
    S.dayT = 0.34; S.coins = 74; S.rod = 2; S.lure = 2; S.line = 1;
    stageLog([
      { name: 'Silver Dace', weight: 1.12, value: 34, rarity: 1, si: 3, clock: '10:14', perfect: false, isNew: true },
      { name: 'Sunny Perch', weight: 0.81, value: 13, rarity: 0, si: 1, clock: '09:02', perfect: true, isNew: false },
      { name: 'Pebble Minnow', weight: 0.42, value: 6, rarity: 0, si: 0, clock: '08:11', perfect: false, isNew: false },
    ]);
    S.mode = 'bite'; S.biteWindow = 0.8; S.bob = { x: 712, y: WATER_Y + 16, dip: 16 };
    const f = { si: 4, x: 700, y: WATER_Y + 52, dir: 1, sp: 20, size: 1.15, phase: 1.1, curious: 1 };
    S.fish[0] = f; S.target = f;
    S.message = '❗ IT PLUNGES — PRESS NOW TO HOOK!';
    for (let i = 0; i < 5; i++) S.ripples.push({ x: 712, y: WATER_Y + 4, r: 14 + i * 17, a: 0.85 - i * 0.15 });
    splash(712, WATER_Y, 20);
  } else if (name === 'catch') {
    S.dayT = 0.58; S.coins = 242; S.rod = 2; S.lure = 3; S.line = 2;
    stageLog([
      { name: 'Gilded Sturgeon', weight: 6.38, value: 264, rarity: 3, si: 9, clock: '15:47', perfect: true, isNew: true },
      { name: 'Ember Koi', weight: 2.91, value: 96, rarity: 2, si: 7, clock: '14:22', perfect: false, isNew: true },
      { name: 'Lantern Eel', weight: 1.44, value: 57, rarity: 1, si: 5, clock: '12:40', perfect: false, isNew: false },
      { name: 'Moss Carp', weight: 2.02, value: 22, rarity: 0, si: 2, clock: '11:05', perfect: false, isNew: false },
    ]);
    S.questsDone = new Set(['rare', 'rich']);
    S.mode = 'caught';
    S.caught = { name: 'Gilded Sturgeon', weight: 6.38, value: 264, rarity: 3, si: 9,
      clock: '15:47', perfect: true, isNew: true, t: 1 };
    S.message = 'Gilded Sturgeon landed! +264 coins (perfect hook ×1.25)';
    sparks(360, 300, 40, '#c792ff'); sparks(480, 260, 26, '#ffd97a');
  } else { S.mode = 'title'; S.dayT = 0.12; }
}
if (shot) {
  stageShot(shot);
  let painted = 0;
  const paint = () => { draw(); painted++;
    if (painted < 3) requestAnimationFrame(paint); else window.__shotReady = true; };
  requestAnimationFrame(paint);
} else {
  let last = performance.now();
  const frame = now => {
    requestAnimationFrame(frame);
    const dt = Math.min((now - last) / 1000, 0.05); last = now;
    if (!S.paused) update(dt);
    draw();
  };
  announce('Emberfin Cove. Click or press Space to fish.');
  requestAnimationFrame(frame);
}



