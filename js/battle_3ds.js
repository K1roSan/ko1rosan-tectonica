'use strict';

// =========================================================================
// 流転の大地 - Aether Tectonica : クラシックJRPG 2Dバトル演出エンジン
// 配置パス: ko1rosan-tectonica/js/battle_3ds.js
// =========================================================================
(function (global) {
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
      this.enemyCanvas = null;

      this.shakeTime = 0;
      this.shakePower = 0;
      this.enemyOffX = 0;
      this.enemyOffY = 0;
      this.enemyScale = 1.0;
      this.enemyFlash = 0;

      this.particles = [];
      this.popups = [];
    }

    start(opts) {
      if (!this.ready) return;
      this.active = true;
      this.clock = 0;
      this.biome = opts.biome || 'grass';
      this.groundTex = opts.groundTex || null;
      this.enemyCanvas = opts.enemyCanvas || null;

      this.shakeTime = 0;
      this.enemyOffX = 0;
      this.enemyOffY = 0;
      this.enemyScale = 1.0;
      this.enemyFlash = 0;
      this.particles = [];
      this.popups = [];

      if (!this.rafId) this.loop();
    }

    stop() {
      this.active = false;
      if (this.rafId) {
        cancelAnimationFrame(this.rafId);
        this.rafId = null;
      }
      this.particles = [];
      this.popups = [];
    }

    spawnParticles(x, y, colors, count = 20, speed = 3.2) {
      for (let i = 0; i < count; i++) {
        const ang = Math.random() * Math.PI * 2;
        const spd = (0.3 + Math.random() * 0.9) * speed;
        this.particles.push({
          x, y,
          vx: Math.cos(ang) * spd,
          vy: Math.sin(ang) * spd - 1.2,
          size: 3 + Math.random() * 4,
          color: colors[i % colors.length],
          life: 24 + Math.floor(Math.random() * 14),
          maxLife: 38
        });
      }
    }

    spawnPopup(x, y, text, color = '#fde047') {
      this.popups.push({
        x, y, text, color,
        vy: -1.3,
        life: 44,
        maxLife: 44
      });
    }

    playPlayerAttack(dmg) {
      this.enemyFlash = 14;
      this.enemyOffY = -8;
      this.shakeTime = 10;
      this.shakePower = 5;
      const w = this.canvas.width || 560;
      const h = this.canvas.height || 136;
      this.spawnParticles(w * 0.5, h * 0.52, ['#fef08a', '#ffffff', '#f59e0b'], 22, 3.8);
      this.spawnPopup(w * 0.5, h * 0.32, `-${dmg}`, '#fde047');
    }

    playPlayerMagic(spellId, val, isHeal = false) {
      const w = this.canvas.width || 560;
      const h = this.canvas.height || 136;
      if (isHeal) {
        this.spawnParticles(w * 0.5, h * 0.55, ['#4ade80', '#bbf7d0', '#fef08a'], 24, 2.8);
        this.spawnPopup(w * 0.5, h * 0.32, `HP +${val}`, '#4ade80');
      } else {
        const cols = spellId === 'blizzard'
          ? ['#38bdf8', '#e0f2fe', '#7dd3fc']
          : ['#f97316', '#fde047', '#ef4444'];
        const txtCol = spellId === 'blizzard' ? '#7dd3fc' : '#fb923c';
        this.enemyFlash = 16;
        this.enemyOffY = -10;
        this.shakeTime = 12;
        this.shakePower = 6;
        this.spawnParticles(w * 0.5, h * 0.52, cols, 28, 4.2);
        this.spawnPopup(w * 0.5, h * 0.32, `-${val}`, txtCol);
      }
    }

    playEnemyAttack(dmg) {
      this.enemyScale = 1.24;
      this.enemyOffY = 12;
      this.shakeTime = 14;
      this.shakePower = 7;
      const w = this.canvas.width || 560;
      const h = this.canvas.height || 136;
      this.spawnParticles(w * 0.5, h * 0.65, ['#ef4444', '#fca5a5', '#f97316'], 18, 3.5);
      this.spawnPopup(w * 0.5, h * 0.72, `-${dmg} ダメージ！`, '#f87171');
    }

    playVictory() {
      const w = this.canvas.width || 560;
      const h = this.canvas.height || 136;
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
        g.fillStyle = '#0f172a';
        for (let i = 0; i < 6; i++) {
          const px = i * 105 + 15;
          g.fillRect(px, 0, 24, horizon);
          const flicker = Math.sin(this.clock * 8 + i) * 1.5;
          g.fillStyle = '#f97316';
          g.beginPath();
          g.arc(px + 12, horizon * 0.48, 4.5 + flicker * 0.3, 0, Math.PI * 2);
          g.fill();
          g.fillStyle = '#0f172a';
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
      const w = this.canvas.width || 560;
      const h = this.canvas.height || 136;
      this.clock += 0.04;

      this.enemyOffX *= 0.8;
      this.enemyOffY *= 0.8;
      this.enemyScale += (1.0 - this.enemyScale) * 0.16;

      g.save();
      g.imageSmoothingEnabled = false;
      g.clearRect(0, 0, w, h);

      if (this.shakeTime > 0) {
        this.shakeTime--;
        g.translate((Math.random() - 0.5) * this.shakePower * 2, (Math.random() - 0.5) * this.shakePower * 2);
      }

      this.drawBackdrop(g, w, h);

      // 中央にモンスターを堂々と正面配置
      const eBob = Math.sin(this.clock * 2.2) * 3.5;
      const ex = w * 0.5 + this.enemyOffX;
      const ey = h * 0.54 + this.enemyOffY - eBob;
      const eSize = 96 * this.enemyScale;

      g.fillStyle = 'rgba(2, 6, 23, 0.52)';
      g.beginPath();
      g.ellipse(ex, h * 0.58 + 38, 38 * this.enemyScale, 9, 0, 0, Math.PI * 2);
      g.fill();

      if (this.enemyFlash > 0) this.enemyFlash--;
      if (this.enemyFlash === 0 || (this.enemyFlash % 4) < 2) {
        if (this.enemyCanvas) {
          g.drawImage(this.enemyCanvas, ex - eSize / 2, ey - eSize / 2, eSize, eSize);
        } else {
          g.fillStyle = '#38bdf8';
          g.beginPath();
          g.arc(ex, ey, 32, 0, Math.PI * 2);
          g.fill();
        }
      }

      // パーティクル演出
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

      // ダメージ・回復ポップアップ
      for (let i = this.popups.length - 1; i >= 0; i--) {
        const pop = this.popups[i];
        pop.y += pop.vy;
        pop.vy *= 0.94;
        pop.life--;
        g.globalAlpha = Math.min(1, pop.life / 14);
        g.font = '900 19px sans-serif';
        g.textAlign = 'center';
        g.strokeStyle = '#020617';
        g.lineWidth = 4;
        g.strokeText(pop.text, pop.x, pop.y);
        g.fillStyle = pop.color;
        g.fillText(pop.text, pop.x, pop.y);
        if (pop.life <= 0) this.popups.splice(i, 1);
      }
      g.globalAlpha = 1;

      g.restore();
      this.rafId = requestAnimationFrame(() => this.loop());
    }
  }

  global.Battle3DSEngine = Battle3DSEngine;
})(window);