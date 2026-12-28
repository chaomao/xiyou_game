import css from './ui.css';
import { SVG } from './svg-pack.js';
import { HEROES } from '../actor/heroes.js';
import { rankOf, SCORE } from '../game/stage1-balance.config.js';

const $ = (p, c, h = '') => { const e = document.createElement('div'); e.className = c; e.innerHTML = h; p.append(e); return e; };
const pad2 = n => String(Math.max(0, n | 0)).padStart(2, '0');
const pad9 = n => String(Math.max(0, n | 0)).padStart(9, '0');

const THEME = { wukong: '#FFB703', bajie: '#A855F7', wujing: '#2DD4BF', longma: '#38BDF8' };
const PORTRAIT = {
  wukong: './assets/portraits/portrait-wukong.png',
  bajie: './assets/portraits/portrait-bajie.png',
  wujing: './assets/portraits/portrait-shaseng.png',
  longma: './assets/portraits/portrait-bailongma.png',
};
const portraitUrl = id => PORTRAIT[id] || PORTRAIT.wukong;
const SEAL = { wukong: '齐天', bajie: '天蓬', wujing: '卷帘', longma: '玉龙' };
const CUT = {
  wukong: { words: '大闹天宫', seal: '齐天', sub: '万棒齐发', color: '#FFB703' },
  bajie: { words: '天河倒灌', seal: '天蓬', sub: '三十六变', color: '#A855F7' },
  wujing: { words: '弱水三千', seal: '卷帘', sub: '九珠锁魔阵', color: '#2DD4BF' },
  longma: { words: '真龙现世', seal: '玉龙', sub: '西海覆天', color: '#38BDF8' },
};
const RADAR = {
  wukong: [5.0, 3.5, 3.5, 3.0],
  bajie: [2.5, 5.0, 5.0, 2.0],
  wujing: [3.5, 4.5, 2.5, 2.5],
  longma: [4.5, 3.0, 3.0, 5.0],
};
const SKILLS = {
  wukong: [
    ['普攻', '金箍连射', '11 发/秒 · 单发 18'],
    ['使魔', '毫毛分身 ×2', '追踪金针'],
    ['近战', '如意横扫', '180° · 140 伤 · 削弹'],
    ['蓄力', '法天象地', 'Lv1 320 / Lv2 680'],
    ['保险', '大闹天宫', '万棒齐发 · 1800'],
  ],
  bajie: [
    ['普攻', '钯风散射', '6.5 发/秒 · 单发 34 · 溅射'],
    ['使魔', '天河水雷 ×2', '爆裂雷球'],
    ['近战', '倒打一钯', '190 伤 · 破甲'],
    ['蓄力', '天蓬裂地斩', 'Lv1 380 / Lv2 780'],
    ['保险', '三十六变', '天河倒灌 · 2100'],
  ],
  wujing: [
    ['普攻', '流沙贯通弹', '9 发/秒 · 集中穿透'],
    ['使魔', '九星念珠阵', '青色细激光 · 护盾'],
    ['近战', '月牙旋风', '360° · 155 伤 · 清弹'],
    ['蓄力', '流沙聚能炮', 'Lv1 360 / Lv2 740'],
    ['保险', '弱水三千', '九珠锁魔阵 · 1950'],
  ],
  longma: [
    ['普攻', '玉龙剑雨', '10 发/秒 · 自动锁定'],
    ['使魔', '双龙戏珠', '2 条水龙'],
    ['近战', '龙尾剑弧', '突进 6m · 135 伤'],
    ['蓄力', '西海万剑归宗', '锁定至多 8 目标'],
    ['保险', '真龙现世', '西海覆天 · 1850'],
  ],
};
const TITLE_MENU = ['启程 · 火焰山', '选择角色', '设置', '制作人员'];
const PAUSE_MENU = ['继续', '重新开始', '设置', '返回标题'];
const RESULT_MENU = ['再战一次', '更换角色', '返回标题'];

export function createUi() {
  const root = document.getElementById('ui');
  const style = document.createElement('style'); style.textContent = css; document.head.append(style);
  root.innerHTML = '';
  const fx = document.getElementById('inkfx');
  const fxc = fx.getContext('2d');

  const title = $(root, 'screen on', `
    <div class="title-art"></div>
    <div class="title-ornament" id="titleOrnament"></div>
    <div class="brand"><h1><span class="ink">西游之刃</span><span class="gold-text">西游之刃</span></h1>
      <div class="sub">XIYOU BLADE · 火焰山 · 熔岩云海</div></div>
    <div class="menu" id="titleMenu"></div>
    <div class="ver">v0.1 Demo</div>
    <div class="hint" id="titleHint">按 Enter / A 开始</div>`);
  title.className = 'screen on';
  title.querySelector('#titleOrnament').innerHTML = SVG.title;
  const titleMenu = title.querySelector('#titleMenu');
  TITLE_MENU.forEach((t, i) => { const b = document.createElement('button'); b.className = 'menu-btn' + (i === 0 ? ' on' : ''); b.textContent = t; b.dataset.i = i; titleMenu.append(b); });

  const select = $(root, 'screen', `
    <div class="select-wrap">
      <div class="sel-panel ink-panel">
        <div class="sel-name"><h2 class="gold-text" id="selName"></h2><div class="name-seal" id="selSeal"></div></div>
        <div class="sel-title" id="selTitle"></div>
        <div class="radar-row"><canvas id="radar" width="280" height="280"></canvas>
          <div class="stats">
            <div class="stat"><div class="k">移速</div><div class="v num" id="spdV"></div><div class="meter"><i id="spdM"></i></div></div>
            <div class="stat"><div class="k">闪避位移</div><div class="v num" id="dgV"></div><div class="meter"><i id="dgM"></i></div></div>
          </div>
        </div>
        <div class="skills" id="skills"></div>
      </div>
      <div class="scroll" id="scroll"></div>
      <div class="sel-hint" id="selHint"></div>
    </div>`);
  select.className = 'screen';
  const scroll = select.querySelector('#scroll');
  HEROES.forEach((h, i) => {
    const s = document.createElement('div'); s.className = 'slot'; s.dataset.i = i;
    s.innerHTML = `<div class="face" style="background-image:url('${portraitUrl(h.id)}')"></div><div class="nm">${h.name}</div>`;
    scroll.append(s);
  });

  const hud = $(root, 'screen', `
    <div class="hud">
      <div class="hud-tl ink-panel">
        <div class="portrait" id="portrait"></div>
        <div class="hud-id"><span class="nm gold-text" id="hudName">孙悟空</span><span class="tt" id="hudTitle">齐天大圣</span>
          <div class="row"><span class="lab">残机</span><span id="lives"></span></div>
          <div class="row"><span class="lab">元神</span><span id="lamps"></span></div>
          <div class="row"><span class="lab">保险</span><span id="bombs"></span></div>
          <div class="row"><span class="lab">火力</span><span class="num" id="lv">Lv1</span><span id="power"></span></div>
        </div>
      </div>
      <div class="hud-tr ink-panel">
        <div class="lab">总分</div><div class="score gold-text num" id="score">000000000</div>
        <div class="hi num" id="hiscore">最高 000000000</div>
        <div class="combo-row"><span class="hud-icon hud-mini" id="comboIcon"></span><div class="combo num" id="comboMul">COMBO ×1.0</div></div>
        <div class="graze-row"><span class="hud-icon hud-mini" id="grazeIcon"></span><div class="graze num" id="graze">擦弹 000</div></div>
      <div class="meter" id="chargeMeter"><i id="chargeMeterFill"></i><span>蓄力槽</span></div>
      </div>
      <div class="stagebar" id="stagebar"><i id="stageFill"></i></div>
      <div class="bossbar" id="bossbar">
        <div class="nmrow"><div class="bn gold-text">平天大圣 · 牛魔王</div><div class="ph" id="bossPhase">大力王战身</div></div>
        <div class="hp"><i class="lag" id="hpLag"></i><i class="fill" id="hpFill"></i>
          <b class="tick" style="left:65%"><span>贰</span></b>
          <b class="tick" style="left:30%"><span>叁</span></b>
          <i class="shoulder l" id="shL"></i><i class="shoulder r" id="shR"></i>
        </div>
      </div>
      <svg class="charge-arc" id="chargeArc" viewBox="0 0 112 72">
        <path d="M12 18 A44 44 0 0 0 100 18" fill="none" stroke="rgba(217,161,59,.35)" stroke-width="5"/>
        <path id="chargePath" d="M12 18 A44 44 0 0 0 100 18" fill="none" stroke="#FFE066" stroke-width="5" stroke-linecap="round" stroke-dasharray="140" stroke-dashoffset="140"/>
        <circle cx="48" cy="58" r="2.2" fill="#D9A13B"/>
      </svg>
      <div class="keys ink-panel" id="keys"></div>
      <div class="clock num" id="clock">00:00</div>
      <div class="banner gold-text" id="banner"></div>
      <div class="popup" id="popup"></div>
      <div class="edge-hit" id="edgeHit"></div>
      <div class="lowlife" id="lowlife"></div>
    </div>`);
  hud.className = 'screen';

  const cutin = $(root, 'cutin', `
    <div class="ult-cutin" id="ultScroll"></div>
    <div class="cutin-face" id="cutFace"></div>
    <div class="cutin-words" id="cutWords"><span class="ink" id="cutInk"></span><span id="cutMain"></span></div>
    <div class="cutin-seal" id="cutSeal"></div>
    <div class="cutin-sub" id="cutSub"></div>`);
  cutin.querySelector('#ultScroll').innerHTML = SVG.scroll;
  const phase = $(root, 'phase-card', `<div class="tx gold-text" id="phaseTx"></div>`);
  const boxT = $(root, 'letterbox top');
  const boxB = $(root, 'letterbox bot');

  const pause = $(root, 'pause', `<div class="scroll-panel"><h3 class="gold-text">歇刃</h3><div class="menu" id="pauseMenu" style="position:relative;left:0;top:0"></div><p id="pauseHint" style="color:#B8A88A"></p></div>`);
  pause.className = 'pause';
  PAUSE_MENU.forEach((t, i) => { const b = document.createElement('button'); b.className = 'menu-btn' + (i ? '' : ' on'); b.textContent = t; pause.querySelector('#pauseMenu').append(b); });

  const settings = $(root, 'settings', `<div class="scroll-panel"><h3 class="gold-text">设置</h3>
    <div class="mix" id="mix">
      <label>主音量 <input data-k="master" type="range" min="0" max="100" value="90"><span></span></label>
      <label>配乐 <input data-k="bgm" type="range" min="0" max="100" value="62"><span></span></label>
      <label>音效 <input data-k="sfx" type="range" min="0" max="100" value="85"><span></span></label>
      <label>界面 <input data-k="ui" type="range" min="0" max="100" value="70"><span></span></label>
      <label>环境 <input data-k="ambient" type="range" min="0" max="100" value="38"><span></span></label>
      <label>静音 <input class="toggle" data-k="muted" type="checkbox"><span></span></label>
      <label>画质 <button type="button" class="menu-btn" id="qualityBtn">高</button></label>
    </div>
    <div class="menu" style="position:relative;left:0;top:12px"><button class="menu-btn on">返回</button></div>
  </div>`);
  settings.className = 'settings';

  const credits = $(root, 'credits', `<div class="scroll-panel"><h3 class="gold-text">制作人员</h3>
    <p>西游之刃 · 火焰山标杆关</p>
    <p>全三D自由飞行 · 战国之刃街机内核</p>
    <p>本地离线字体 · 水墨鎏金界面</p>
    <div class="menu" style="position:relative;left:0;top:18px"><button class="menu-btn on">返回</button></div>
  </div>`);
  credits.className = 'credits';

  const end = $(root, 'end', `
    <div class="result-seal" id="resultSeal"><div class="seal-art" id="sealArt"></div><div class="letter" id="rankLetter">S</div><div class="rankname" id="rankName">齐天</div></div>
    <div class="result-scroll" id="resultScroll"></div>
    <div class="result-actions" id="resultActions"></div>`);
  end.className = 'end';
  RESULT_MENU.forEach((t, i) => { const b = document.createElement('button'); b.textContent = t; if (!i) b.className = 'on'; end.querySelector('#resultActions').append(b); });

  const radar = select.querySelector('#radar');
  const rctx = radar.getContext('2d');
  let radarNow = RADAR.wukong.slice();
  let radarTo = RADAR.wukong.slice();

  const drawRadar = (vals, color) => {
    const w = radar.width, h = radar.height, cx = w / 2, cy = h / 2, R = 108;
    rctx.clearRect(0, 0, w, h);
    rctx.strokeStyle = 'rgba(217,161,59,.35)';
    for (let k = 1; k <= 5; k++) {
      rctx.beginPath();
      for (let i = 0; i < 4; i++) {
        const a = -Math.PI / 2 + i * Math.PI / 2;
        const x = cx + Math.cos(a) * R * k / 5, y = cy + Math.sin(a) * R * k / 5;
        i ? rctx.lineTo(x, y) : rctx.moveTo(x, y);
      }
      rctx.closePath(); rctx.stroke();
    }
    const labels = ['速度', '火力', '范围', '追踪'];
    rctx.fillStyle = '#F3E6C4'; rctx.font = '16px "Noto Sans SC", sans-serif'; rctx.textAlign = 'center';
    labels.forEach((lb, i) => {
      const a = -Math.PI / 2 + i * Math.PI / 2;
      rctx.fillText(lb, cx + Math.cos(a) * (R + 18), cy + Math.sin(a) * (R + 18) + 4);
    });
    rctx.beginPath();
    vals.forEach((v, i) => {
      const a = -Math.PI / 2 + i * Math.PI / 2;
      const x = cx + Math.cos(a) * R * v / 5, y = cy + Math.sin(a) * R * v / 5;
      i ? rctx.lineTo(x, y) : rctx.moveTo(x, y);
    });
    rctx.closePath();
    rctx.fillStyle = color + '59'; rctx.fill();
    rctx.strokeStyle = color; rctx.lineWidth = 2; rctx.stroke();
  };

  let iconSeq = 0;
  const stamp = (svg) => {
    const n = ++iconSeq;
    return svg.replace(/\sid="([^"]+)"/g, ` id="$1-${n}"`).replace(/url\(#([^)]+)\)/g, `url(#$1-${n})`);
  };
  const marks = (el, n, max, kind, spent) => {
    const key = `${kind}:${n}:${max}:${spent || ''}`;
    if (el.dataset.key === key) return;
    el.dataset.key = key;
    const art = { jade: SVG.life, lamp: SVG.lotus, talis: SVG.bomb, orb: SVG.power }[kind];
    el.innerHTML = Array.from({ length: max }, (_, i) => {
      const on = i < n;
      const state = on ? 'is-active' : spent === 'dim' ? 'is-dimmed' : 'is-empty';
      const low = kind === 'jade' && n === 1 && i === 0 ? ' low' : '';
      return `<i class="hud-icon ${state}${low}">${stamp(art)}</i>`;
    }).join('');
  };

  let callT = 0, phaseT = 0, cutT = -1, cutMirror = false, scoreShow = 0, hpLag = 1, bannerT = 0;
  let hi = +(localStorage.getItem('xiyou-hi') || 0);
  const particles = Array.from({ length: 48 }, () => ({ x: 0, y: 0, vx: 0, vy: 0, life: 0, c: '#FFE066' }));

  const api = {
    hero: 0,
    titleIndex: 0,
    pauseIndex: 0,
    resultIndex: 0,
    cutinActive: false,
    show(name) {
      title.classList.toggle('on', name === 'title');
      select.classList.toggle('on', name === 'select');
      hud.classList.toggle('on', name === 'play' || name === 'pause');
      pause.classList.toggle('on', name === 'pause');
      end.classList.toggle('on', name === 'win' || name === 'fail');
      end.classList.toggle('fail', name === 'fail');
      if (name !== 'settings') settings.classList.remove('on');
      if (name !== 'credits') credits.classList.remove('on');
    },
    overlay(name) {
      settings.classList.toggle('on', name === 'settings');
      credits.classList.toggle('on', name === 'credits');
    },
    setTitle(i) {
      api.titleIndex = i;
      [...titleMenu.children].forEach((b, k) => b.classList.toggle('on', k === i));
    },
    setPause(i) {
      api.pauseIndex = i;
      [...pause.querySelectorAll('.menu-btn')].forEach((b, k) => b.classList.toggle('on', k === i));
    },
    setResult(i) {
      api.resultIndex = i;
      [...end.querySelectorAll('button')].forEach((b, k) => b.classList.toggle('on', k === i));
    },
    setHero(i) {
      api.hero = i;
      const h = HEROES[i];
      select.querySelector('#selName').textContent = h.name;
      select.querySelector('#selSeal').textContent = SEAL[h.id];
      select.querySelector('#selTitle').textContent = `${h.title} · ${h.role}`;
      select.querySelector('#selTitle').style.color = THEME[h.id];
      select.querySelector('#spdV').textContent = `${h.speed} m/s`;
      select.querySelector('#dgV').textContent = `${h.dodge} m`;
      select.querySelector('#spdM').style.width = `${h.speed / 38 * 100}%`;
      select.querySelector('#dgM').style.width = `${h.dodge / 15 * 100}%`;
      select.querySelector('#skills').innerHTML = SKILLS[h.id].map(r => `<div class="skill"><div class="ico hud-skill is-ready">${stamp(SVG.skill[h.id] || SVG.skill.wukong)}</div><div><div class="tag">${r[0]}</div><div class="nm">${r[1]}</div></div><div class="kv">${r[2]}</div></div>`).join('');
      [...scroll.children].forEach((s, k) => s.classList.toggle('on', k === i));
      radarTo = RADAR[h.id].slice();
      document.getElementById('portrait').style.backgroundImage = `url('${portraitUrl(h.id)}')`;
      document.getElementById('portrait').style.boxShadow = `inset 0 0 0 2px ${THEME[h.id]}`;
      document.getElementById('hudName').textContent = h.name;
      document.getElementById('hudTitle').textContent = h.title;
    },
    call(text, sec = 1.6) {
      const el = document.getElementById('banner');
      el.textContent = text; el.style.opacity = 1; bannerT = sec;
    },
    phase(text, sec = 1.6) {
      document.getElementById('phaseTx').textContent = text;
      phase.style.opacity = 0.72; phaseT = Math.min(sec, 1.15);
    },
    warn() { /* 预警只走 3D 场景层 */ },
    cutin(heroId, heroScreenX = 960) {
      const c = CUT[heroId] || CUT.wukong;
      cutMirror = heroScreenX < 560;
      cutin.classList.add('on');
      cutin.style.opacity = 0.88;
      cutin.style.setProperty('--hero-accent', THEME[heroId] || THEME.wukong);
      document.getElementById('ultScroll').classList.toggle('mirror', cutMirror);
      document.getElementById('cutInk').textContent = c.words;
      document.getElementById('cutMain').textContent = c.words;
      document.getElementById('cutMain').style.color = c.color;
      document.getElementById('cutSeal').textContent = c.seal;
      document.getElementById('cutSub').textContent = c.sub;
      const words = document.getElementById('cutWords');
      words.style.left = cutMirror ? 'calc(1620 * var(--u))' : 'calc(300 * var(--u))';
      words.style.transform = `translate(-50%,-50%) rotate(${cutMirror ? -8 : 8}deg)`;
      const face = document.getElementById('cutFace');
      face.style.backgroundImage = `url('${portraitUrl(heroId)}')`;
      face.style.top = 'calc(148 * var(--u))';
      face.style.left = cutMirror ? 'auto' : 'calc(176 * var(--u))';
      face.style.right = cutMirror ? 'calc(176 * var(--u))' : 'auto';
      face.style.transform = cutMirror ? 'rotate(-8deg)' : 'rotate(8deg)';
      document.getElementById('cutSeal').style.left = cutMirror ? 'calc(1648 * var(--u))' : 'calc(196 * var(--u))';
      document.getElementById('cutSeal').style.top = 'calc(748 * var(--u))';
      document.getElementById('cutSub').style.left = cutMirror ? 'auto' : 'calc(180 * var(--u))';
      document.getElementById('cutSub').style.right = cutMirror ? 'calc(180 * var(--u))' : 'auto';
      boxT.classList.add('on'); boxB.classList.add('on');
      cutT = 0; api.cutinActive = true;
      for (const p of particles) {
        p.life = 0.4 + Math.random() * 0.3;
        p.x = cutMirror ? innerWidth - 80 - Math.random() * 280 : 80 + Math.random() * 280;
        p.y = innerHeight * (0.35 + Math.random() * 0.4);
        p.vx = (Math.random() - 0.5) * 30; p.vy = -40 - Math.random() * 50;
        p.c = c.color;
      }
    },
    hitFlash() {
      const el = document.getElementById('edgeHit');
      el.classList.add('on');
      setTimeout(() => el.classList.remove('on'), 300);
    },
    hud(s) {
      marks(document.getElementById('lives'), s.lives, 3, 'jade', true);
      marks(document.getElementById('lamps'), Math.max(0, s.power - 1), 3, 'lamp');
      marks(document.getElementById('bombs'), s.bombs, 5, 'talis', 'dim');
      marks(document.getElementById('power'), s.power, 4, 'orb');
      document.getElementById('lv').textContent = 'Lv' + s.power;
      scoreShow += (s.score - scoreShow) * 0.18;
      if (Math.abs(s.score - scoreShow) < 1) scoreShow = s.score;
      document.getElementById('score').textContent = pad9(scoreShow);
      if (s.score > hi) { hi = s.score; localStorage.setItem('xiyou-hi', String(hi)); }
      document.getElementById('hiscore').textContent = '最高 ' + pad9(hi);
      const comboEl = document.getElementById('comboMul');
      const mul = s.comboMul || 1;
      comboEl.textContent = 'COMBO ×' + mul.toFixed(1);
      if (mul > (comboEl.dataset.mul || 1)) {
        comboEl.classList.remove('pop');
        void comboEl.offsetWidth;
        comboEl.classList.add('pop');
      }
      comboEl.dataset.mul = String(mul);
      const meter = document.getElementById('chargeMeterFill');
      if (meter) meter.style.width = `${Math.max(0, Math.min(100, s.chargeMeter || 0))}%`;
      document.getElementById('graze').textContent = '擦弹 ' + String(s.graze || 0).padStart(3, '0');
      const st = Math.min(1, (s.stageT || 0) / 270);
      document.getElementById('stageFill').style.width = `${st * 100}%`;
      document.getElementById('stagebar').style.display = s.boss ? 'none' : 'block';
      const mm = Math.floor((s.stageT || 0) / 60), ss = Math.floor((s.stageT || 0) % 60);
      document.getElementById('clock').textContent = `${pad2(mm)}:${pad2(ss)}`;
      document.getElementById('lowlife').classList.toggle('on', s.lives === 1);
      const arc = document.getElementById('chargeArc');
      const path = document.getElementById('chargePath');
      const ch = s.chargeT || 0;
      const fill = Math.max(0, Math.min(1, ch / 1.1));
      path.style.strokeDashoffset = String(140 * (1 - fill));
      path.style.stroke = ch >= 1.1 ? '#FFF8E0' : ch >= 0.45 ? '#FFE066' : '#D9A13B';
      arc.style.opacity = ch > 0.02 ? (ch >= 0.45 ? 0.9 : 0.55) : 0;
      let ax = 32, ay = innerHeight - 160;
      if (s.hx != null && s.hy < innerHeight - 120) { ax = s.hx - 56; ay = s.hy + 56; }
      arc.style.left = ax + 'px'; arc.style.top = ay + 'px';
      const bb = document.getElementById('bossbar');
      bb.classList.toggle('on', !!s.boss);
      if (s.boss) {
        const r = Math.max(0, s.boss.hp / s.boss.max);
        hpLag += (r - hpLag) * 0.08;
        document.getElementById('hpFill').style.width = `${r * 100}%`;
        document.getElementById('hpLag').style.width = `${Math.max(r, hpLag) * 100}%`;
        document.getElementById('bossPhase').textContent = s.boss.phase === 3 ? '太古白牛真身' : s.boss.phase === 2 ? '烈焰魔尊' : '大力王战身';
        const showSh = s.boss.phase === 1;
        document.getElementById('shL').style.display = showSh ? 'block' : 'none';
        document.getElementById('shR').style.display = showSh ? 'block' : 'none';
        document.getElementById('shL').classList.toggle('broken', !!s.boss.shL);
        document.getElementById('shR').classList.toggle('broken', !!s.boss.shR);
      }
      const keys = document.getElementById('keys');
      keys.innerHTML = s.pad
        ? '<span><b>RT</b> 普攻/蓄力</span><span><b>RB</b> 近战</span><span><b>LB</b> 闪避</span><span><b>LT / X</b> 保险</span>'
        : '<span><b>左键</b> 普攻/蓄力</span><span><b>右键</b> 近战</span><span><b>Shift / Space</b> 闪避</span><span><b>Q / X</b> 保险</span>';
      keys.style.opacity = (s.stageT || 0) > 8 ? 0.35 : 1;
    },
    end(win, stats) {
      const score = stats.score | 0;
      const armor = stats.armor | 0;
      const letter = rankOf(score, win);
      const rank = letter === 'FAIL' ? '败' : letter;
      const names = { S: '齐天', A: '降魔', B: '取经', C: '渡劫', 败: '败' };
      document.getElementById('rankLetter').textContent = rank;
      document.getElementById('rankName').textContent = stats.flawless && rank === 'S' ? '无伤' : names[rank];
      const seal = document.getElementById('resultSeal');
      const art = document.getElementById('sealArt');
      art.innerHTML = SVG[rank] || '';
      seal.classList.toggle('plain', !SVG[rank]);
      seal.classList.remove('drop');
      void seal.offsetWidth;
      seal.classList.add('drop');
      const lines = win ? [
        ['关卡', '火焰山 · 熔岩云海'],
        ['总分', pad9(score)],
        ['最高连击倍率', '×' + (stats.comboMul || 1).toFixed(1)],
        ['擦弹总数', String(stats.graze || 0)],
        ['破甲数', `${armor} × 10000`],
        ['剩余残机 / 保险', `${stats.lives} / ${stats.bombs}`],
        ['通关用时', `${pad2(Math.floor((stats.time || 0) / 60))}:${pad2(Math.floor((stats.time || 0) % 60))}`],
        ['最终评级', rank],
      ] : [
        ['关卡', '火焰山 · 熔岩云海'],
        ['总分', pad9(score)],
        ['擦弹总数', String(stats.graze || 0)],
        ['最终评级', '败'],
      ];
      const box = document.getElementById('resultScroll');
      box.innerHTML = lines.map(l => `<div class="line"><span>${l[0]}</span><span class="num">${l[1]}</span></div>`).join('');
      [...box.children].forEach((el, i) => setTimeout(() => el.classList.add('show'), 180 * i));
      api.setResult(0);
    },
    update(dt, pad) {
      document.getElementById('titleHint').textContent = pad ? '按 A 开始' : '按 Enter / A 开始';
      document.getElementById('selHint').textContent = pad ? '[LB RB] 切换  [A] 出战  [B] 返回' : '[←→] 切换  [Enter] 出战  [Esc] 返回';
      document.getElementById('pauseHint').textContent = pad ? '方向键选择 · A 确认 · B 返回' : '↑↓ 选择 · Enter 确认 · Esc 返回';
      radarNow = radarNow.map((v, i) => v + (radarTo[i] - v) * Math.min(1, dt * 6));
      if (select.classList.contains('on')) drawRadar(radarNow, THEME[HEROES[api.hero].id]);
      if (bannerT > 0) { bannerT -= dt; if (bannerT <= 0) document.getElementById('banner').style.opacity = 0; }
      if (phaseT > 0) { phaseT -= dt; if (phaseT <= 0) phase.style.opacity = 0; }
      if (cutT >= 0) {
        cutT += dt * 1000;
        if (cutT > 880) cutin.style.opacity = String(Math.max(0, 0.88 * (1 - (cutT - 880) / 320)));
        if (cutT >= 1200) {
          cutin.classList.remove('on'); cutin.style.opacity = 0; cutT = -1; api.cutinActive = false;
          boxT.classList.remove('on'); boxB.classList.remove('on');
        }
      }
      fx.width = innerWidth; fx.height = innerHeight;
      fxc.clearRect(0, 0, fx.width, fx.height);
      if (api.cutinActive) {
        for (const p of particles) {
          if (p.life <= 0) continue;
          p.life -= dt; p.x += p.vx * dt; p.y += p.vy * dt;
          fxc.globalAlpha = Math.max(0, p.life);
          fxc.fillStyle = p.c;
          fxc.fillRect(p.x, p.y, 3, 3);
        }
        fxc.globalAlpha = 1;
      }
    },
  };

  const comboIcon = document.getElementById('comboIcon');
  const grazeIcon = document.getElementById('grazeIcon');
  if (comboIcon) comboIcon.innerHTML = stamp(SVG.combo);
  if (grazeIcon) grazeIcon.innerHTML = stamp(SVG.graze);
  api.setHero(0);
  api.setTitle(0);
  api.bindMix = (audio) => {
    const box = document.getElementById('mix');
    if (!box || !audio) return;
    const cur = audio.mix();
    box.querySelectorAll('input').forEach(inp => {
      const k = inp.dataset.k;
      if (k === 'muted') inp.checked = !!cur.muted;
      else {
        inp.value = Math.round((cur[k] ?? 0.8) * 100);
        inp.nextElementSibling.textContent = inp.value;
      }
      inp.oninput = () => {
        audio.unlock();
        if (k === 'muted') audio.setMix({ muted: inp.checked });
        else { audio.setMix({ [k]: (+inp.value) / 100 }); inp.nextElementSibling.textContent = inp.value; }
      };
    });
  };
  api.titleMenu = titleMenu;
  api.scroll = scroll;
  return api;
}
