export const MIX = {
  master: 0.90, bgm: 0.62, sfx: 0.85, ui: 0.70, ambient: 0.38,
  comp: { threshold: -6, ratio: 12, knee: 3, attack: 0.003, release: 0.18 },
  limiter: { threshold: -1, ratio: 20, knee: 0, attack: 0.001, release: 0.08 },
};

export const MUSIC_STATES = [
  'TITLE', 'SELECT', 'CRUISE_ENTRY', 'SKIRMISH_CANYON', 'BOSS_INTRO',
  'BOSS_P1', 'BOSS_P2', 'BOSS_P3', 'BOMB_STINGER', 'VICTORY', 'DEFEAT',
];

const SCALES = {
  yu: [293.66, 349.23, 392.00, 466.16, 523.25],
  shangA: [220.00, 246.94, 293.66, 329.63, 392.00],
  shangD: [293.66, 329.63, 392.00, 440.00, 523.25],
  zhi: [392.00, 440.00, 523.25, 587.33, 659.25],
};

const STATE = {
  TITLE: { bpm: 72, scale: 'yu', bars: 16, loop: true },
  SELECT: { bpm: 96, scale: 'shangA', bars: 8, loop: true },
  CRUISE_ENTRY: { bpm: 104, scale: 'yu', bars: 8, loop: true },
  SKIRMISH_CANYON: { bpm: 138, scale: 'shangA', bars: 8, loop: true },
  BOSS_INTRO: { bpm: 84, scale: 'yu', bars: 12, loop: false },
  BOSS_P1: { bpm: 126, scale: 'shangD', bars: 8, loop: true },
  BOSS_P2: { bpm: 150, scale: 'shangA', bars: 8, loop: true },
  BOSS_P3: { bpm: 168, scale: 'yu', bars: 8, loop: true },
  VICTORY: { bpm: 92, scale: 'zhi', bars: 5, loop: false },
  DEFEAT: { bpm: 60, scale: 'yu', bars: 2, loop: false },
};

const sq = v => (v / 100) ** 2;
const db = x => 10 ** (x / 20);
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));

export function createAudio() {
  let ctx, noiseBuf;
  let master, masterGain, comp, limiter;
  let bgmGain, bgmDuck, bgmFilter, sfxGain, sfxFilter, uiGain, ambGain, ambDuck;
  let started = false, muted = false;
  let mix = loadMix();
  let music = 'TITLE', pending = null, pendingAt = 0;
  let nextBar = 0, step = 0, sched = 0;
  let charge = null, grazeN = 0, grazeT = 0, lastHitAlarm = 0;
  let ambOn = false, crackleT = 0, thunderT = 8;
  const voices = new Map();
  const last = new Map();
  const loops = [];

  function loadMix() {
    try { return { ...MIX, ...JSON.parse(localStorage.getItem('xiyou.audio.mix') || '{}') }; }
    catch { return { ...MIX }; }
  }
  function saveMix() {
    try { localStorage.setItem('xiyou.audio.mix', JSON.stringify({ master: mix.master, bgm: mix.bgm, sfx: mix.sfx, ui: mix.ui, ambient: mix.ambient, muted })); } catch { /* ignore */ }
  }

  function ensure() {
    if (ctx) return;
    ctx = new (window.AudioContext || window.webkitAudioContext)();
    masterGain = ctx.createGain();
    comp = ctx.createDynamicsCompressor();
    limiter = ctx.createDynamicsCompressor();
    comp.threshold.value = MIX.comp.threshold; comp.ratio.value = MIX.comp.ratio; comp.knee.value = MIX.comp.knee;
    comp.attack.value = MIX.comp.attack; comp.release.value = MIX.comp.release;
    limiter.threshold.value = MIX.limiter.threshold; limiter.ratio.value = MIX.limiter.ratio;
    limiter.knee.value = MIX.limiter.knee; limiter.attack.value = MIX.limiter.attack; limiter.release.value = MIX.limiter.release;
    masterGain.connect(comp); comp.connect(limiter); limiter.connect(ctx.destination);
    bgmGain = ctx.createGain(); bgmDuck = ctx.createGain(); bgmFilter = ctx.createBiquadFilter();
    sfxGain = ctx.createGain(); sfxFilter = ctx.createBiquadFilter();
    uiGain = ctx.createGain(); ambGain = ctx.createGain(); ambDuck = ctx.createGain();
    bgmFilter.type = sfxFilter.type = 'lowpass';
    bgmFilter.frequency.value = sfxFilter.frequency.value = 20000;
    bgmFilter.Q.value = 0.7;
    bgmGain.connect(bgmDuck); bgmDuck.connect(bgmFilter); bgmFilter.connect(masterGain);
    sfxGain.connect(sfxFilter); sfxFilter.connect(masterGain);
    uiGain.connect(masterGain);
    ambGain.connect(ambDuck); ambDuck.connect(masterGain);
    applyMix(true);
    noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const d = noiseBuf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    master = masterGain;
  }

  function applyMix(immediate = false) {
    if (!ctx) return;
    const t = ctx.currentTime, tc = immediate ? 0.001 : 0.03;
    masterGain.gain.setTargetAtTime(muted ? 0 : sq((mix.master ?? 0.9) * 100), t, tc);
    bgmGain.gain.setTargetAtTime(sq((mix.bgm ?? 0.62) * 100), t, tc);
    sfxGain.gain.setTargetAtTime(sq((mix.sfx ?? 0.85) * 100), t, tc);
    uiGain.gain.setTargetAtTime(sq((mix.ui ?? 0.7) * 100), t, tc);
    ambGain.gain.setTargetAtTime(sq((mix.ambient ?? 0.38) * 100), t, tc);
  }

  const destOf = bus => bus === 'ui' ? uiGain : bus === 'bgm' ? bgmGain : bus === 'amb' ? ambGain : sfxGain;

  function env(t, a, d, peak, hold = 0) {
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(peak, t + Math.max(0.002, a));
    if (hold) g.gain.setValueAtTime(peak, t + a + hold);
    g.gain.exponentialRampToValueAtTime(0.0001, t + a + hold + Math.max(0.008, d));
    return g;
  }

  function noise(t, dur, peak, type, freq, q, dest) {
    const src = ctx.createBufferSource(); src.buffer = noiseBuf;
    src.loop = true; src.loopStart = Math.random();
    const f = ctx.createBiquadFilter(); f.type = type; f.frequency.value = freq; if (q) f.Q.value = q;
    const g = env(t, 0.002, dur, peak);
    src.connect(f); f.connect(g); g.connect(dest);
    src.start(t); src.stop(t + dur + 0.05);
  }

  function osc(t, type, freq, dur, peak, dest, slide = 0) {
    const o = ctx.createOscillator(); o.type = type; o.frequency.setValueAtTime(freq, t);
    if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, freq + slide), t + dur);
    const g = env(t, 0.003, dur, peak);
    o.connect(g); g.connect(dest); o.start(t); o.stop(t + dur + 0.04);
    return o;
  }

  function pluck(t, freq, dur, peak, dest, fb = 0.985) {
    // 两点平均低通，环路增益严格 < 1，避免 Biquad Q=1 反馈自激。
    const sr = ctx.sampleRate;
    const n = Math.max(2, Math.round(sr / Math.max(40, freq)));
    const life = Math.min(2.8, Math.max(0.08, dur));
    const samples = Math.max(n + 2, Math.ceil(sr * life));
    const buf = ctx.createBuffer(1, samples, sr);
    const out = buf.getChannelData(0);
    const ring = new Float32Array(n);
    for (let i = 0; i < n; i++) ring[i] = Math.random() * 2 - 1;
    const loopGain = Math.min(0.992, Math.max(0.9, fb));
    let idx = 0;
    let peakAbs = 0.0001;
    for (let i = 0; i < samples; i++) {
      const a = ring[idx];
      const b = ring[(idx + 1) % n];
      const v = 0.5 * (a + b) * loopGain;
      ring[idx] = v;
      out[i] = a;
      peakAbs = Math.max(peakAbs, Math.abs(a));
      idx = (idx + 1) % n;
    }
    const norm = peakAbs > 1 ? 1 / peakAbs : 1;
    if (norm < 1) for (let i = 0; i < samples; i++) out[i] *= norm;
    const src = ctx.createBufferSource(); src.buffer = buf;
    const g = env(t, 0.002, life, Math.min(0.9, peak));
    src.connect(g); g.connect(dest);
    src.start(t); src.stop(t + life + 0.04);
    noise(t, 0.008, peak * 0.25, 'highpass', 3000, 0.7, dest);
  }

  function bell(t, freq, dest, peak = 0.16, ratios = [1, 2, 2.76, 3.4, 4.2], decay = 1.6) {
    ratios.forEach((r, i) => osc(t, 'sine', freq * r, decay * (1 - i * 0.08), peak / (i + 1), dest));
  }

  function gong(t, dest, peak = 0.28, base = 130) {
    [1, 1.47, 1.81, 2.09, 2.56, 3.14].forEach((r, i) => {
      const o = ctx.createOscillator(); o.type = 'sine'; o.frequency.setValueAtTime(base * r, t);
      o.frequency.exponentialRampToValueAtTime(base * r * 0.98, t + 1.8);
      const g = env(t, 0.004, 2.4, peak * [1, 0.7, 0.55, 0.4, 0.3, 0.2][i]);
      o.connect(g); g.connect(dest); o.start(t); o.stop(t + 2.6);
    });
    noise(t, 0.015, peak * 0.4, 'bandpass', 800, 0.8, dest);
  }

  function drum(t, dest, war = true, peak = 0.22) {
    const o = ctx.createOscillator(); o.type = 'sine';
    o.frequency.setValueAtTime(war ? 150 : 190, t);
    o.frequency.exponentialRampToValueAtTime(war ? 48 : 70, t + (war ? 0.14 : 0.09));
    const g = env(t, 0.002, war ? 0.22 : 0.12, peak);
    o.connect(g); g.connect(dest); o.start(t); o.stop(t + 0.3);
    noise(t, 0.045, peak * 0.35, 'bandpass', 1800, 0.8, dest);
  }

  function suona(t, freq, dur, dest, peak = 0.08) {
    const out = ctx.createGain(); out.gain.value = 1;
    const hp = ctx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 300;
    out.connect(hp); hp.connect(dest);
    for (const [f, q, g] of [[1150, 6, 1], [2400, 8, 0.7], [3400, 7, 0.45]]) {
      const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = f; bp.Q.value = q;
      const gg = ctx.createGain(); gg.gain.value = g;
      bp.connect(gg); gg.connect(out);
      for (const det of [0, 7]) {
        const o = ctx.createOscillator(); o.type = 'sawtooth';
        o.frequency.setValueAtTime(freq * 2 ** ((det - 80) / 1200), t);
        o.frequency.exponentialRampToValueAtTime(freq * 2 ** (det / 1200), t + 0.05);
        const eg = env(t, 0.025, 0.09, peak * (det ? 0.6 : 1), Math.max(0, dur - 0.12));
        o.connect(bp); bp.connect(eg); // formant path via bp already to out; keep simple
        o.connect(eg); eg.connect(bp);
        o.start(t); o.stop(t + dur + 0.1);
      }
    }
  }

  function xiao(t, freq, dur, dest, peak = 0.07) {
    osc(t, 'sine', freq, dur, peak, dest);
    osc(t, 'sine', freq * 2, dur, peak * 0.12, dest);
    noise(t, dur, peak * 0.06, 'bandpass', freq * 2, 1.2, dest);
  }

  function pan(dest, x) {
    if (!ctx.createStereoPanner) return dest;
    const p = ctx.createStereoPanner(); p.pan.value = clamp(x, -1, 1); p.connect(dest); return p;
  }

  function duck(node, amountDb, attack, hold, release) {
    if (!ctx) return;
    const now = ctx.currentTime;
    const target = db(amountDb);
    node.gain.cancelScheduledValues(now);
    node.gain.setValueAtTime(node.gain.value, now);
    node.gain.linearRampToValueAtTime(Math.min(node.gain.value, target), now + attack);
    node.gain.setValueAtTime(Math.min(node.gain.value, target), now + attack + hold);
    node.gain.linearRampToValueAtTime(1, now + attack + hold + release);
  }

  function sweep(filter, hz, hold, back) {
    if (!ctx) return;
    const now = ctx.currentTime;
    filter.frequency.cancelScheduledValues(now);
    filter.frequency.setValueAtTime(filter.frequency.value, now);
    filter.frequency.linearRampToValueAtTime(hz, now + 0.008);
    filter.frequency.setValueAtTime(hz, now + hold);
    filter.frequency.linearRampToValueAtTime(20000, now + hold + back);
  }

  function canPlay(id, throttle, cap) {
    const now = performance.now();
    if (throttle && now - (last.get(id) || 0) < throttle) return false;
    const list = voices.get(id) || [];
    if (list.length >= cap) {
      if (cap <= 1 && /WARN|HIT|BOMB|TRANSFORM|KILL/.test(id)) return false;
      list.shift();
    }
    last.set(id, now);
    list.push(now);
    voices.set(id, list);
    setTimeout(() => { const a = voices.get(id); if (a) voices.set(id, a.filter(x => x !== now)); }, 800);
    return true;
  }

  function jitter(freq, cents) { return freq * 2 ** (((Math.random() * 2 - 1) * cents) / 1200); }

  function scheduleBar(state, t0) {
    const spec = STATE[state]; if (!spec || !ctx) return;
    const beat = 60 / spec.bpm;
    const scale = SCALES[spec.scale];
    const dest = bgmGain;
    for (let b = 0; b < 4; b++) {
      const t = t0 + b * beat;
      const deg = scale[(step + b) % scale.length];
      if (state === 'TITLE') {
        if (b === 0) pluck(t, deg / 2, 1.4, 0.07, dest, 0.985, 7200);
        if (b === 2) pluck(t, deg, 1.1, 0.045, dest, 0.99, 8000);
        if (b === 0) xiao(t, deg, beat * 3.2, dest, 0.05);
        if (step % 8 === 0 && b === 0) bell(t, 146.83, dest, 0.08);
      } else if (state === 'SELECT') {
        pluck(t, deg, 0.28, 0.06, dest, 0.965, 4200);
        pluck(t + beat * 0.5, scale[(step + b + 2) % 5], 0.22, 0.04, dest, 0.965, 4200);
        drum(t, dest, false, 0.08);
      } else if (state === 'CRUISE_ENTRY') {
        pluck(t, deg / 2, 0.4, 0.055, dest);
        pluck(t + beat * 0.5, deg, 0.35, 0.04, dest);
        if (b === 0) xiao(t, deg, beat * 3.4, dest, 0.045);
        if (b === 0) osc(t, 'sawtooth', 73.42, beat * 3.6, 0.03, dest);
        if (b === 3 && step % 2 === 1) drum(t, dest, true, 0.12);
      } else if (state === 'SKIRMISH_CANYON') {
        for (let k = 0; k < 4; k++) pluck(t + k * beat * 0.25, scale[(step + k) % 5], 0.16, 0.045, dest, 0.965, 4500);
        if (b === 0 || b === 2) drum(t, dest, true, 0.16);
        if (b === 1 || b === 3) drum(t + beat * 0.5, dest, false, 0.08);
        if (step >= 4 && b === 0) suona(t, deg, beat * 1.6, dest, 0.05);
        osc(t, 'sawtooth', 110, beat * 0.45, 0.025, dest);
      } else if (state === 'BOSS_INTRO') {
        if (step === 0 && b === 0) gong(t, dest, 0.22, 110);
        if (b === 0) bell(t, [146.83, 174.61, 261.63][step % 3], dest, 0.07);
        if (b === 0) xiao(t, scale[(4 - (step % 5)) % 5], beat * 3, dest, 0.04);
        drum(t, dest, true, 0.08 + step * 0.008);
      } else if (state === 'BOSS_P1') {
        if (b === 0) suona(t, 293.66, 0.28, dest, 0.06);
        if (b === 0) suona(t + 0.18, 392, 0.22, dest, 0.05);
        if (b === 1 || b === 3) { pluck(t, deg, 0.3, 0.06, dest, 0.96, 4000); pluck(t + 0.012, deg * 1.5, 0.28, 0.04, dest, 0.96, 4000); }
        drum(t, dest, true, 0.18);
        if (b === 0) osc(t, 'sine', 40, 0.4, 0.08, dest);
      } else if (state === 'BOSS_P2') {
        suona(t, deg, beat * 0.7, dest, 0.055);
        if (b % 2 === 1) pluck(t, deg * 2, 0.18, 0.04, dest, 0.96, 4000);
        drum(t, dest, true, 0.17);
        drum(t + beat * 0.5, dest, false, 0.09);
        if (b === 0 && step % 4 === 0) gong(t, dest, 0.16, 120);
      } else if (state === 'BOSS_P3') {
        osc(t, 'sawtooth', 36.71, beat * 0.9, 0.05, dest);
        suona(t, deg / 2, beat * 0.85, dest, 0.06);
        drum(t, dest, true, 0.16);
        for (let k = 0; k < 4; k++) drum(t + k * beat * 0.25, dest, false, 0.05);
        if (b === 0 && step % 2 === 0) gong(t, dest, 0.14, 100);
      } else if (state === 'VICTORY') {
        const seq = [392, 440, 523.25, 587.33, 783.99];
        if (b === 0) suona(t, seq[step % seq.length], beat * 0.9, dest, 0.07);
        if (b === 0) pluck(t, seq[step % seq.length], 0.4, 0.05, dest);
        if (step === 4 && b === 0) bell(t, 392, dest, 0.1);
      } else if (state === 'DEFEAT') {
        if (b === 0) xiao(t, [440, 392, 349.23, 293.66][step % 4], beat * 1.6, dest, 0.05);
        if (step === 0 && b === 0) gong(t, dest, 0.1, 130);
      }
    }
    step++;
  }

  function tick() {
    if (!ctx || !started) return;
    const spec = STATE[music];
    if (!spec) return;
    const now = ctx.currentTime;
    if (!nextBar) nextBar = now + 0.05;
    while (nextBar < now + 0.1) {
      if (pending && nextBar >= pendingAt) {
        music = pending; pending = null; step = 0;
      }
      scheduleBar(music, nextBar);
      nextBar += (60 / (STATE[music] || spec).bpm) * 4;
      if (!(STATE[music] || spec).loop && step >= (STATE[music] || spec).bars) {
        if (music === 'BOSS_INTRO') { music = 'BOSS_P1'; step = 0; }
        else break;
      }
    }
  }

  function startAmb() {
    if (!ctx || ambOn) return;
    ambOn = true;
    const rumble = ctx.createBufferSource(); rumble.buffer = noiseBuf; rumble.loop = true;
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 180;
    const g = ctx.createGain(); g.gain.value = 0.2;
    const sub = ctx.createOscillator(); sub.type = 'sine'; sub.frequency.value = 42;
    const sg = ctx.createGain(); sg.gain.value = 0.08;
    rumble.connect(lp); lp.connect(g); g.connect(ambGain); rumble.start();
    sub.connect(sg); sg.connect(ambGain); sub.start();
    const wind = ctx.createBufferSource(); wind.buffer = noiseBuf; wind.loop = true;
    const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 500; bp.Q.value = 0.6;
    const wg = ctx.createGain(); wg.gain.value = 0.12;
    wind.connect(bp); bp.connect(wg); wg.connect(ambGain); wind.start();
    loops.push(rumble, sub, wind);
  }

  function stopLoops() {
    if (charge) { try { charge.stop(); } catch { /* */ } charge = null; }
    for (const n of loops) { try { n.stop(); } catch { /* */ } }
    loops.length = 0; ambOn = false;
  }

  const api = {
    MIX, MUSIC_STATES,
    unlock() {
      ensure();
      if (ctx.state === 'suspended') ctx.resume();
      started = true;
      if (!sched) sched = setInterval(tick, 25);
    },
    mix() { return { ...mix, muted }; },
    setMix(part) {
      mix = { ...mix, ...part };
      if (part.muted != null) muted = !!part.muted;
      applyMix(); saveMix();
    },
    volume(v) { api.setMix({ master: v }); },
    setMusicState(id, immediate = false) {
      if (!MUSIC_STATES.includes(id) || id === 'BOMB_STINGER') return;
      if (!ctx) { music = id; return; }
      if (immediate || !STATE[music]) { music = id; pending = null; step = 0; nextBar = ctx.currentTime + 0.04; return; }
      const bar = (60 / (STATE[music]?.bpm || 96)) * 4;
      let at = nextBar;
      if (at - ctx.currentTime < 0.08) at += bar;
      pending = id; pendingAt = at;
    },
    setMode(m) {
      const map = { title: 'TITLE', select: 'SELECT', flight: 'CRUISE_ENTRY', boss: 'BOSS_P1', win: 'VICTORY', fail: 'DEFEAT' };
      api.setMusicState(map[m] || m, m === 'title' || m === 'win' || m === 'fail');
    },
    listener(cam) {
      if (!ctx) return;
      const l = ctx.listener;
      const p = cam.position;
      if (l.positionX) { l.positionX.value = p.x; l.positionY.value = p.y; l.positionZ.value = p.z; }
      else l.setPosition(p.x, p.y, p.z);
    },
    play(name, k = 1) { api.emit(legacy(name), { k }); },
    emit(id, opt = {}) {
      if (!ctx || !started) return;
      const t = ctx.currentTime;
      const sfx = sfxGain, ui = uiGain;
      const hero = opt.hero || 'wukong';
      if (id === 'SFX_SHOT_WUKONG' && canPlay(id, 70, 6)) {
        const f0 = jitter(1480, 45); osc(t, 'triangle', f0, 0.07, 0.22, sfx, -500); osc(t, 'sine', 2960, 0.04, 0.08, sfx); noise(t, 0.035, 0.06, 'highpass', 4000, 0.7, sfx);
      } else if (id === 'SFX_SHOT_BAJIE' && canPlay(id, 120, 4)) {
        osc(t, 'sine', jitter(180, 30), 0.11, 0.38, sfx, -110); noise(t, 0.09, 0.22, 'bandpass', 900, 1.2, sfx); osc(t, 'square', 2200, 0.03, 0.05, sfx);
      } else if (id === 'SFX_SHOT_SHASENG' && canPlay(id, 85, 5)) {
        osc(t, 'sawtooth', jitter(880, 25), 0.08, 0.18, sfx, -220); osc(t, 'sine', 1760, 0.05, 0.1, sfx); osc(t, 'sine', 3520, 0.025, 0.04, sfx);
      } else if (id === 'SFX_SHOT_BAILONG' && canPlay(id, 75, 6)) {
        pluck(t, jitter(1240, 55), 0.1, 0.2, sfx, 0.94, 5000); osc(t, 'sine', 2480, 0.06, 0.07, sfx); noise(t, 0.03, 0.05, 'highpass', 6000, 0.7, sfx);
      } else if (id === 'SFX_CHARGE_LOOP') {
        if (charge) return;
        const o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.value = hero === 'longma' ? 123.47 : 110;
        const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 400;
        const g = ctx.createGain(); g.gain.value = 0.0001; g.gain.linearRampToValueAtTime(0.16, t + 0.04);
        o.connect(lp); lp.connect(g); g.connect(sfx); o.start();
        charge = { o, lp, g, t0: t, lv: 0, stop() { const n = ctx.currentTime; g.gain.cancelScheduledValues(n); g.gain.setTargetAtTime(0.0001, n, 0.03); o.stop(n + 0.08); } };
      } else if (id === 'SFX_CHARGE_LV1') { bell(t, 587.33, sfx, 0.18, [1, 2], 0.18); }
      else if (id === 'SFX_CHARGE_LV2') { bell(t, 880, sfx, 0.22, [1, 1.5, 2], 0.26); noise(t, 0.04, 0.08, 'highpass', 4000, 0.7, sfx); }
      else if (id.startsWith('SFX_CHARGE_RELEASE')) {
        if (charge) { charge.stop(); charge = null; }
        const lv = opt.lv || 1;
        if (hero === 'bajie') { noise(t, 0.6, 0.28, 'bandpass', 800, 1, sfx); osc(t, 'sine', 90, 0.4, 0.3, sfx, -45); if (lv > 1) osc(t + 0.16, 'sine', 80, 0.4, 0.26, sfx, -40); }
        else if (hero === 'wujing') { osc(t, 'sine', 300, 0.08, 0.2, sfx, 900); osc(t, 'sawtooth', 140, 1.2, 0.16, sfx); }
        else if (hero === 'longma') { for (let i = 0; i < 10; i++) pluck(t + i * 0.035, 980 + Math.random() * 500, 0.12, 0.12, sfx, 0.94, 5000); osc(t, 'sine', 400, 0.5, 0.12, sfx, 300); }
        else { osc(t, 'sawtooth', 220, 0.5, 0.28, sfx, -130); osc(t, 'sine', 1800, 0.2, 0.1, sfx); if (lv > 1) { osc(t + 0.09, 'sawtooth', 200, 0.4, 0.22, sfx, -110); osc(t + 0.18, 'sine', 55, 0.3, 0.2, sfx); } }
      } else if (id === 'SFX_CHARGE_CANCEL') { if (charge) { charge.stop(); charge = null; } osc(t, 'sine', 400, 0.12, 0.08, sfx, -200); }
      else if (id.startsWith('SFX_MELEE_') && id !== 'SFX_MELEE_HIT' && id !== 'SFX_MELEE_CLEAR_BULLET' && canPlay(id, 800, 1)) {
        if (hero === 'bajie') { noise(t, 0.22, 0.26, 'bandpass', 700, 1, sfx); osc(t, 'sine', 120, 0.2, 0.22, sfx, -60); }
        else if (hero === 'wujing') { noise(t, 0.35, 0.22, 'bandpass', 1000, 2, sfx); osc(t, 'triangle', 520, 0.2, 0.1, sfx); }
        else if (hero === 'longma') { noise(t, 0.08, 0.18, 'highpass', 3000, 0.7, sfx); noise(t + 0.045, 0.08, 0.18, 'highpass', 4500, 0.7, sfx); osc(t, 'sine', 500, 0.2, 0.1, sfx, 260); }
        else { noise(t, 0.18, 0.2, 'bandpass', 1400, 1, sfx); pluck(t, 330, 0.24, 0.16, sfx, 0.97, 4000); }
      } else if (id === 'SFX_MELEE_HIT' && canPlay(id, 120, 2)) {
        osc(t, 'sine', 140, 0.16, 0.5, sfx, -90); noise(t, 0.07, 0.3, 'bandpass', 1500, 1, sfx);
        sweep(sfxFilter, 1800, 0.045, 0.09); sweep(bgmFilter, 1800, 0.045, 0.09);
      } else if (id === 'SFX_MELEE_CLEAR_BULLET' && canPlay(id, 60, 3)) {
        osc(t, 'sine', 3200, 0.025, 0.08, sfx); osc(t + 0.012, 'sine', 4100, 0.025, 0.08, sfx); osc(t + 0.024, 'sine', 5300, 0.025, 0.08, sfx);
      } else if (id === 'SFX_GRAZE' && canPlay(id, 45, 4)) {
        if (performance.now() - grazeT > 800) grazeN = 0;
        grazeT = performance.now();
        const f0 = jitter(2400 * 2 ** (Math.min(12, grazeN) / 12), 15);
        osc(t, 'sine', f0, 0.035, 0.14, sfx); osc(t, 'sine', f0 * 1.5, 0.03, 0.056, sfx);
        grazeN++;
        if (grazeN === 8 || grazeN === 16 || grazeN === 32) { bell(t, 880, sfx, 0.1, [1, 1.5], 0.16); }
      } else if (id === 'SFX_DODGE' && canPlay(id, 900, 2)) noise(t, 0.18, 0.16, 'bandpass', 1200, 1, sfx);
      else if (id === 'SFX_ENEMY_HIT' && canPlay(id, 40, 6)) { noise(t, 0.04, 0.1, 'bandpass', jitter(2200, 70), 1.5, sfx); osc(t, 'sine', 900, 0.03, 0.05, sfx); }
      else if (id === 'SFX_KILL_FIRE_CROW') { noise(t, 0.12, 0.18, 'bandpass', 1800, 1, sfx); osc(t, 'sine', 200, 0.16, 0.12, sfx, -110); }
      else if (id === 'SFX_KILL_BULL_SOLDIER') { osc(t, 'sine', 130, 0.24, 0.28, sfx, -75); noise(t, 0.2, 0.22, 'lowpass', 2500, 0.7, sfx); }
      else if (id === 'SFX_KILL_FURNACE') { osc(t, 'sine', 90, 0.5, 0.46, sfx, -52); noise(t, 0.6, 0.32, 'lowpass', 2000, 0.7, sfx); bell(t, 180, sfx, 0.14, [1, 1.47, 2.09], 0.7); }
      else if (id === 'SFX_KILL_LANTERN') { noise(t, 0.08, 0.16, 'highpass', 3500, 0.7, sfx); noise(t, 0.12, 0.14, 'lowpass', 800, 0.7, sfx); }
      else if (id === 'SFX_BOSS_ARMOR_BREAK_L' || id === 'SFX_BOSS_ARMOR_BREAK_R') {
        const d = pan(sfx, id.endsWith('L') ? -0.6 : 0.6);
        osc(t, 'sine', 110, 0.28, 0.48, d, -68); gong(t, d, 0.16, 240);
        for (let i = 0; i < 8; i++) noise(t + i * 0.028, 0.015, 0.22, 'highpass', 1800, 0.7, d);
        sweep(bgmFilter, 900, 0.05, 0.18); duck(bgmDuck, -3, 0.02, 0.4, 0.2);
      } else if (id === 'SFX_BOSS_ARMOR_CRACK') { noise(t, 0.04, 0.14, 'highpass', 2000, 0.7, pan(sfx, opt.pan || 0)); osc(t, 'sine', 480, 0.12, 0.1, sfx); }
      else if (id === 'SFX_ORB_PICKUP') {
        const sc = SCALES[STATE[music]?.scale || 'shangA'];
        const start = clamp((opt.lv || 2) - 2, 0, 2);
        for (let i = 0; i < 4; i++) bell(t + i * 0.045, sc[(start + i) % 5] * 4, sfx, 0.16, [1, 2], 0.18);
        duck(bgmDuck, -2, 0.02, 0.18, 0.15);
      } else if (id === 'SFX_ORB_MAX') { for (let i = 0; i < 6; i++) bell(t + i * 0.04, 880 * 2 ** (i / 5), sfx, 0.16, [1, 2], 0.2); }
      else if (id === 'SFX_ORB_DROP') { osc(t, 'sine', 880, 0.08, 0.1, sfx); osc(t + 0.06, 'sine', 660, 0.1, 0.1, sfx); }
      else if (id === 'SFX_ORB_RECOVER') { osc(t, 'sine', 660, 0.08, 0.12, sfx); osc(t + 0.06, 'sine', 880, 0.1, 0.12, sfx); api.emit('SFX_ORB_PICKUP', opt); }
      else if (id === 'SFX_PLAYER_HIT' && canPlay(id, 250, 1)) {
        osc(t, 'square', 740, 0.08, 0.16, sfx); osc(t + 0.08, 'square', 554, 0.12, 0.16, sfx);
        osc(t, 'sine', 160, 0.18, 0.36, sfx, -100); noise(t, 0.06, 0.12, 'bandpass', 800, 1, sfx);
        duck(bgmDuck, -4, 0.03, 0.35, 0.25); lastHitAlarm = performance.now();
      } else if (id === 'SFX_PLAYER_SHIELD_TIANPENG') { noise(t, 0.2, 0.24, 'bandpass', 1200, 1, sfx); osc(t, 'sine', 70, 0.3, 0.28, sfx); osc(t + 0.1, 'sine', 300, 0.25, 0.16, sfx, 300); }
      else if (id === 'SFX_PLAYER_DEATH') { gong(t, sfx, 0.4, 130); osc(t, 'sine', 50, 1.2, 0.2, sfx); }
      else if (id === 'SFX_WARN_LANTERN') { osc(t, 'sine', 1200, 0.09, 0.16, sfx); osc(t + 0.23, 'sine', 1500, 0.09, 0.16, sfx); osc(t + 0.46, 'sine', 1900, 0.09, 0.16, sfx); osc(t + 0.58, 'sine', 2400, 0.12, 0.1, sfx); }
      else if (id === 'SFX_WARN_FURNACE_LASER') { osc(t, 'sawtooth', 300, opt.dur || 1.0, 0.15, sfx, 1100); }
      else if (id === 'SFX_WARN_BOSS_CHARGE') { osc(t, 'sawtooth', 80, 0.8, 0.2, sfx); drum(t, sfx, true, 0.16); drum(t + 0.4, sfx, true, 0.16); }
      else if (id === 'SFX_WARN_BOSS_ARC') { osc(t, 'sine', 420, 0.12, 0.16, sfx); osc(t + 0.28, 'sine', 520, 0.12, 0.16, sfx); osc(t + 0.58, 'sine', 760, 0.12, 0.14, sfx, 180); }
      else if (id === 'SFX_WARN_BOSS_FAN') { osc(t, 'sawtooth', 90, 0.35, 0.18, sfx, -20); osc(t + 0.18, 'sine', 1480, 0.16, 0.12, sfx); osc(t + 0.4, 'sine', 980, 0.22, 0.12, sfx); }
      else if (id === 'SFX_WARN_BOSS_SPIRAL') { noise(t, 0.8, 0.12, 'bandpass', 700, 0.8, sfx); osc(t, 'sine', 240, 0.8, 0.12, sfx, 420); }
      else if (id === 'SFX_WARN_BOSS_BREATH') { noise(t, 0.9, 0.16, 'lowpass', 280, 0.7, sfx); osc(t, 'sine', 70, 0.9, 0.14, sfx, 40); }
      else if (id === 'SFX_WARN_BOSS_RING') { osc(t, 'sawtooth', 180, 0.8, 0.16, sfx, 90); noise(t + 0.2, 0.4, 0.12, 'bandpass', 1400, 1, sfx); }
      else if (id === 'SFX_BOSS_STAGGER') { osc(t, 'sine', 70, 0.35, 0.22, sfx, -20); noise(t, 0.25, 0.14, 'lowpass', 500, 0.7, sfx); }
      else if (id === 'SFX_BOSS_LASER_FIRE') { osc(t, 'sawtooth', 220, 0.28, 0.18, sfx, 160); }
      else if (id === 'SFX_BOSS_P3_BREATH') { noise(t, 1.4, 0.22, 'lowpass', 400, 0.7, sfx); osc(t, 'sawtooth', 55, 1.2, 0.2, sfx, -10); }
      else if (id === 'SFX_WARN_BOSS_LASER') { osc(t, 'sine', 1600, 1.0, 0.12, sfx); osc(t, 'sine', 1640, 1.0, 0.12, sfx); }
      else if (id === 'SFX_WARN_LAVA_PILLAR') { noise(t, 1.0, 0.16, 'lowpass', 200, 0.7, sfx); for (let i = 0; i < 4; i++) osc(t + i * 0.25, 'sine', 60, 0.12, 0.08 + i * 0.03, sfx); }
      else if (id === 'SFX_LAVA_PILLAR_ERUPT') { noise(t, 0.6, 0.28, 'lowpass', 600, 0.7, sfx); osc(t, 'sine', 70, 0.4, 0.3, sfx, -35); }
      else if (id === 'SFX_WARN_METEOR') { noise(t, 0.8, 0.14, 'bandpass', 1800, 1, sfx); }
      else if (id === 'SFX_BOSS_INTRO_ROAR') { osc(t, 'sawtooth', 70, 1.6, 0.28, sfx, -15); gong(t, sfx, 0.22, 110); duck(bgmDuck, -5, 0.05, 1.6, 0.3); }
      else if (id === 'SFX_BOSS_TRANSFORM_P2') {
        osc(t, 'sawtooth', 62, 0.9, 0.3, sfx, -8);
        for (let i = 0; i < 12; i++) noise(t + 0.35 + i * 0.04, 0.02, 0.16, 'highpass', 1800, 0.7, sfx);
        for (let i = 0; i < 6; i++) noise(t + 0.9 + i * 0.08, 0.08, 0.12, 'bandpass', 800, 1, pan(sfx, -0.7 + i * 0.28));
        osc(t + 1.5, 'sine', 200, 0.3, 0.2, sfx, 320);
        duck(bgmDuck, -5, 0.05, 1.8, 0.3);
      } else if (id === 'SFX_BOSS_TRANSFORM_P3') {
        osc(t, 'sine', 40, 0.5, 0.3, sfx); osc(t + 0.5, 'sawtooth', 48, 0.8, 0.32, sfx, -6);
        noise(t + 1.3, 0.6, 0.18, 'lowpass', 500, 0.7, sfx); bell(t + 1.3, 73.42, sfx, 0.12);
        osc(t + 1.9, 'sine', 1800, 0.12, 0.12, sfx);
        duck(bgmDuck, -5, 0.05, 2.2, 0.3);
      } else if (id === 'SFX_BOSS_KILL') {
        sweep(bgmFilter, 1200, 0.6, 0.25); sweep(sfxFilter, 1200, 0.6, 0.25);
        osc(t + 0.6, 'sine', 80, 0.8, 0.4, sfx, -50); noise(t + 0.6, 1.2, 0.3, 'lowpass', 1200, 0.7, sfx); gong(t + 0.6, sfx, 0.3, 120);
      } else if (id === 'SFX_BOMB_CLEAR') { for (let i = 0; i < 12; i++) osc(t + Math.random() * 0.35, 'sine', 2800 + Math.random() * 2800, 0.03, 0.06, sfx); }
      else if (id.startsWith('SFX_BOMB_')) {
        duck(bgmDuck, -8, 0.06, 2.5, 0.4); duck(ambDuck, -6, 0.06, 2.5, 0.4);
        gong(t, sfx, 0.28, 120);
        if (id === 'SFX_BOMB_WUKONG') { for (let w = 0; w < 6; w++) for (let i = 0; i < 6; i++) pluck(t + 0.1 + w * 0.25 + i * 0.02, 280 + Math.random() * 140, 0.16, 0.1, pan(sfx, (i % 2 ? 1 : -1) * 0.5), 0.96, 4000); }
        else if (id === 'SFX_BOMB_BAJIE') { osc(t, 'sine', 70, 0.4, 0.36, sfx, -38); noise(t + 0.2, 2.0, 0.16, 'lowpass', 900, 0.7, sfx); for (let i = 0; i < 9; i++) noise(t + 0.3 + i * 0.2, 0.08, 0.16, 'highpass', 2500, 0.7, sfx); }
        else if (id === 'SFX_BOMB_SHASENG') { for (let i = 0; i < 9; i++) bell(t + i * 0.04, 293.66 * 2 ** (i / 9), sfx, 0.1, [1, 2], 0.3); for (let i = 0; i < 16; i++) noise(t + 0.4 + i * 0.055, 0.04, 0.08, 'highpass', 2400, 0.7, sfx); }
        else { osc(t, 'sawtooth', 180, 0.9, 0.22, sfx, 80); noise(t + 0.3, 1.8, 0.14, 'bandpass', 700, 0.8, sfx); }
      } else if (id === 'UI_HOVER') { osc(t, 'sine', 1318.51, 0.07, 0.08, ui); }
      else if (id === 'UI_CONFIRM') { bell(t, 659.25, ui, 0.16, [1, 2], 0.18); bell(t + 0.055, 987.77, ui, 0.14, [1, 2], 0.18); }
      else if (id === 'UI_CANCEL') { bell(t, 987.77, ui, 0.13, [1, 2], 0.16); bell(t + 0.055, 659.25, ui, 0.12, [1, 2], 0.16); }
      else if (id === 'UI_CHAR_SWITCH') { pluck(t, 440, 0.22, 0.14, ui, 0.96, 4500); }
      else if (id === 'UI_PAUSE_OPEN') { osc(t, 'sine', 520, 0.12, 0.1, ui, -130); duck(bgmDuck, -10, 0.05, 30, 0.2); duck(ambDuck, -10, 0.05, 30, 0.2); sweep(bgmFilter, 2500, 30, 0.2); }
      else if (id === 'UI_PAUSE_CLOSE') { osc(t, 'sine', 390, 0.12, 0.1, ui, 130); duck(bgmDuck, 0, 0.01, 0.01, 0.2); bgmFilter.frequency.setTargetAtTime(20000, t, 0.05); }
      else if (id === 'UI_ERROR') { osc(t, 'square', 180, 0.06, 0.1, ui); osc(t + 0.07, 'square', 180, 0.06, 0.1, ui); }
    },
    update(dt) {
      if (!started || !ctx) return;
      if (charge) {
        const held = ctx.currentTime - charge.t0;
        charge.lp.frequency.setTargetAtTime(400 + Math.min(1, held / 1.1) * 2000, ctx.currentTime, 0.05);
        if (held >= 0.45 && charge.lv < 1) { charge.lv = 1; charge.o.frequency.setTargetAtTime(146.83, ctx.currentTime, 0.02); api.emit('SFX_CHARGE_LV1'); }
        if (held >= 1.1 && charge.lv < 2) { charge.lv = 2; charge.o.frequency.setTargetAtTime(220, ctx.currentTime, 0.02); charge.g.gain.setTargetAtTime(0.22, ctx.currentTime, 0.03); api.emit('SFX_CHARGE_LV2'); }
      }
      if (ambOn) {
        crackleT -= dt; thunderT -= dt;
        if (crackleT <= 0) { crackleT = 0.08 + Math.random() * 0.32; if (ctx) noise(ctx.currentTime, 0.012, 0.04, 'highpass', 3000, 0.7, ambGain); }
        if (thunderT <= 0) { thunderT = (music === 'BOSS_P2' || music === 'BOSS_P3') ? 6 + Math.random() * 4 : 12 + Math.random() * 8; noise(ctx.currentTime, 1.5, 0.1, 'lowpass', 180, 0.7, ambGain); }
      }
    },
    startAmbient() { if (started) startAmb(); },
    stopCombatLoops() { if (charge) { charge.stop(); charge = null; } },
    reset() {
      stopLoops();
      pending = null; step = 0; nextBar = 0; grazeN = 0; grazeT = 0;
      if (ctx) {
        const t = ctx.currentTime;
        bgmDuck.gain.cancelScheduledValues(t); bgmDuck.gain.setValueAtTime(1, t);
        ambDuck.gain.cancelScheduledValues(t); ambDuck.gain.setValueAtTime(1, t);
        bgmFilter.frequency.cancelScheduledValues(t); bgmFilter.frequency.setValueAtTime(20000, t);
        sfxFilter.frequency.cancelScheduledValues(t); sfxFilter.frequency.setValueAtTime(20000, t);
      }
    },
  };

  function legacy(name) {
    return ({
      shot: 'SFX_SHOT_WUKONG', charge: 'SFX_CHARGE_LOOP', chargeRel: 'SFX_CHARGE_RELEASE_WUKONG',
      melee: 'SFX_MELEE_WUKONG', bomb: 'SFX_BOMB_WUKONG', hit: 'SFX_ENEMY_HIT', hurt: 'SFX_PLAYER_HIT',
      graze: 'SFX_GRAZE', coin: 'SFX_ORB_PICKUP', power: 'SFX_ORB_PICKUP', break: 'SFX_BOSS_ARMOR_BREAK_L',
      ui: 'UI_CONFIRM', boom: 'SFX_BOSS_INTRO_ROAR',
    })[name] || name;
  }

  return api;
}
