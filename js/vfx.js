/* =========================================================
   極・木製将棋道場 - 60fps 透過 Canvas VFX エンジン (js/vfx.js)
   - window.SHOGI_VFX 名前空間に CONTRACT.json 準拠の全8メソッドを公開
   - 駒着地衝撃波 / 大駒成り光の渦＆3D閃光 / 王手墨筆一閃＆雷光
   - 戦法・囲い和紙帯カットイン / レアリティ別メダル授与光輪＆紙吹雪
   - 終局朱印スタンプ演出 / ステージ別環境浮遊パーティクル
   - 非表示・アイドル時は自動省電力停止、高DPI・リサイズ完全追従
   ========================================================= */
(function (root) {
  'use strict';

  const SERIF_FONT = '"Noto Serif JP", "Yu Mincho", "Hiragino Mincho ProN", "MS PMincho", serif';
  const SANS_FONT = '"Noto Sans JP", "Yu Gothic", "Yu Gothic UI", "Hiragino Kaku Gothic ProN", "Meiryo", sans-serif';

  const RARITY_PALETTES = {
    bronze: {
      primary: '#e09850',
      secondary: '#b86828',
      glow: 'rgba(224, 152, 80, 0.85)',
      confetti: ['#e09850', '#f4c084', '#a85d20', '#ffe4c4'],
      label: 'BRONZE MEDAL'
    },
    silver: {
      primary: '#e4eef8',
      secondary: '#9bb4cc',
      glow: 'rgba(216, 232, 248, 0.90)',
      confetti: ['#ffffff', '#d8e6f2', '#9fb8d0', '#b8dcff'],
      label: 'SILVER MEDAL'
    },
    gold: {
      primary: '#ffd700',
      secondary: '#ff9e00',
      glow: 'rgba(255, 215, 0, 0.95)',
      confetti: ['#ffd700', '#fff2a6', '#ffb700', '#ff8c00', '#ffffff'],
      label: 'GOLD MEDAL'
    },
    legend: {
      primary: '#ff82ec',
      secondary: '#ffd700',
      glow: 'rgba(255, 130, 236, 0.95)',
      confetti: ['#ffd700', '#ff7ae5', '#64e8ff', '#a6ff8c', '#ffffff', '#ff6b6b'],
      label: 'LEGEND CROWN'
    }
  };

  const CAT_COLORS = {
    IBISHA:    { accent: '#ff5e57', sub: '#ffb142', glow: 'rgba(255, 94, 87, 0.85)' },
    FURIBISHA: { accent: '#38bdf8', sub: '#81ecec', glow: 'rgba(56, 189, 248, 0.85)' },
    KAKOI:     { accent: '#ffd166', sub: '#f59e0b', glow: 'rgba(255, 209, 102, 0.85)' },
    TESUJI:    { accent: '#c084fc', sub: '#f472b6', glow: 'rgba(192, 132, 252, 0.85)' },
    RECORD:    { accent: '#ffd700', sub: '#fff3b0', glow: 'rgba(255, 215, 0, 0.90)' }
  };

  const STAMP_THEMES = {
    win:    { color: '#d92626', inner: '#ff4747', glow: 'rgba(255, 215, 0, 0.75)', sub: '勝 利' },
    mate:   { color: '#c81e1e', inner: '#ff3b3b', glow: 'rgba(255, 165, 0, 0.80)', sub: '詰 み' },
    lose:   { color: '#3b4d6b', inner: '#647aa3', glow: 'rgba(100, 130, 180, 0.65)', sub: '敗 北' },
    resign: { color: '#5c4b3b', inner: '#8c735b', glow: 'rgba(160, 130, 95, 0.60)', sub: '投 了' }
  };

  /* =========================================================
     1. 内部状態
     ========================================================= */
  const state = {
    canvas: null,
    ctx: null,
    width: 0,
    height: 0,
    dpr: 1,
    rafId: 0,
    lastTime: 0,
    running: false,
    theme: 'normal',
    ambientEnabled: false,
    ambientParticles: [],
    particles: [],
    rings: [],
    slashes: [],
    lightnings: [],
    vortices: [],
    halos: [],
    flashes: [],
    stamps: [],
    cutinQueue: [],
    activeCutin: null,
    shakeTimer: 0,
    shakePower: 0,
    resizeBound: false
  };

  function rand(min, max) {
    return min + Math.random() * (max - min);
  }

  function easeOutExpo(t) {
    return t >= 1 ? 1 : 1 - Math.pow(2, -10 * t);
  }

  function easeOutBack(t) {
    const c1 = 1.70158;
    const c3 = c1 + 1;
    return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
  }

  function easeInOutCubic(t) {
    return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
  }

  /* =========================================================
     2. Canvas 初期化・リサイズ・省電力ループ制御
     ========================================================= */
  function resizeCanvas() {
    if (!state.canvas) return;
    const w = Math.max(1, root.innerWidth || 1024);
    const h = Math.max(1, root.innerHeight || 768);
    const dpr = Math.min(2, root.devicePixelRatio || 1);
    state.width = w;
    state.height = h;
    state.dpr = dpr;
    state.canvas.width = Math.floor(w * dpr);
    state.canvas.height = Math.floor(h * dpr);
    state.canvas.style.width = w + 'px';
    state.canvas.style.height = h + 'px';
    if (state.ctx) {
      state.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }
  }

  function hasActiveWork() {
    if (state.ambientEnabled && state.ambientParticles.length > 0) return true;
    return (
      state.particles.length > 0 ||
      state.rings.length > 0 ||
      state.slashes.length > 0 ||
      state.lightnings.length > 0 ||
      state.vortices.length > 0 ||
      state.halos.length > 0 ||
      state.flashes.length > 0 ||
      state.stamps.length > 0 ||
      state.activeCutin !== null ||
      state.cutinQueue.length > 0 ||
      state.shakeTimer > 0
    );
  }

  function ensureRunning() {
    if (!state.canvas) {
      const autoEl = typeof document !== 'undefined' ? document.getElementById('vfxCanvas') : null;
      if (autoEl) init(autoEl);
      else return;
    }
    if (state.running) return;
    if (typeof document !== 'undefined' && document.hidden) return;
    state.running = true;
    state.lastTime = performance.now();
    state.rafId = requestAnimationFrame(tick);
  }

  function stopLoop() {
    if (state.rafId) {
      cancelAnimationFrame(state.rafId);
      state.rafId = 0;
    }
    state.running = false;
  }

  function triggerBoardShake(power, durationSec) {
    state.shakePower = Math.max(state.shakePower, power);
    state.shakeTimer = Math.max(state.shakeTimer, durationSec);
    ensureRunning();
  }

  function updateBoardShake(dt) {
    if (typeof document === 'undefined') return;
    const target = document.querySelector('.board-wrapper');
    if (state.shakeTimer > 0) {
      state.shakeTimer = Math.max(0, state.shakeTimer - dt);
      if (target) {
        if (state.shakeTimer > 0) {
          const decay = Math.min(1, state.shakeTimer * 4);
          const dx = (Math.random() * 2 - 1) * state.shakePower * decay;
          const dy = (Math.random() * 2 - 1) * state.shakePower * decay;
          target.style.translate = dx.toFixed(1) + 'px ' + dy.toFixed(1) + 'px';
        } else {
          target.style.translate = '';
          state.shakePower = 0;
        }
      }
    }
  }

  /* =========================================================
     3. ステージ別 環境浮遊パーティクル（道場の光塵 / 桜金粉 / 鬼神の火の粉＆蒼雷）
     ========================================================= */
  function createAmbientParticle(theme, randomY) {
    const w = state.width || 1280;
    const h = state.height || 800;

    if (theme === 'boss') {
      const isLightning = Math.random() < 0.28;
      return {
        kind: isLightning ? 'spark' : 'ember',
        x: rand(0, w),
        y: randomY ? rand(0, h) : h + rand(5, 40),
        vx: rand(-18, 18),
        vy: isLightning ? rand(-65, -35) : rand(-42, -16),
        size: isLightning ? rand(1.6, 3.2) : rand(2.0, 4.4),
        alpha: rand(0.35, 0.85),
        phase: rand(0, Math.PI * 2),
        spin: rand(-2, 2),
        color: isLightning ? '#60d5ff' : (Math.random() < 0.5 ? '#ff5722' : '#ffaa33')
      };
    }

    if (theme === 'dan') {
      const isPetal = Math.random() < 0.45;
      return {
        kind: isPetal ? 'petal' : 'goldDust',
        x: rand(0, w),
        y: randomY ? rand(0, h) : -rand(5, 40),
        vx: rand(-22, -6),
        vy: isPetal ? rand(18, 36) : rand(8, 20),
        size: isPetal ? rand(4.5, 8.0) : rand(1.6, 3.2),
        alpha: isPetal ? rand(0.45, 0.78) : rand(0.30, 0.72),
        phase: rand(0, Math.PI * 2),
        spin: rand(-2.4, 2.4),
        color: isPetal ? '#ffc4d6' : '#ffd86b'
      };
    }

    // normal: 陽だまりの微塵
    return {
      kind: 'dust',
      x: rand(0, w),
      y: randomY ? rand(0, h) : rand(0, h),
      vx: rand(-7, 9),
      vy: rand(-10, -2),
      size: rand(1.4, 3.4),
      alpha: rand(0.18, 0.52),
      phase: rand(0, Math.PI * 2),
      spin: rand(-0.8, 0.8),
      color: Math.random() < 0.65 ? '#fff3cc' : '#ffd97d'
    };
  }

  function rebuildAmbientParticles(theme) {
    const count = theme === 'boss' ? 36 : (theme === 'dan' ? 28 : 22);
    state.ambientParticles = [];
    for (let i = 0; i < count; i++) {
      state.ambientParticles.push(createAmbientParticle(theme, true));
    }
  }

  function updateAndDrawAmbient(ctx, dt, nowSec) {
    if (!state.ambientEnabled || state.ambientParticles.length === 0) return;
    const w = state.width;
    const h = state.height;

    ctx.save();
    for (let i = 0; i < state.ambientParticles.length; i++) {
      const p = state.ambientParticles[i];
      p.phase += dt * 1.8;
      p.x += (p.vx + Math.sin(p.phase) * 10) * dt;
      p.y += p.vy * dt;

      // 画面外リセット
      if (state.theme === 'boss') {
        if (p.y < -30 || p.x < -40 || p.x > w + 40) {
          state.ambientParticles[i] = createAmbientParticle('boss', false);
          continue;
        }
      } else if (state.theme === 'dan') {
        if (p.y > h + 30 || p.x < -40) {
          state.ambientParticles[i] = createAmbientParticle('dan', false);
          continue;
        }
      } else {
        if (p.y < -20) p.y = h + 15;
        if (p.x < -20) p.x = w + 15;
        if (p.x > w + 20) p.x = -15;
      }

      const twinkle = 0.65 + 0.35 * Math.sin(nowSec * 2.5 + p.phase);
      const alpha = p.alpha * twinkle;

      if (p.kind === 'petal') {
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.phase * 0.8);
        ctx.scale(1, 0.55 + 0.35 * Math.cos(p.phase * 1.4));
        ctx.fillStyle = p.color;
        ctx.globalAlpha = alpha;
        ctx.beginPath();
        ctx.ellipse(0, 0, p.size, p.size * 0.55, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      } else {
        ctx.globalCompositeOperation = 'lighter';
        ctx.globalAlpha = alpha;
        ctx.fillStyle = p.color;
        ctx.shadowColor = p.color;
        ctx.shadowBlur = p.kind === 'spark' ? 10 : 6;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalCompositeOperation = 'source-over';
        ctx.shadowBlur = 0;
      }
    }
    ctx.restore();
  }

  /* =========================================================
     4. 各エフェクト描画（衝撃波 / パーティクル / 渦 / 稲妻 / 墨筆 / 光輪 / 朱印 / カットイン）
     ========================================================= */
  function updateAndDrawFlashes(ctx, dt) {
    for (let i = state.flashes.length - 1; i >= 0; i--) {
      const f = state.flashes[i];
      f.age += dt;
      if (f.age >= f.duration) {
        state.flashes.splice(i, 1);
        continue;
      }
      const t = f.age / f.duration;
      const alpha = f.maxAlpha * (1 - easeOutExpo(t));
      ctx.save();
      if (f.vignette) {
        const grad = ctx.createRadialGradient(
          state.width * 0.5, state.height * 0.5, Math.min(state.width, state.height) * 0.22,
          state.width * 0.5, state.height * 0.5, Math.max(state.width, state.height) * 0.72
        );
        grad.addColorStop(0, 'rgba(0,0,0,0)');
        grad.addColorStop(1, f.color);
        ctx.globalAlpha = alpha;
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, state.width, state.height);
      } else {
        ctx.globalCompositeOperation = 'lighter';
        ctx.globalAlpha = alpha;
        ctx.fillStyle = f.color;
        ctx.fillRect(0, 0, state.width, state.height);
      }
      ctx.restore();
    }
  }

  function updateAndDrawRings(ctx, dt) {
    for (let i = state.rings.length - 1; i >= 0; i--) {
      const r = state.rings[i];
      r.age += dt;
      if (r.age >= r.duration) {
        state.rings.splice(i, 1);
        continue;
      }
      const t = r.age / r.duration;
      const ease = easeOutExpo(t);
      const radius = r.startRadius + (r.endRadius - r.startRadius) * ease;
      const lineWidth = Math.max(0.6, r.lineWidth * (1 - t));
      const alpha = (1 - t) * r.alpha;

      ctx.save();
      ctx.globalCompositeOperation = r.additive ? 'lighter' : 'source-over';
      ctx.globalAlpha = alpha;
      ctx.strokeStyle = r.color;
      ctx.lineWidth = lineWidth;
      ctx.shadowColor = r.glow || r.color;
      ctx.shadowBlur = r.shadowBlur || 12;
      ctx.beginPath();
      ctx.arc(r.x, r.y, radius, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
  }

  function updateAndDrawVortices(ctx, dt) {
    for (let i = state.vortices.length - 1; i >= 0; i--) {
      const v = state.vortices[i];
      v.age += dt;
      if (v.age >= v.duration) {
        state.vortices.splice(i, 1);
        continue;
      }
      const t = v.age / v.duration;
      const alpha = t < 0.2 ? t / 0.2 : 1 - (t - 0.2) / 0.8;

      ctx.save();
      ctx.translate(v.x, v.y);
      ctx.globalCompositeOperation = 'lighter';

      // 光の渦（回転する放射光条＋螺旋アーク）
      const armCount = v.isMajor ? 8 : 5;
      for (let a = 0; a < armCount; a++) {
        const baseAngle = (Math.PI * 2 * a) / armCount + v.age * (v.isMajor ? 5.2 : 3.6);
        const maxR = (v.isMajor ? 105 : 64) * (0.35 + 0.65 * easeOutExpo(t));
        ctx.strokeStyle = a % 2 === 0 ? v.primary : v.secondary;
        ctx.lineWidth = v.isMajor ? 3.2 : 2.2;
        ctx.globalAlpha = alpha * 0.85;
        ctx.shadowColor = v.primary;
        ctx.shadowBlur = 14;
        ctx.beginPath();
        ctx.arc(0, 0, maxR * 0.65, baseAngle, baseAngle + 0.95);
        ctx.stroke();
      }

      // 3D閃光クロススター
      const starScale = Math.sin(t * Math.PI) * (v.isMajor ? 1.0 : 0.65);
      if (starScale > 0.02) {
        ctx.rotate(v.age * 1.4);
        ctx.globalAlpha = alpha * 0.95;
        const rays = v.isMajor ? 4 : 2;
        for (let r = 0; r < rays; r++) {
          ctx.rotate(Math.PI / rays);
          const len = (v.isMajor ? 120 : 72) * starScale;
          const grad = ctx.createLinearGradient(-len, 0, len, 0);
          grad.addColorStop(0, 'rgba(255,255,255,0)');
          grad.addColorStop(0.5, '#ffffff');
          grad.addColorStop(1, 'rgba(255,255,255,0)');
          ctx.fillStyle = grad;
          ctx.fillRect(-len, -2.5 * starScale, len * 2, 5 * starScale);
        }
      }

      ctx.restore();
    }
  }

  function updateAndDrawSlashes(ctx, dt) {
    for (let i = state.slashes.length - 1; i >= 0; i--) {
      const s = state.slashes[i];
      s.age += dt;
      if (s.age >= s.duration) {
        state.slashes.splice(i, 1);
        continue;
      }
      const t = s.age / s.duration;
      const drawProgress = Math.min(1, t / 0.25);
      const fadeAlpha = t < 0.35 ? 1 : 1 - (t - 0.35) / 0.65;

      const curX = s.x1 + (s.x2 - s.x1) * easeOutExpo(drawProgress);
      const curY = s.y1 + (s.y2 - s.y1) * easeOutExpo(drawProgress);

      ctx.save();
      // 外側の紅蓮オーラ
      ctx.globalAlpha = fadeAlpha * 0.78;
      ctx.strokeStyle = s.glowColor || '#ff2a2a';
      ctx.lineWidth = s.width * 1.9;
      ctx.lineCap = 'round';
      ctx.shadowColor = s.glowColor || '#ff2a2a';
      ctx.shadowBlur = 22;
      ctx.beginPath();
      ctx.moveTo(s.x1, s.y1);
      ctx.lineTo(curX, curY);
      ctx.stroke();

      // 内側の漆黒墨筆ライン
      ctx.globalAlpha = fadeAlpha * 0.94;
      ctx.strokeStyle = '#120808';
      ctx.lineWidth = s.width;
      ctx.shadowBlur = 6;
      ctx.beginPath();
      ctx.moveTo(s.x1, s.y1);
      ctx.lineTo(curX, curY);
      ctx.stroke();

      // 芯の白閃光
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = fadeAlpha * 0.85;
      ctx.strokeStyle = '#fff5e0';
      ctx.lineWidth = Math.max(1.5, s.width * 0.22);
      ctx.beginPath();
      ctx.moveTo(s.x1, s.y1);
      ctx.lineTo(curX, curY);
      ctx.stroke();
      ctx.restore();
    }
  }

  function updateAndDrawLightnings(ctx, dt) {
    for (let i = state.lightnings.length - 1; i >= 0; i--) {
      const l = state.lightnings[i];
      l.age += dt;
      if (l.age >= l.duration) {
        state.lightnings.splice(i, 1);
        continue;
      }
      const t = l.age / l.duration;
      const flicker = Math.sin(l.age * 70) > -0.3 ? 1 : 0.35;
      const alpha = (1 - t) * flicker;

      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = alpha;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';

      // 外光
      ctx.strokeStyle = l.color;
      ctx.lineWidth = 6.5 * (1 - t * 0.5);
      ctx.shadowColor = l.color;
      ctx.shadowBlur = 18;
      ctx.beginPath();
      for (let p = 0; p < l.points.length; p++) {
        const pt = l.points[p];
        if (p === 0) ctx.moveTo(pt.x, pt.y);
        else ctx.lineTo(pt.x, pt.y);
      }
      ctx.stroke();

      // 白芯
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2.2 * (1 - t * 0.5);
      ctx.shadowBlur = 8;
      ctx.stroke();
      ctx.restore();
    }
  }

  function updateAndDrawHalos(ctx, dt) {
    for (let i = state.halos.length - 1; i >= 0; i--) {
      const h = state.halos[i];
      h.age += dt;
      if (h.age >= h.duration) {
        state.halos.splice(i, 1);
        continue;
      }
      const t = h.age / h.duration;
      const alpha = t < 0.18 ? t / 0.18 : (t > 0.7 ? (1 - t) / 0.3 : 1);
      const scale = 0.5 + 0.5 * easeOutBack(Math.min(1, t * 2.2));
      const radius = h.radius * scale;

      ctx.save();
      ctx.translate(h.x, h.y);
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = Math.max(0, alpha) * 0.85;

      // 放射後光（回転ゴッドレイ）
      ctx.save();
      ctx.rotate(h.age * 0.9);
      const rayCount = h.isLegend ? 16 : 12;
      for (let r = 0; r < rayCount; r++) {
        ctx.rotate((Math.PI * 2) / rayCount);
        const grad = ctx.createLinearGradient(0, 0, radius * 1.45, 0);
        grad.addColorStop(0, h.primary);
        grad.addColorStop(0.5, h.secondary);
        grad.addColorStop(1, 'rgba(255,255,255,0)');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(radius * 1.45, -radius * 0.10);
        ctx.lineTo(radius * 1.45, radius * 0.10);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();

      // 中心グロー＆二重リング
      const coreGrad = ctx.createRadialGradient(0, 0, 4, 0, 0, radius);
      coreGrad.addColorStop(0, 'rgba(255,255,255,0.92)');
      coreGrad.addColorStop(0.35, h.glow);
      coreGrad.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = coreGrad;
      ctx.beginPath();
      ctx.arc(0, 0, radius, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = h.primary;
      ctx.lineWidth = 3;
      ctx.shadowColor = h.primary;
      ctx.shadowBlur = 14;
      ctx.beginPath();
      ctx.arc(0, 0, radius * 0.62, 0, Math.PI * 2);
      ctx.stroke();

      ctx.restore();
    }
  }

  function updateAndDrawParticles(ctx, dt) {
    for (let i = state.particles.length - 1; i >= 0; i--) {
      const p = state.particles[i];
      p.age += dt;
      if (p.age >= p.life) {
        state.particles.splice(i, 1);
        continue;
      }
      const t = p.age / p.life;
      p.vx *= Math.pow(p.drag || 0.96, dt * 60);
      p.vy *= Math.pow(p.drag || 0.96, dt * 60);
      p.vy += (p.gravity || 0) * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.rot = (p.rot || 0) + (p.rotSpeed || 0) * dt;

      const alpha = (1 - t) * (p.alpha || 1);
      ctx.save();
      ctx.globalAlpha = Math.max(0, alpha);
      if (p.additive) ctx.globalCompositeOperation = 'lighter';

      if (p.shape === 'confetti') {
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot);
        ctx.scale(1, Math.cos(p.age * 9 + p.rot));
        ctx.fillStyle = p.color;
        ctx.fillRect(-p.size, -p.size * 0.55, p.size * 2, p.size * 1.1);
      } else if (p.shape === 'star') {
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot);
        ctx.fillStyle = p.color;
        ctx.shadowColor = p.color;
        ctx.shadowBlur = 10;
        const r = p.size * (1 - t * 0.35);
        ctx.beginPath();
        for (let k = 0; k < 4; k++) {
          const ang = (k * Math.PI) / 2;
          ctx.lineTo(Math.cos(ang) * r * 1.8, Math.sin(ang) * r * 1.8);
          ctx.lineTo(Math.cos(ang + Math.PI / 4) * r * 0.45, Math.sin(ang + Math.PI / 4) * r * 0.45);
        }
        ctx.closePath();
        ctx.fill();
      } else if (p.shape === 'ink') {
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size * (1 - t * 0.3), 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.fillStyle = p.color;
        ctx.shadowColor = p.color;
        ctx.shadowBlur = p.shadowBlur || 8;
        ctx.beginPath();
        ctx.arc(p.x, p.y, Math.max(0.5, p.size * (1 - t * 0.4)), 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }
  }

  function updateAndDrawStamps(ctx, dt) {
    for (let i = state.stamps.length - 1; i >= 0; i--) {
      const st = state.stamps[i];
      st.age += dt;
      if (st.age >= st.duration) {
        state.stamps.splice(i, 1);
        continue;
      }
      const t = st.age / st.duration;
      const theme = STAMP_THEMES[st.colorType] || STAMP_THEMES.win;

      // 叩きつけ→余韻→フェードアウト
      let scale = 1;
      let alpha = 1;
      if (t < 0.14) {
        const p = t / 0.14;
        scale = 2.6 - 1.6 * easeOutExpo(p);
        alpha = p;
      } else if (t < 0.22) {
        const p = (t - 0.14) / 0.08;
        scale = 1.0 + Math.sin(p * Math.PI) * 0.06;
      } else if (t > 0.78) {
        alpha = 1 - (t - 0.78) / 0.22;
      }

      const cx = state.width * 0.5;
      const cy = state.height * 0.46;
      const boxSize = Math.min(state.width, state.height) * 0.24;
      const clampedSize = Math.max(120, Math.min(200, boxSize));

      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(-0.08);
      ctx.scale(scale, scale);
      ctx.globalAlpha = Math.max(0, alpha);

      // 背後オーラ
      const aura = ctx.createRadialGradient(0, 0, clampedSize * 0.15, 0, 0, clampedSize * 0.95);
      aura.addColorStop(0, theme.glow);
      aura.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = aura;
      ctx.beginPath();
      ctx.arc(0, 0, clampedSize * 0.95, 0, Math.PI * 2);
      ctx.fill();

      // 朱印の和紙下地
      const half = clampedSize * 0.5;
      ctx.fillStyle = 'rgba(252, 244, 224, 0.92)';
      ctx.shadowColor = 'rgba(0,0,0,0.55)';
      ctx.shadowBlur = 18;
      ctx.beginPath();
      ctx.roundRect ? ctx.roundRect(-half, -half, clampedSize, clampedSize, 14) : ctx.rect(-half, -half, clampedSize, clampedSize);
      ctx.fill();
      ctx.shadowBlur = 0;

      // 朱印の外枠＆内枠（二重落款印）
      ctx.strokeStyle = theme.color;
      ctx.lineWidth = 8;
      ctx.strokeRect(-half + 7, -half + 7, clampedSize - 14, clampedSize - 14);
      ctx.lineWidth = 2.5;
      ctx.strokeRect(-half + 16, -half + 16, clampedSize - 32, clampedSize - 32);

      // 朱印文字
      const label = String(st.text || theme.sub);
      const fontSize = label.length <= 1 ? clampedSize * 0.56 : (label.length === 2 ? clampedSize * 0.36 : clampedSize * 0.25);
      ctx.font = '900 ' + Math.round(fontSize) + 'px ' + SERIF_FONT;
      ctx.fillStyle = theme.color;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(label, 0, 2);

      ctx.restore();
    }
  }

  function updateAndDrawCutin(ctx, dt) {
    if (!state.activeCutin && state.cutinQueue.length > 0) {
      state.activeCutin = state.cutinQueue.shift();
      state.activeCutin.age = 0;
      const item = state.activeCutin.item || {};
      const catColor = CAT_COLORS[item.cat] || CAT_COLORS.RECORD;
      // 帯出現時の属性パーティクル放射
      const cy = state.height * 0.30;
      for (let i = 0; i < 26; i++) {
        state.particles.push({
          x: rand(state.width * 0.12, state.width * 0.88),
          y: cy + rand(-34, 34),
          vx: rand(-140, 140),
          vy: rand(-55, 55),
          size: rand(2.2, 5.2),
          color: i % 2 === 0 ? catColor.accent : catColor.sub,
          alpha: 0.92,
          life: rand(0.55, 1.05),
          age: 0,
          drag: 0.95,
          additive: true,
          shape: i % 3 === 0 ? 'star' : 'circle'
        });
      }
    }

    const c = state.activeCutin;
    if (!c) return;
    c.age += dt;
    if (c.age >= c.duration) {
      state.activeCutin = null;
      return;
    }

    const t = c.age / c.duration;
    let slide = 0;
    let alpha = 1;
    if (t < 0.14) {
      const p = t / 0.14;
      slide = (1 - easeOutExpo(p)) * (c.isAI ? -180 : 180);
      alpha = p;
    } else if (t > 0.82) {
      const p = (t - 0.82) / 0.18;
      slide = easeInOutCubic(p) * (c.isAI ? 160 : -160);
      alpha = 1 - p;
    }

    const item = c.item || {};
    const catInfo = CAT_COLORS[item.cat] || CAT_COLORS.RECORD;
    const tierInfo = RARITY_PALETTES[item.rarity] || RARITY_PALETTES.bronze;
    const bandH = c.isNew ? 112 : 92;
    const cy = Math.max(120, state.height * 0.28);

    ctx.save();
    ctx.globalAlpha = Math.max(0, alpha);

    // 帯の漆黒＆和紙グラデーション背景
    const bgGrad = ctx.createLinearGradient(0, cy - bandH * 0.5, state.width, cy + bandH * 0.5);
    if (c.isAI) {
      bgGrad.addColorStop(0, 'rgba(18, 12, 34, 0.05)');
      bgGrad.addColorStop(0.18, 'rgba(28, 16, 48, 0.92)');
      bgGrad.addColorStop(0.82, 'rgba(52, 16, 28, 0.92)');
      bgGrad.addColorStop(1, 'rgba(18, 12, 34, 0.05)');
    } else {
      bgGrad.addColorStop(0, 'rgba(26, 16, 8, 0.05)');
      bgGrad.addColorStop(0.18, 'rgba(42, 22, 10, 0.93)');
      bgGrad.addColorStop(0.82, 'rgba(64, 34, 14, 0.93)');
      bgGrad.addColorStop(1, 'rgba(26, 16, 8, 0.05)');
    }
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, cy - bandH * 0.5, state.width, bandH);

    // 上下の金箔／属性エッジライン
    const borderGrad = ctx.createLinearGradient(0, 0, state.width, 0);
    borderGrad.addColorStop(0, 'rgba(255,215,0,0)');
    borderGrad.addColorStop(0.2, c.isNew ? tierInfo.primary : catInfo.accent);
    borderGrad.addColorStop(0.5, '#fff5cc');
    borderGrad.addColorStop(0.8, c.isNew ? tierInfo.primary : catInfo.accent);
    borderGrad.addColorStop(1, 'rgba(255,215,0,0)');
    ctx.fillStyle = borderGrad;
    ctx.fillRect(0, cy - bandH * 0.5, state.width, 3);
    ctx.fillRect(0, cy + bandH * 0.5 - 3, state.width, 3);

    // 疾走する光のシマー筋
    const shimmerX = ((c.age * 780) % (state.width + 260)) - 130;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const shGrad = ctx.createLinearGradient(shimmerX - 80, 0, shimmerX + 80, 0);
    shGrad.addColorStop(0, 'rgba(255,255,255,0)');
    shGrad.addColorStop(0.5, 'rgba(255, 240, 180, 0.28)');
    shGrad.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = shGrad;
    ctx.fillRect(shimmerX - 80, cy - bandH * 0.5, 160, bandH);
    ctx.restore();

    // テキスト群（スライドイン）
    ctx.translate(slide, 0);
    const centerX = state.width * 0.5;

    // サブラベル（誰の発動か / NEW MEDAL）
    if (c.isNew) {
      ctx.font = '800 13px ' + SANS_FONT;
      ctx.fillStyle = tierInfo.primary;
      ctx.shadowColor = tierInfo.glow;
      ctx.shadowBlur = 12;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('✨ NEW MEDAL GET!  [' + tierInfo.label + '] ✨', centerX, cy - 32);
    } else {
      ctx.font = '700 13px ' + SANS_FONT;
      ctx.fillStyle = c.isAI ? '#a5b4fc' : '#ffe082';
      ctx.shadowColor = 'rgba(0,0,0,0.8)';
      ctx.shadowBlur = 6;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(c.isAI ? '△ あいての戦法・囲い発動！' : '▲ 戦法・囲い・手筋 発動！', centerX, cy - 26);
    }

    // 筆文字メインタイトル
    const title = String(item.name || '妙手発動！');
    const titleSize = Math.min(36, Math.max(22, Math.floor(state.width * 0.04)));
    ctx.font = '900 ' + titleSize + 'px ' + SERIF_FONT;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineWidth = 5;
    ctx.strokeStyle = 'rgba(20, 10, 4, 0.92)';
    ctx.strokeText(title, centerX, cy + (c.isNew ? 4 : 6));

    const txtGrad = ctx.createLinearGradient(0, cy - 16, 0, cy + 26);
    txtGrad.addColorStop(0, '#fffbe6');
    txtGrad.addColorStop(0.55, c.isNew ? tierInfo.primary : '#ffd700');
    txtGrad.addColorStop(1, c.isNew ? tierInfo.secondary : '#ff9f1c');
    ctx.fillStyle = txtGrad;
    ctx.shadowColor = c.isNew ? tierInfo.glow : catInfo.glow;
    ctx.shadowBlur = 14;
    ctx.fillText(title, centerX, cy + (c.isNew ? 4 : 6));

    // 下部の短い解説
    if (item.desc) {
      const shortDesc = item.desc.length > 36 ? item.desc.slice(0, 36) + '…' : item.desc;
      ctx.font = '600 12px ' + SANS_FONT;
      ctx.fillStyle = '#f3e5c8';
      ctx.shadowColor = 'rgba(0,0,0,0.85)';
      ctx.shadowBlur = 4;
      ctx.fillText(shortDesc, centerX, cy + (c.isNew ? 34 : 30));
    }

    ctx.restore();
  }

  /* =========================================================
     5. メイン60fpsループ
     ========================================================= */
  function tick(now) {
    if (!state.ctx || !state.canvas) {
      stopLoop();
      return;
    }

    const dt = Math.min(0.05, Math.max(0.001, (now - state.lastTime) / 1000));
    state.lastTime = now;
    const nowSec = now / 1000;

    state.ctx.clearRect(0, 0, state.width, state.height);

    updateBoardShake(dt);
    updateAndDrawAmbient(state.ctx, dt, nowSec);
    updateAndDrawFlashes(state.ctx, dt);
    updateAndDrawHalos(state.ctx, dt);
    updateAndDrawVortices(state.ctx, dt);
    updateAndDrawRings(state.ctx, dt);
    updateAndDrawSlashes(state.ctx, dt);
    updateAndDrawLightnings(state.ctx, dt);
    updateAndDrawParticles(state.ctx, dt);
    updateAndDrawCutin(state.ctx, dt);
    updateAndDrawStamps(state.ctx, dt);

    if (hasActiveWork()) {
      state.rafId = requestAnimationFrame(tick);
    } else {
      // アクティブ演出がない場合は完全停止してCPU/GPU負荷ゼロに
      state.ctx.clearRect(0, 0, state.width, state.height);
      stopLoop();
    }
  }

  /* =========================================================
     6. CONTRACT.json 準拠：全8公開メソッド実装
     ========================================================= */

  // 1. init(canvasEl)
  function init(canvasEl) {
    const el = canvasEl || (typeof document !== 'undefined' ? document.getElementById('vfxCanvas') : null);
    if (!el || typeof el.getContext !== 'function') return;

    state.canvas = el;
    state.ctx = el.getContext('2d');
    el.style.pointerEvents = 'none';
    resizeCanvas();

    if (!state.resizeBound && typeof root.addEventListener === 'function') {
      state.resizeBound = true;
      root.addEventListener('resize', resizeCanvas, { passive: true });
      if (typeof document !== 'undefined') {
        document.addEventListener('visibilitychange', function () {
          if (document.hidden) {
            stopLoop();
          } else if (hasActiveWork()) {
            ensureRunning();
          }
        });
      }
    }

    if (state.ambientEnabled) {
      rebuildAmbientParticles(state.theme);
      ensureRunning();
    }
  }

  // 2. setAmbientTheme(stageId)
  function setAmbientTheme(stageId) {
    const valid = (stageId === 'dan' || stageId === 'boss') ? stageId : 'normal';
    state.theme = valid;
    state.ambientEnabled = true;
    rebuildAmbientParticles(valid);
    ensureRunning();
  }

  // 3. emitKomaImpact(screenX, screenY, intensity)
  function emitKomaImpact(screenX, screenY, intensity) {
    if (!Number.isFinite(screenX) || !Number.isFinite(screenY)) return;
    const level = (intensity === 'capture' || intensity === 'strong' || intensity === 'check') ? intensity : 'normal';

    const cfg = {
      normal:  { rings: 1, maxR: 42, count: 10, color: '#ffe08a', sub: '#f5b942', shake: 0 },
      capture: { rings: 2, maxR: 60, count: 18, color: '#ffd166', sub: '#ff8a3d', shake: 2.5 },
      strong:  { rings: 2, maxR: 78, count: 26, color: '#ffd700', sub: '#ff5e3a', shake: 4.5 },
      check:   { rings: 3, maxR: 96, count: 32, color: '#ff4d4d', sub: '#ffd700', shake: 6.5 }
    }[level];

    for (let r = 0; r < cfg.rings; r++) {
      state.rings.push({
        x: screenX,
        y: screenY,
        startRadius: 8 + r * 6,
        endRadius: cfg.maxR + r * 20,
        lineWidth: 4.5 - r * 1.0,
        color: r === 0 ? cfg.color : cfg.sub,
        glow: cfg.color,
        alpha: 0.90 - r * 0.2,
        duration: 0.34 + r * 0.12,
        age: 0,
        additive: true,
        shadowBlur: 14
      });
    }

    for (let i = 0; i < cfg.count; i++) {
      const angle = rand(0, Math.PI * 2);
      const speed = rand(45, level === 'normal' ? 130 : 240);
      state.particles.push({
        x: screenX + rand(-4, 4),
        y: screenY + rand(-4, 4),
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - rand(10, 35),
        size: rand(1.6, level === 'normal' ? 3.2 : 4.8),
        color: i % 2 === 0 ? cfg.color : cfg.sub,
        alpha: 0.95,
        life: rand(0.28, 0.62),
        age: 0,
        drag: 0.91,
        gravity: 160,
        additive: true,
        shape: (level !== 'normal' && i % 4 === 0) ? 'star' : 'circle'
      });
    }

    if (cfg.shake > 0) {
      triggerBoardShake(cfg.shake, 0.22);
    }
    ensureRunning();
  }

  // 4. emitPromoteBurst(screenX, screenY, isMajor)
  function emitPromoteBurst(screenX, screenY, isMajor) {
    if (!Number.isFinite(screenX) || !Number.isFinite(screenY)) return;
    const major = Boolean(isMajor);

    // 光の渦＆3D閃光
    state.vortices.push({
      x: screenX,
      y: screenY,
      isMajor: major,
      primary: major ? '#ffd700' : '#ffcf5c',
      secondary: major ? '#ff4d4d' : '#ff8c42',
      duration: major ? 0.95 : 0.68,
      age: 0
    });

    // 二重衝撃波
    state.rings.push({
      x: screenX,
      y: screenY,
      startRadius: 10,
      endRadius: major ? 135 : 88,
      lineWidth: major ? 6 : 4,
      color: '#ffd700',
      glow: '#ffd700',
      alpha: 0.95,
      duration: 0.55,
      age: 0,
      additive: true,
      shadowBlur: 18
    });

    if (major) {
      state.rings.push({
        x: screenX,
        y: screenY,
        startRadius: 18,
        endRadius: 175,
        lineWidth: 4,
        color: '#ff4747',
        glow: '#ff4747',
        alpha: 0.85,
        duration: 0.72,
        age: 0,
        additive: true,
        shadowBlur: 20
      });
      state.flashes.push({
        color: 'rgba(255, 224, 130, 1)',
        maxAlpha: 0.26,
        duration: 0.35,
        age: 0,
        vignette: false
      });
      triggerBoardShake(6.5, 0.32);
    }

    // 金箔＆星パーティクル
    const count = major ? 44 : 24;
    for (let i = 0; i < count; i++) {
      const ang = rand(0, Math.PI * 2);
      const spd = rand(65, major ? 290 : 185);
      state.particles.push({
        x: screenX,
        y: screenY,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - rand(25, 70),
        size: rand(2.5, major ? 6.0 : 4.2),
        color: i % 3 === 0 ? '#ffffff' : (i % 2 === 0 ? '#ffd700' : '#ff5e3a'),
        alpha: 0.96,
        life: rand(0.55, 1.15),
        age: 0,
        drag: 0.93,
        gravity: 130,
        rot: rand(0, Math.PI * 2),
        rotSpeed: rand(-8, 8),
        additive: i % 3 !== 1,
        shape: i % 3 === 1 ? 'confetti' : 'star'
      });
    }

    ensureRunning();
  }

  // 5. emitCheckFlash(kingScreenX, kingScreenY)
  function emitCheckFlash(kingScreenX, kingScreenY) {
    const cx = Number.isFinite(kingScreenX) ? kingScreenX : state.width * 0.5;
    const cy = Number.isFinite(kingScreenY) ? kingScreenY : state.height * 0.5;

    // 画面端の紅蓮ビネットフラッシュ
    state.flashes.push({
      color: 'rgba(220, 20, 20, 1)',
      maxAlpha: 0.48,
      duration: 0.55,
      age: 0,
      vignette: true
    });

    // 墨筆一閃（王を斜めに斬り裂くダイナミックな筆致）
    const span = Math.max(220, Math.min(state.width, state.height) * 0.42);
    state.slashes.push({
      x1: cx - span * 0.78,
      y1: cy + span * 0.34,
      x2: cx + span * 0.78,
      y2: cy - span * 0.34,
      width: 14,
      glowColor: '#ff2e2e',
      duration: 0.56,
      age: 0
    });

    // 落雷（上部から王へ突き刺さるジグザグ稲妻）
    const pts = [];
    const segs = 8;
    const startX = cx + rand(-40, 40);
    const startY = Math.max(0, cy - 260);
    for (let i = 0; i <= segs; i++) {
      const ratio = i / segs;
      const jitter = (i === 0 || i === segs) ? 0 : rand(-26, 26);
      pts.push({
        x: startX + (cx - startX) * ratio + jitter,
        y: startY + (cy - startY) * ratio
      });
    }
    state.lightnings.push({
      points: pts,
      color: '#ffdd55',
      duration: 0.44,
      age: 0
    });

    // 紅蓮波動リング
    state.rings.push({
      x: cx,
      y: cy,
      startRadius: 12,
      endRadius: 130,
      lineWidth: 6.5,
      color: '#ff2e2e',
      glow: '#ff2e2e',
      alpha: 0.95,
      duration: 0.52,
      age: 0,
      additive: true,
      shadowBlur: 20
    });

    // 墨飛沫＆雷光スパーク
    for (let i = 0; i < 32; i++) {
      const ang = rand(0, Math.PI * 2);
      const spd = rand(80, 310);
      const isInk = i % 3 === 0;
      state.particles.push({
        x: cx + rand(-8, 8),
        y: cy + rand(-8, 8),
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd,
        size: isInk ? rand(3.0, 6.2) : rand(2.2, 4.6),
        color: isInk ? '#180c0c' : (i % 2 === 0 ? '#ffe066' : '#ff3b3b'),
        alpha: 0.95,
        life: rand(0.35, 0.72),
        age: 0,
        drag: 0.92,
        gravity: isInk ? 210 : 60,
        additive: !isInk,
        shape: isInk ? 'ink' : 'star'
      });
    }

    triggerBoardShake(8.5, 0.36);
    ensureRunning();
  }

  // 6. emitMedalBurst(rarity)
  function emitMedalBurst(rarity) {
    const tier = RARITY_PALETTES[rarity] || RARITY_PALETTES.bronze;
    const isLegend = rarity === 'legend';
    const isGold = rarity === 'gold';
    const cx = state.width * 0.5;
    const cy = state.height * 0.34;

    // 授与光輪（ゴッドレイ＋放射グロー）
    state.halos.push({
      x: cx,
      y: cy,
      radius: isLegend ? 175 : (isGold ? 145 : 115),
      primary: tier.primary,
      secondary: tier.secondary,
      glow: tier.glow,
      isLegend: isLegend,
      duration: isLegend ? 1.85 : 1.40,
      age: 0
    });

    // 輝きリング
    state.rings.push({
      x: cx,
      y: cy,
      startRadius: 20,
      endRadius: isLegend ? 240 : 170,
      lineWidth: isLegend ? 6 : 4,
      color: tier.primary,
      glow: tier.glow,
      alpha: 0.92,
      duration: 0.78,
      age: 0,
      additive: true,
      shadowBlur: 20
    });

    // 金箔＆ホログラム紙吹雪＋星スパーク
    const count = isLegend ? 85 : (isGold ? 60 : (rarity === 'silver' ? 42 : 30));
    for (let i = 0; i < count; i++) {
      const ang = rand(0, Math.PI * 2);
      const spd = rand(80, isLegend ? 380 : 280);
      const color = tier.confetti[i % tier.confetti.length];
      const isStar = i % 3 === 0;
      state.particles.push({
        x: cx + rand(-24, 24),
        y: cy + rand(-16, 16),
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - rand(60, 140),
        size: isStar ? rand(3.2, 6.2) : rand(4.5, 8.2),
        color: color,
        alpha: 0.98,
        life: rand(1.0, 2.0),
        age: 0,
        drag: 0.96,
        gravity: 230,
        rot: rand(0, Math.PI * 2),
        rotSpeed: rand(-9, 9),
        additive: isStar,
        shape: isStar ? 'star' : 'confetti'
      });
    }

    ensureRunning();
  }

  // 7. showStamp(text, colorType)
  function showStamp(text, colorType) {
    const type = STAMP_THEMES[colorType] ? colorType : 'win';
    const isWin = (type === 'win' || type === 'mate');

    state.stamps.push({
      text: text || STAMP_THEMES[type].sub,
      colorType: type,
      duration: 2.35,
      age: 0
    });

    const cx = state.width * 0.5;
    const cy = state.height * 0.46;

    // 押印の衝撃波
    state.rings.push({
      x: cx,
      y: cy,
      startRadius: 30,
      endRadius: 210,
      lineWidth: 7,
      color: isWin ? '#ffd700' : '#94a3b8',
      glow: isWin ? '#ff5e3a' : '#64748b',
      alpha: 0.90,
      duration: 0.65,
      age: 0,
      additive: true,
      shadowBlur: 18
    });

    // 勝利・詰みなら金箔吹雪、敗北・投了なら静かな墨飛沫
    const count = isWin ? 54 : 20;
    for (let i = 0; i < count; i++) {
      const ang = rand(0, Math.PI * 2);
      const spd = rand(70, isWin ? 320 : 160);
      state.particles.push({
        x: cx + rand(-20, 20),
        y: cy + rand(-20, 20),
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - (isWin ? rand(40, 120) : 0),
        size: isWin ? rand(4.0, 7.8) : rand(2.5, 5.0),
        color: isWin ? (i % 2 === 0 ? '#ffd700' : '#ff4d4d') : '#334155',
        alpha: 0.95,
        life: rand(0.9, 1.8),
        age: 0,
        drag: 0.95,
        gravity: isWin ? 190 : 120,
        rot: rand(0, Math.PI * 2),
        rotSpeed: rand(-8, 8),
        additive: isWin && i % 3 === 0,
        shape: isWin ? (i % 3 === 0 ? 'star' : 'confetti') : 'ink'
      });
    }

    triggerBoardShake(isWin ? 7.5 : 4.5, 0.30);
    ensureRunning();
  }

  // 8. showCutin(item, isNew, isAI)
  function showCutin(item, isNew, isAI) {
    if (!item) return;
    state.cutinQueue.push({
      item: item,
      isNew: Boolean(isNew),
      isAI: Boolean(isAI),
      duration: isNew ? 2.45 : 1.95,
      age: 0
    });

    // 新規解放時はメダル光輪＆紙吹雪も同時発火
    if (isNew && !isAI) {
      emitMedalBurst(item.rarity || 'bronze');
    }
    ensureRunning();
  }

  /* =========================================================
     7. グローバル名前空間公開 (window.SHOGI_VFX)
     ========================================================= */
  const SHOGI_VFX = Object.freeze({
    init: init,
    setAmbientTheme: setAmbientTheme,
    emitKomaImpact: emitKomaImpact,
    emitPromoteBurst: emitPromoteBurst,
    emitCheckFlash: emitCheckFlash,
    emitMedalBurst: emitMedalBurst,
    showStamp: showStamp,
    showCutin: showCutin
  });

  root.SHOGI_VFX = SHOGI_VFX;
})(typeof window !== 'undefined' ? window : globalThis);
