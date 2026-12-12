'use strict';

// =========================================================================
// 流転の大地 - Aether Tectonica : 複数敵＆パーティ対応 JRPGバトル演出エンジン
// 配置パス: ko1rosan-tectonica/js/battle_3ds.js
// =========================================================================
(function (global) {
  const EFFECT_GITHUB_BASE = 'https://raw.githubusercontent.com/K1roSan/ko1rosan-tectonica/main/assets/effects/';
  const SPELL_GIF_FILES = {
    fire: 'magic_fire.gif',
    blizzard: 'magic_blizzard.gif',
    heal: 'magic_heal.gif',
    circle: 'magic_circle.gif'
  };

  class Battle3DSEngine {
    constructor(canvas) {
      this.canvas = canvas;
      this.ctx = canvas ? canvas.getContext('2d') : null;
      this.ready = !!this.ctx;
      this.active = false;
      this.rafId = null;

      this.clock = 0;
      this.biome = 'grass';
      this.groundTex = null;
      this.enemies = [];
      this.selectedTarget = 0;

      this.shakeTime = 0;
      this.shakePower = 0;
      this.flashAlpha = 0;
      this.flashColor = '#ffffff';
      this.particles = [];
      this.popups = [];
      this.magicCircles = [];
      this.spellBursts = [];
      this.pendingTimers = [];

      // 透明GIFアニメーション重ね掛け用オーバーレイ層を自動生成
      this.gifLayer = null;
      if (canvas && canvas.parentElement) {
        let layer = canvas.parentElement.querySelector('.battle-gif-layer');
        if (!layer) {
          layer = document.createElement('div');
          layer.className = 'battle-gif-layer';
          layer.style.cssText = 'position:absolute;inset:0;pointer-events:none;overflow:hidden;z-index:5;';
          canvas.parentElement.appendChild(layer);
        }
        this.gifLayer = layer;
      }
    }

    start(opts = {}) {
      this.active = true;
      this.biome = opts.biome || 'grass';
      this.groundTex = opts.groundTex || null;
      const list = Array.isArray(opts.enemies)
        ? opts.enemies
        : (opts.enemy ? [opts.enemy] : []);
      this.enemies = list.map(e => ({
        ref: e,
        canvas: e.canvas || null,
        hp: e.hp,
        maxHp: e.maxHp || e.hp,
        flash: 0,
        offY: 0,
        scale: 1,
        alpha: 1,
        fadedBurst: false
      }));
      this.selectedTarget = 0;
      this.shakeTime = 0;
      this.flashAlpha = 0;
      this.particles = [];
      this.popups = [];
      this.magicCircles = [];
      this.spellBursts = [];
      this.clearFxTimersAndGifs();

      if (!this.rafId) this.loop();
    }

    setSelectedTarget(idx) {
      this.selectedTarget = idx;
    }

    getEnemyScreenX(idx, total, w) {
      if (total <= 1) return w * 0.5;
      if (total === 2) return idx === 0 ? w * 0.34 : w * 0.66;
      return [w * 0.24, w * 0.5, w * 0.76][idx] || w * 0.5;
    }

    spawnParticles(x, y, colors, count = 16, speed = 3.2) {
      for (let i = 0; i < count; i++) {
        const ang = Math.random() * Math.PI * 2;
        const spd = (0.4 + Math.random() * 0.9) * speed;
        const life = 18 + Math.floor(Math.random() * 18);
        this.particles.push({
          x, y,
          vx: Math.cos(ang) * spd,
          vy: Math.sin(ang) * spd - 1.2,
          size: 3 + Math.random() * 3.5,
          color: colors[Math.floor(Math.random() * colors.length)],
          life,
          maxLife: life
        });
      }
    }

    spawnPopup(x, y, text, color) {
      this.popups.push({ x, y, text, color, vy: -1.4, life: 42 });
    }

    clearFxTimersAndGifs() {
      this.pendingTimers.forEach(id => clearTimeout(id));
      this.pendingTimers = [];
      if (this.gifLayer) this.gifLayer.innerHTML = '';
    }

    stop() {
      this.active = false;
      if (this.rafId) {
        cancelAnimationFrame(this.rafId);
        this.rafId = null;
      }
      this.particles = [];
      this.popups = [];
      this.magicCircles = [];
      this.spellBursts = [];
      this.clearFxTimersAndGifs();
    }

    playPlayerAttack(targetIdx, dmg) {
      const w = this.canvas.width || 580;
      const h = this.canvas.height || 148;
      const ex = this.getEnemyScreenX(targetIdx, this.enemies.length, w);
      const en = this.enemies[targetIdx];
      if (en) {
        en.flash = 14;
        en.offY = -8;
      }
      this.shakeTime = 9;
      this.shakePower = 4;
      this.spawnParticles(ex, h * 0.52, ['#fef08a', '#ffffff', '#f59e0b'], 20, 3.6);
      this.spawnPopup(ex, h * 0.28, `-${dmg}`, '#fde047');
    }

    // 透明GIFをステージ上の指定座標に重ねて再生する（未配置時は自動で非表示フォールバック）
    spawnGifOverlay(spellKey, canvasX, canvasY, sizePx, durationMs, blendMode = 'screen') {
      if (!this.gifLayer || !SPELL_GIF_FILES[spellKey]) return;
      const w = this.canvas.width || 580;
      const h = this.canvas.height || 148;
      const file = SPELL_GIF_FILES[spellKey];
      const bust = `?t=${Date.now()}_${Math.floor(Math.random() * 9999)}`;

      const img = document.createElement('img');
      img.alt = '';
      img.style.cssText = `
        position:absolute;
        left:${(canvasX / w) * 100}%;
        top:${(canvasY / h) * 100}%;
        width:${sizePx}px;
        height:${sizePx}px;
        transform:translate(-50%, -50%);
        pointer-events:none;
        image-rendering:pixelated;
        mix-blend-mode:${blendMode};
        opacity:0.95;
      `;

      let triedFallback = false;
      img.onerror = () => {
        if (!triedFallback) {
          triedFallback = true;
          img.src = `${EFFECT_GITHUB_BASE}${file}${bust}`;
        } else {
          img.remove();
        }
      };
      img.src = `./assets/effects/${file}${bust}`;
      this.gifLayer.appendChild(img);

      const tid = setTimeout(() => img.remove(), durationMs);
      this.pendingTimers.push(tid);
    }

    spawnMagicCircle(x, y, palette, tier, durationFrames) {
      this.magicCircles.push({
        x, y,
        colorMain: palette.main,
        colorSub: palette.sub,
        tier,
        maxRadius: 28 + tier * 11,
        life: durationFrames,
        maxLife: durationFrames,
        rot: Math.random() * Math.PI
      });
    }

    spawnSpellBurst(x, y, spellId, palette, tier) {
      this.spellBursts.push({
        x, y, spellId,
        colorMain: palette.main,
        colorSub: palette.sub,
        tier,
        life: 24 + tier * 6,
        maxLife: 24 + tier * 6
      });
    }

    playPlayerMagic(spellId, targetIdx, val, isHeal = false, isAoe = false, magicLv = 1) {
      const w = this.canvas.width || 580;
      const h = this.canvas.height || 148;

      // 習熟度に応じた演出ティア (1: 初級 Lv1-2 / 2: 中級 Lv3-5 / 3: 上級 Lv6+)
      const tier = magicLv >= 6 ? 3 : (magicLv >= 3 ? 2 : 1);
      const layers = tier; // 重ね掛け回数
      const castDelay = 280; // 魔方陣展開の溜め時間(ms)
      const layerInterval = tier === 3 ? 170 : 190;
      const gifDuration = 480 + tier * 150;
      const totalDuration = castDelay + (layers - 1) * layerInterval + gifDuration;

      const palette = isHeal
        ? { main: '#4ade80', sub: '#fef08a', txt: '#4ade80', cols: ['#4ade80', '#bbf7d0', '#fef08a'] }
        : (spellId === 'blizzard'
          ? { main: '#38bdf8', sub: '#e0f2fe', txt: '#7dd3fc', cols: ['#38bdf8', '#e0f2fe', '#7dd3fc', '#ffffff'] }
          : { main: '#f97316', sub: '#fde047', txt: '#fb923c', cols: ['#f97316', '#fde047', '#ef4444', '#ffffff'] });

      // 対象座標リストを決定
      const targets = [];
      if (isHeal) {
        targets.push({ x: w * 0.5, y: h * 0.78, idx: -1 });
      } else if (isAoe) {
        this.enemies.forEach((en, idx) => {
          const curHp = en.ref ? en.ref.hp : en.hp;
          if (curHp <= 0 && en.alpha <= 0.05) return;
          targets.push({ x: this.getEnemyScreenX(idx, this.enemies.length, w), y: h * 0.54, idx });
        });
        if (!targets.length) targets.push({ x: w * 0.5, y: h * 0.54, idx: 0 });
      } else {
        targets.push({ x: this.getEnemyScreenX(targetIdx, this.enemies.length, w), y: h * 0.54, idx: targetIdx });
      }

      // 1. 発動開始：魔方陣を展開（Canvas描画 + 任意でmagic_circle.gifを重ね掛け）
      const circleFrames = Math.ceil((totalDuration / 1000) * 60);
      targets.forEach(pt => {
        this.spawnMagicCircle(pt.x, pt.y + (isHeal ? 6 : 22), palette, tier, circleFrames);
        this.spawnGifOverlay('circle', pt.x, pt.y + (isHeal ? 6 : 16), 74 + tier * 18, Math.min(totalDuration, 900), 'screen');
        this.spawnParticles(pt.x, pt.y + 10, palette.cols, 8 + tier * 5, 2.2);
      });

      // 2. 習熟度に応じた時間差・多重重ね掛け発動（透明GIF + 属性バースト + 画面演出）
      for (let step = 0; step < layers; step++) {
        const delay = castDelay + step * layerInterval;
        const tid = setTimeout(() => {
          if (!this.active) return;
          const scalePx = (78 + tier * 18) + step * 14;
          const jitter = step === 0 ? 0 : (step % 2 === 1 ? -14 : 14);

          if (!isHeal) {
            this.shakeTime = 8 + tier * 4;
            this.shakePower = 3 + tier * 2;
          }
          if (tier >= 2 || step === layers - 1) {
            this.flashColor = palette.sub;
            this.flashAlpha = 0.14 + tier * 0.09;
          }

          targets.forEach(pt => {
            const fxX = pt.x + jitter;
            const fxY = pt.y + (step === 0 ? 0 : -6);
            this.spawnGifOverlay(isHeal ? 'heal' : spellId, fxX, fxY, scalePx, gifDuration, 'screen');
            this.spawnSpellBurst(fxX, fxY, isHeal ? 'heal' : spellId, palette, tier);
            this.spawnParticles(fxX, fxY, palette.cols, 14 + tier * 7, 3.0 + tier * 0.6);

            if (step === 0) {
              if (isHeal) {
                this.spawnPopup(w * 0.5, h * 0.66, `味方全体 HP +${val}`, palette.txt);
              } else {
                const en = this.enemies[pt.idx];
                if (en) { en.flash = 16; en.offY = -9; }
                this.spawnPopup(pt.x, h * 0.28, `-${val}`, palette.txt);
              }
            }
          });
        }, delay);
        this.pendingTimers.push(tid);
      }

      return totalDuration;
    }

    playEnemyAttack(attackerIdx, targetName, dmg) {
      const w = this.canvas.width || 580;
      const h = this.canvas.height || 148;
      const en = this.enemies[attackerIdx];
      if (en) {
        en.scale = 1.22;
        en.offY = 10;
      }
      this.shakeTime = 12;
      this.shakePower = 6;
      this.spawnParticles(w * 0.5, h * 0.84, ['#ef4444', '#fca5a5', '#f97316'], 16, 3.2);
      this.spawnPopup(w * 0.5, h * 0.76, `${targetName}に -${dmg}`, '#f87171');
    }

    playScoutResult(targetIdx, success) {
      const w = this.canvas.width || 580;
      const h = this.canvas.height || 148;
      const ex = this.getEnemyScreenX(targetIdx, this.enemies.length, w);
      if (success) {
        this.spawnParticles(ex, h * 0.5, ['#f472b6', '#fbcfe8', '#fde047'], 30, 4.0);
        this.spawnPopup(ex, h * 0.26, '契約成功！', '#f472b6');
      } else {
        this.spawnParticles(ex, h * 0.5, ['#94a3b8', '#cbd5e1'], 12, 2.2);
        this.spawnPopup(ex, h * 0.26, '警戒された…', '#cbd5e1');
      }
    }

    playVictory() {
      const w = this.canvas.width || 580;
      const h = this.canvas.height || 148;
      this.spawnParticles(w * 0.5, h * 0.52, ['#fbbf24', '#fef08a', '#38bdf8'], 32, 4.0);
    }

    drawBackdrop(g, w, h) {
      const horizon = Math.floor(h * 0.54);
      const themes = {
        grass:    { skyTop: '#1e3a8a', skyBot: '#60a5fa', mtFar: '#334155', mtNear: '#166534', gndTop: '#4d7c0f', gndBot: '#14532d' },
        forest:   { skyTop: '#064e3b', skyBot: '#10b981', mtFar: '#065f46', mtNear: '#022c22', gndTop: '#15803d', gndBot: '#052e16' },
        desert:   { skyTop: '#92400e', skyBot: '#fcd34d', mtFar: '#b45309', mtNear: '#92400e', gndTop: '#d97706', gndBot: '#78350f' },
        mountain: { skyTop: '#1e293b', skyBot: '#64748b', mtFar: '#334155', mtNear: '#0f172a', gndTop: '#475569', gndBot: '#1e293b' },
        snow:     { skyTop: '#334155', skyBot: '#cbd5e1', mtFar: '#64748b', mtNear: '#475569', gndTop: '#e2e8f0', gndBot: '#94a3b8' },
        volcano:  { skyTop: '#450a0a', skyBot: '#b91c1c', mtFar: '#7f1d1d', mtNear: '#450a0a', gndTop: '#292524', gndBot: '#0c0a09' },
        dungeon:  { skyTop: '#020617', skyBot: '#1e293b', mtFar: '#0f172a', mtNear: '#1e293b', gndTop: '#334155', gndBot: '#0f172a' }
      };
      const th = themes[this.biome] || themes.grass;

      const skyGrad = g.createLinearGradient(0, 0, 0, horizon);
      skyGrad.addColorStop(0, th.skyTop);
      skyGrad.addColorStop(1, th.skyBot);
      g.fillStyle = skyGrad;
      g.fillRect(0, 0, w, horizon);

      if (this.biome === 'dungeon') {
        for (let i = 0; i < 6; i++) {
          const px = i * 105 + 15;
          g.fillStyle = '#0f172a';
          g.fillRect(px, 0, 24, horizon);
          const flicker = Math.sin(this.clock * 8 + i) * 1.5;
          g.fillStyle = '#f97316';
          g.beginPath();
          g.arc(px + 12, horizon * 0.48, 4.5 + flicker * 0.3, 0, Math.PI * 2);
          g.fill();
        }
      } else {
        g.fillStyle = th.mtFar;
        g.beginPath();
        g.moveTo(0, horizon);
        for (let x = 0; x <= w + 40; x += 40) {
          const mh = 20 + Math.sin(x * 0.025) * 12 + Math.cos(x * 0.06) * 7;
          g.lineTo(x, horizon - mh);
        }
        g.lineTo(w, horizon);
        g.closePath();
        g.fill();

        g.fillStyle = th.mtNear;
        g.beginPath();
        g.moveTo(0, horizon);
        for (let x = 0; x <= w + 30; x += 30) {
          const mh = 10 + Math.cos(x * 0.04) * 6;
          g.lineTo(x, horizon - mh);
        }
        g.lineTo(w, horizon);
        g.closePath();
        g.fill();
      }

      const gndGrad = g.createLinearGradient(0, horizon, 0, h);
      gndGrad.addColorStop(0, th.gndTop);
      gndGrad.addColorStop(1, th.gndBot);
      g.fillStyle = gndGrad;
      g.fillRect(0, horizon, w, h - horizon);

      if (this.groundTex) {
        g.save();
        g.globalAlpha = 0.38;
        const tileW = 48;
        for (let y = horizon; y < h; y += 22) {
          for (let x = 0; x < w; x += tileW) {
            g.drawImage(this.groundTex, x, y, tileW, 22);
          }
        }
        g.restore();
      }
    }

    loop() {
      if (!this.active || !this.ready) return;
      const g = this.ctx;
      const w = this.canvas.width || 580;
      const h = this.canvas.height || 148;
      this.clock += 0.04;

      g.save();
      g.imageSmoothingEnabled = false;
      g.clearRect(0, 0, w, h);

      if (this.shakeTime > 0) {
        this.shakeTime--;
        g.translate((Math.random() - 0.5) * this.shakePower * 2, (Math.random() - 0.5) * this.shakePower * 2);
      }

      this.drawBackdrop(g, w, h);

      const total = this.enemies.length;
      const baseSize = total >= 3 ? 74 : (total === 2 ? 84 : 94);

      // 地面に展開する魔方陣（敵の足元に敷く）
      for (let i = this.magicCircles.length - 1; i >= 0; i--) {
        const mc = this.magicCircles[i];
        mc.life--;
        mc.rot += 0.045 + mc.tier * 0.015;
        const prog = 1 - mc.life / mc.maxLife;
        const expand = Math.min(1, prog * 5.2);
        const fade = mc.life < 16 ? mc.life / 16 : 1;
        const r = mc.maxRadius * expand;

        g.save();
        g.translate(mc.x, mc.y);
        g.scale(1, 0.44); // 地面に張り付く遠近感
        g.globalAlpha = 0.88 * fade;

        // 発光ベース
        const grd = g.createRadialGradient(0, 0, r * 0.1, 0, 0, r * 1.15);
        grd.addColorStop(0, mc.colorSub);
        grd.addColorStop(0.6, mc.colorMain);
        grd.addColorStop(1, 'rgba(0,0,0,0)');
        g.fillStyle = grd;
        g.globalAlpha = 0.28 * fade;
        g.beginPath();
        g.arc(0, 0, r * 1.15, 0, Math.PI * 2);
        g.fill();

        // 外周リング & 魔法幾何学（熟練度で二重・三重化）
        g.globalAlpha = 0.92 * fade;
        g.strokeStyle = mc.colorMain;
        g.lineWidth = 2.2;
        g.beginPath();
        g.arc(0, 0, r, 0, Math.PI * 2);
        g.stroke();

        // 回転する六芒星／魔法陣紋様
        g.save();
        g.rotate(mc.rot);
        g.strokeStyle = mc.colorSub;
        g.lineWidth = 1.6;
        for (let k = 0; k < 2; k++) {
          g.beginPath();
          for (let p = 0; p < 3; p++) {
            const ang = (p * Math.PI * 2) / 3 + k * Math.PI;
            const px = Math.cos(ang) * r * 0.86;
            const py = Math.sin(ang) * r * 0.86;
            if (p === 0) g.moveTo(px, py);
            else g.lineTo(px, py);
          }
          g.closePath();
          g.stroke();
        }
        g.restore();

        // ティア2以上：逆回転する内輪
        if (mc.tier >= 2) {
          g.save();
          g.rotate(-mc.rot * 1.4);
          g.strokeStyle = mc.colorMain;
          g.lineWidth = 1.8;
          g.setLineDash([5, 4]);
          g.beginPath();
          g.arc(0, 0, r * 0.62, 0, Math.PI * 2);
          g.stroke();
          g.setLineDash([]);
          g.restore();
        }

        // ティア3（上級）：さらに外側のルーン大輪
        if (mc.tier >= 3) {
          g.save();
          g.rotate(mc.rot * 0.7);
          g.strokeStyle = mc.colorSub;
          g.lineWidth = 2;
          g.setLineDash([7, 5]);
          g.beginPath();
          g.arc(0, 0, r * 1.24, 0, Math.PI * 2);
          g.stroke();
          g.setLineDash([]);
          g.restore();
        }

        g.restore();
        if (mc.life <= 0) this.magicCircles.splice(i, 1);
      }

      this.enemies.forEach((en, idx) => {
        const curHp = en.ref ? en.ref.hp : en.hp;
        if (curHp <= 0) {
          if (!en.fadedBurst) {
            en.fadedBurst = true;
            const ex0 = this.getEnemyScreenX(idx, total, w);
            this.spawnParticles(ex0, h * 0.54, ['#e2e8f0', '#94a3b8', '#fde047'], 16, 2.4);
          }
          en.alpha = Math.max(0, en.alpha - 0.045);
          en.offY += 0.35;
          if (en.alpha <= 0.01) return;
        } else {
          en.offY *= 0.8;
          en.scale += (1.0 - en.scale) * 0.16;
        }
        if (en.flash > 0) en.flash--;

        const eBob = curHp > 0 ? Math.sin(this.clock * 2.2 + idx * 1.4) * 3 : 0;
        const ex = this.getEnemyScreenX(idx, total, w);
        const ey = h * 0.54 + en.offY - eBob;
        const eSize = baseSize * en.scale * (curHp <= 0 ? (0.85 + en.alpha * 0.15) : 1.0);

        g.save();
        g.globalAlpha = en.alpha;

        g.fillStyle = 'rgba(2, 6, 23, 0.52)';
        g.beginPath();
        g.ellipse(ex, h * 0.58 + baseSize * 0.38, eSize * 0.38, 8, 0, 0, Math.PI * 2);
        g.fill();

        if (curHp > 0 && idx === this.selectedTarget && total > 1) {
          const curY = ey - eSize * 0.52 - 6 + Math.sin(this.clock * 5) * 2.5;
          g.fillStyle = '#fbbf24';
          g.beginPath();
          g.moveTo(ex, curY + 7);
          g.lineTo(ex - 6, curY);
          g.lineTo(ex + 6, curY);
          g.closePath();
          g.fill();
        }

        if (en.flash === 0 || (en.flash % 4) < 2) {
          if (en.canvas) {
            g.drawImage(en.canvas, ex - eSize / 2, ey - eSize / 2, eSize, eSize);
          } else {
            g.fillStyle = '#38bdf8';
            g.beginPath();
            g.arc(ex, ey, 28, 0, Math.PI * 2);
            g.fill();
          }
        }
        g.restore();
      });

      // 属性エフェクトバースト（透明GIFと重なって迫力を増す＆GIF未配置時の補完）
      for (let i = this.spellBursts.length - 1; i >= 0; i--) {
        const sb = this.spellBursts[i];
        sb.life--;
        const t = 1 - sb.life / sb.maxLife;
        const alpha = Math.sin(t * Math.PI);
        g.save();
        g.globalAlpha = Math.max(0, alpha * 0.85);
        g.globalCompositeOperation = 'lighter';

        if (sb.spellId === 'fire') {
          const rad = (18 + sb.tier * 10) * (0.5 + t * 0.9);
          const grd = g.createRadialGradient(sb.x, sb.y, 2, sb.x, sb.y, rad);
          grd.addColorStop(0, '#ffffff');
          grd.addColorStop(0.4, sb.colorSub);
          grd.addColorStop(0.8, sb.colorMain);
          grd.addColorStop(1, 'rgba(239,68,68,0)');
          g.fillStyle = grd;
          g.beginPath();
          g.arc(sb.x, sb.y - t * 14, rad, 0, Math.PI * 2);
          g.fill();
        } else if (sb.spellId === 'blizzard') {
          const len = (20 + sb.tier * 10) * (0.4 + t * 0.8);
          g.strokeStyle = sb.colorSub;
          g.lineWidth = 2 + sb.tier * 0.6;
          for (let k = 0; k < 6; k++) {
            const ang = (k * Math.PI) / 3 + t * 1.2;
            g.beginPath();
            g.moveTo(sb.x, sb.y);
            g.lineTo(sb.x + Math.cos(ang) * len, sb.y + Math.sin(ang) * len);
            g.stroke();
          }
        } else {
          // 回復の光柱
          const colW = 24 + sb.tier * 12;
          const grd = g.createLinearGradient(sb.x, sb.y + 30, sb.x, sb.y - 65);
          grd.addColorStop(0, sb.colorMain);
          grd.addColorStop(0.5, sb.colorSub);
          grd.addColorStop(1, 'rgba(74,222,128,0)');
          g.fillStyle = grd;
          g.fillRect(sb.x - colW / 2, sb.y - 65, colW, 95);
        }

        g.restore();
        if (sb.life <= 0) this.spellBursts.splice(i, 1);
      }

      for (let i = this.particles.length - 1; i >= 0; i--) {
        const pt = this.particles[i];
        pt.x += pt.vx;
        pt.y += pt.vy;
        pt.vy += 0.14;
        pt.life--;
        g.globalAlpha = Math.max(0, pt.life / pt.maxLife);
        g.fillStyle = pt.color;
        g.fillRect(pt.x - pt.size / 2, pt.y - pt.size / 2, pt.size, pt.size);
        if (pt.life <= 0) this.particles.splice(i, 1);
      }
      g.globalAlpha = 1;

      for (let i = this.popups.length - 1; i >= 0; i--) {
        const pop = this.popups[i];
        pop.y += pop.vy;
        pop.vy *= 0.94;
        pop.life--;
        g.globalAlpha = Math.min(1, pop.life / 14);
        g.font = '900 17px sans-serif';
        g.textAlign = 'center';
        g.strokeStyle = '#020617';
        g.lineWidth = 4;
        g.strokeText(pop.text, pop.x, pop.y);
        g.fillStyle = pop.color;
        g.fillText(pop.text, pop.x, pop.y);
        if (pop.life <= 0) this.popups.splice(i, 1);
      }
      g.globalAlpha = 1;

      if (this.flashAlpha > 0.01) {
        g.fillStyle = this.flashColor;
        g.globalAlpha = this.flashAlpha;
        g.fillRect(0, 0, w, h);
        this.flashAlpha *= 0.86;
        g.globalAlpha = 1;
      }

      g.restore();
      this.rafId = requestAnimationFrame(() => this.loop());
    }
  }

  global.Battle3DSEngine = Battle3DSEngine;
})(window);