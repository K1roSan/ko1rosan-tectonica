'use strict';

// =========================================================================
// 流転の大地 - Aether Tectonica : 複数敵＆パーティ対応 JRPGバトル演出エンジン
// 配置パス: ko1rosan-tectonica/js/battle_3ds.js
// =========================================================================
(function (global) {
  const EFFECT_GITHUB_BASE = 'https://raw.githubusercontent.com/K1roSan/ko1rosan-tectonica/main/assets/effects/';
  const EFFECT_GITHUB_ALT = 'https://raw.githubusercontent.com/K1roSan/ko1rosan-tectonica/main/effects/';
  const BG_GITHUB_BASE = 'https://raw.githubusercontent.com/K1roSan/ko1rosan-tectonica/main/assets/backgrounds/';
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
      this.bgCache = {};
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
      this.gifBlobs = {};
      this.gifUrls = {};

      // 透明GIFアニメーション重ね掛け用オーバーレイ層を自動生成
      this.gifLayer = null;
      if (canvas && canvas.parentElement) {
        let layer = canvas.parentElement.querySelector('.battle-gif-layer');
        if (!layer) {
          layer = document.createElement('div');
          layer.className = 'battle-gif-layer';
          layer.style.cssText = 'position:absolute;inset:0;pointer-events:none;overflow:hidden;z-index:20;';
          canvas.parentElement.appendChild(layer);
        }
        this.gifLayer = layer;
      }

      // 4種類の魔法GIFを起動時にプリロードして発動時の遅延をなくす
      this.preloadEffectGifs();
    }

    getGifCandidateUrls(file) {
      const isSandboxPreview =
        window.location.protocol === 'about:' ||
        window.location.protocol === 'blob:' ||
        window.location.hostname.includes('googleusercontent') ||
        window.location.hostname.includes('gemini');
      const list = [];
      if (!isSandboxPreview) {
        list.push(`./assets/effects/${file}`, `./effects/${file}`);
      }
      list.push(`${EFFECT_GITHUB_BASE}${file}`, `${EFFECT_GITHUB_ALT}${file}`);
      return list;
    }

    preloadEffectGifs() {
      Object.entries(SPELL_GIF_FILES).forEach(([key, file]) => {
        const candidates = this.getGifCandidateUrls(file);
        const tryFetch = (idx) => {
          if (idx >= candidates.length) return;
          const url = candidates[idx];
          fetch(`${url}?v=20261213_giffix2`, { mode: 'cors' })
            .then(res => {
              if (!res.ok) throw new Error('not found');
              return res.arrayBuffer();
            })
            .then(buf => {
              const head = new Uint8Array(buf, 0, Math.min(3, buf.byteLength));
              // GIFマジックナンバー ('G','I','F') を検証して壊れたレスポンスを除外
              if (head.length < 3 || head[0] !== 0x47 || head[1] !== 0x49 || head[2] !== 0x46) {
                throw new Error('not a gif');
              }
              this.gifBlobs[key] = new Blob([buf], { type: 'image/gif' });
              this.gifUrls[key] = url;
            })
            .catch(() => tryFetch(idx + 1));
        };
        tryFetch(0);
      });
    }

    getGifStatus() {
      const out = {};
      Object.keys(SPELL_GIF_FILES).forEach(k => {
        out[k] = !!this.gifBlobs[k];
      });
      return out;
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
      this.preloadBiomeBg(this.biome);

      if (!this.rafId) this.loop();
    }

    preloadBiomeBg(biome) {
      if (this.bgCache[biome] !== undefined) return;
      this.bgCache[biome] = null;
      const candidates = [
        `./assets/backgrounds/bg_${biome}.jpg`,
        `./assets/backgrounds/bg_${biome}.png`,
        `${BG_GITHUB_BASE}bg_${biome}.jpg`,
        `${BG_GITHUB_BASE}bg_${biome}.png`
      ];
      let idx = 0;
      const tryNext = () => {
        if (idx >= candidates.length) return;
        const img = new Image();
        img.crossOrigin = 'anonymous';
        img.onload = () => { this.bgCache[biome] = img; };
        img.onerror = tryNext;
        img.src = candidates[idx++];
      };
      tryNext();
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

    spawnPopup(x, y, text, color, style = 'normal') {
      this.popups.push({ x, y, text, color, style, vy: style === 'heroHit' ? -1.1 : -1.4, life: 44, maxLife: 44 });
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
        en.flash = 16;
        en.offY = -10;
        en.scale = 0.9;
      }
      this.shakeTime = 10;
      this.shakePower = 5;
      this.spawnParticles(ex, h * 0.52, ['#fde047', '#ffffff', '#f97316'], 18, 3.6);
      this.spawnPopup(ex, h * 0.28, `-${dmg}`, '#fde047');
    }

    // 透明GIFをステージ上の指定座標に重ねて再生する（プリロード済Blobで遅延ゼロ再生）
    spawnGifOverlay(spellKey, canvasX, canvasY, sizePx, durationMs, blendMode = 'normal') {
      if (!this.gifLayer || !SPELL_GIF_FILES[spellKey]) return;
      const w = this.canvas.width || 580;
      const h = this.canvas.height || 148;
      const file = SPELL_GIF_FILES[spellKey];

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
        mix-blend-mode:${blendMode};
        opacity:0.98;
      `;

      let objectUrl = null;
      if (this.gifBlobs[spellKey]) {
        // Blobから都度ObjectURLを発行することで、通信待ちゼロ＆必ず1コマ目から再生する
        objectUrl = URL.createObjectURL(this.gifBlobs[spellKey]);
        img.src = objectUrl;
      } else {
        const bust = `?t=${Date.now()}_${Math.floor(Math.random() * 9999)}`;
        const candidates = this.gifUrls[spellKey]
          ? [this.gifUrls[spellKey]]
          : this.getGifCandidateUrls(file);
        let cIdx = 0;
        img.onerror = () => {
          if (cIdx < candidates.length) {
            img.src = `${candidates[cIdx++]}${bust}`;
          } else {
            img.remove();
          }
        };
        img.src = `${candidates[cIdx++]}${bust}`;
      }
      this.gifLayer.appendChild(img);

      let removed = false;
      const removeLater = () => {
        if (removed) return;
        removed = true;
        img.remove();
        if (objectUrl) URL.revokeObjectURL(objectUrl);
      };

      if (objectUrl) {
        this.pendingTimers.push(setTimeout(removeLater, durationMs));
      } else {
        // プリロード未完了時は読込完了後から表示時間をカウント（最大2.2秒で確実に片付け）
        const fallbackMax = setTimeout(removeLater, Math.max(durationMs + 1000, 2200));
        this.pendingTimers.push(fallbackMax);
        img.onload = () => {
          this.pendingTimers.push(setTimeout(removeLater, durationMs));
        };
      }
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
        this.spawnGifOverlay('circle', pt.x, pt.y + (isHeal ? 6 : 16), 88 + tier * 20, Math.min(totalDuration, 950), 'normal');
        this.spawnParticles(pt.x, pt.y + 10, palette.cols, 8 + tier * 5, 2.2);
      });

      // 2. 習熟度に応じた時間差・多重重ね掛け発動（透明GIF + 属性バースト + 画面演出）
      for (let step = 0; step < layers; step++) {
        const delay = castDelay + step * layerInterval;
        const tid = setTimeout(() => {
          if (!this.active) return;
          const scalePx = (92 + tier * 20) + step * 16;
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
            this.spawnGifOverlay(isHeal ? 'heal' : spellId, fxX, fxY, scalePx, gifDuration, 'normal');
            this.spawnSpellBurst(fxX, fxY, isHeal ? 'heal' : spellId, palette, tier);
            this.spawnParticles(fxX, fxY, palette.cols, 14 + tier * 7, 3.0 + tier * 0.6);

            if (step === 0) {
              if (isHeal) {
                this.spawnPopup(w * 0.5, h * 0.66, `+${val}`, palette.txt, 'heal');
              } else {
                const en = this.enemies[pt.idx];
                if (en) { en.flash = 16; en.offY = -9; }
                this.spawnPopup(pt.x, h * 0.28, `-${val}`, palette.txt, 'enemyHit');
              }
            }
          });
        }, delay);
        this.pendingTimers.push(tid);
      }

      return totalDuration;
    }

    playEnemyAttack(attackerIdx, targetName, dmg, isHero = null) {
      const w = this.canvas.width || 580;
      const h = this.canvas.height || 148;
      const en = this.enemies[attackerIdx];
      if (en) {
        en.scale = 1.22;
        en.offY = 10;
      }
      const hitHero = isHero !== null ? !!isHero : (targetName === 'hero' || targetName === '主人公' || targetName === 'Hero');
      this.shakeTime = hitHero ? 14 : 10;
      this.shakePower = hitHero ? 7 : 5;
      if (hitHero) {
        // 主人公被弾時は深紅のフラッシュ＋重厚なセリフ体イタリックの赤数字のみで表現
        this.flashColor = '#dc2626';
        this.flashAlpha = 0.24;
        this.spawnParticles(w * 0.5, h * 0.84, ['#ef4444', '#991b1b', '#fca5a5'], 20, 3.6);
        this.spawnPopup(w * 0.5, h * 0.74, `-${dmg}`, '#ff4d4d', 'heroHit');
      } else {
        // 仲間被弾時は朱オレンジのシャープなイタリック数字＋少しオフセットした位置で表現
        const offX = w * (0.38 + Math.random() * 0.24);
        this.spawnParticles(offX, h * 0.82, ['#fb923c', '#f97316', '#fed7aa'], 14, 3.0);
        this.spawnPopup(offX, h * 0.76, `-${dmg}`, '#fb923c', 'allyHit');
      }
    }

    playScoutResult(targetIdx, success, label = null) {
      const w = this.canvas.width || 580;
      const h = this.canvas.height || 148;
      const ex = this.getEnemyScreenX(targetIdx, this.enemies.length, w);
      if (success) {
        this.spawnParticles(ex, h * 0.5, ['#f472b6', '#fbcfe8', '#fde047'], 30, 4.0);
        this.spawnPopup(ex, h * 0.26, label || '契約成功！', '#f472b6', 'normal');
      } else {
        this.spawnParticles(ex, h * 0.5, ['#94a3b8', '#cbd5e1'], 12, 2.2);
        this.spawnPopup(ex, h * 0.26, label || '警戒された…', '#cbd5e1', 'normal');
      }
    }

    playVictory() {
      const w = this.canvas.width || 580;
      const h = this.canvas.height || 148;
      this.spawnParticles(w * 0.5, h * 0.52, ['#fbbf24', '#fef08a', '#38bdf8'], 32, 4.0);
    }

    drawBackdrop(g, w, h) {
      // カスタム背景画像が配置されていれば最優先で描画
      const customBg = this.bgCache[this.biome];
      if (customBg) {
        const scale = Math.max(w / customBg.width, h / customBg.height);
        const dw = customBg.width * scale;
        const dh = customBg.height * scale;
        g.drawImage(customBg, (w - dw) / 2, (h - dh) / 2, dw, dh);
        const vig = g.createRadialGradient(w * 0.5, h * 0.5, w * 0.25, w * 0.5, h * 0.5, w * 0.68);
        vig.addColorStop(0, 'rgba(0,0,0,0)');
        vig.addColorStop(1, 'rgba(2,6,23,0.45)');
        g.fillStyle = vig;
        g.fillRect(0, 0, w, h);
        return;
      }

      const horizon = Math.floor(h * 0.52);
      const themes = {
        grass:    { skyTop: '#0f2557', skyMid: '#2563eb', skyBot: '#93c5fd', sun: '#fef08a', mtFar: '#475569', mtNear: '#1e4620', hill: '#166534', gndTop: '#4d7c0f', gndBot: '#14532d', fog: 'rgba(186,230,253,0.48)', mote: '#fef9c3' },
        flowers:  { skyTop: '#1d4ed8', skyMid: '#60a5fa', skyBot: '#dbeafe', sun: '#fef08a', mtFar: '#64748b', mtNear: '#15803d', hill: '#22c55e', gndTop: '#65a30d', gndBot: '#166534', fog: 'rgba(219,234,254,0.52)', mote: '#fbcfe8' },
        forest:   { skyTop: '#022c22', skyMid: '#065f46', skyBot: '#34d399', sun: '#a7f3d0', mtFar: '#064e3b', mtNear: '#022c22', hill: '#052e16', gndTop: '#15803d', gndBot: '#052e16', fog: 'rgba(52,211,153,0.34)', mote: '#bbf7d0' },
        desert:   { skyTop: '#7c2d12', skyMid: '#d97706', skyBot: '#fde68a', sun: '#fffbeb', mtFar: '#9a3412', mtNear: '#b45309', hill: '#d97706', gndTop: '#f59e0b', gndBot: '#92400e', fog: 'rgba(253,230,138,0.46)', mote: '#fef3c7' },
        wasteland:{ skyTop: '#1c1917', skyMid: '#57534e', skyBot: '#a8a29e', sun: '#fdba74', mtFar: '#44403c', mtNear: '#292524', hill: '#57534e', gndTop: '#78716c', gndBot: '#292524', fog: 'rgba(168,162,158,0.42)', mote: '#d6d3d1' },
        mountain: { skyTop: '#0f172a', skyMid: '#334155', skyBot: '#94a3b8', sun: '#e2e8f0', mtFar: '#334155', mtNear: '#1e293b', hill: '#475569', gndTop: '#64748b', gndBot: '#1e293b', fog: 'rgba(203,213,225,0.42)', mote: '#e2e8f0' },
        snow:     { skyTop: '#1e293b', skyMid: '#64748b', skyBot: '#e2e8f0', sun: '#ffffff', mtFar: '#94a3b8', mtNear: '#64748b', hill: '#cbd5e1', gndTop: '#f1f5f9', gndBot: '#94a3b8', fog: 'rgba(241,245,249,0.58)', mote: '#ffffff' },
        volcano:  { skyTop: '#1c0404', skyMid: '#7f1d1d', skyBot: '#ef4444', sun: '#fb923c', mtFar: '#450a0a', mtNear: '#290606', hill: '#1c1917', gndTop: '#44403c', gndBot: '#0c0a09', fog: 'rgba(239,68,68,0.36)', mote: '#fb923c' },
        dungeon:  { skyTop: '#020617', skyMid: '#0f172a', skyBot: '#1e293b', sun: '#f97316', mtFar: '#0f172a', mtNear: '#1e293b', hill: '#0f172a', gndTop: '#334155', gndBot: '#0f172a', fog: 'rgba(15,23,42,0.65)', mote: '#fdba74' }
      };
      const th = themes[this.biome] || themes.grass;

      // 1. 空の3段階グラデーション
      const skyGrad = g.createLinearGradient(0, 0, 0, horizon);
      skyGrad.addColorStop(0, th.skyTop);
      skyGrad.addColorStop(0.58, th.skyMid);
      skyGrad.addColorStop(1, th.skyBot);
      g.fillStyle = skyGrad;
      g.fillRect(0, 0, w, horizon);

      if (this.biome === 'dungeon') {
        // 地下迷宮：奥行きのある石造りアーチ回廊と揺らめく壁松明
        g.fillStyle = '#0b1120';
        for (let y = 0; y < horizon; y += 14) {
          g.fillRect(0, y, w, 1);
        }
        const archCount = 5;
        const archW = w / archCount;
        for (let i = 0; i < archCount; i++) {
          const ax = i * archW;
          // 暗い奥の窪みアーチ
          g.fillStyle = '#020617';
          g.beginPath();
          g.arc(ax + archW * 0.5, horizon * 0.55, archW * 0.28, Math.PI, 0);
          g.lineTo(ax + archW * 0.78, horizon);
          g.lineTo(ax + archW * 0.22, horizon);
          g.closePath();
          g.fill();

          // 左右の石柱
          g.fillStyle = '#1e293b';
          g.fillRect(ax + 4, 0, 18, horizon);
          g.fillStyle = '#334155';
          g.fillRect(ax + 6, 0, 5, horizon);

          // 壁松明の暖かい光輪と炎
          const tx = ax + 13;
          const ty = horizon * 0.46;
          const fl = Math.sin(this.clock * 7 + i * 2.1) * 2;
          const glow = g.createRadialGradient(tx, ty, 2, tx, ty, 34 + fl);
          glow.addColorStop(0, 'rgba(251, 146, 60, 0.55)');
          glow.addColorStop(0.5, 'rgba(234, 88, 12, 0.18)');
          glow.addColorStop(1, 'rgba(234, 88, 12, 0)');
          g.fillStyle = glow;
          g.beginPath();
          g.arc(tx, ty, 34 + fl, 0, Math.PI * 2);
          g.fill();

          g.fillStyle = '#f97316';
          g.beginPath();
          g.arc(tx, ty, 3.8 + fl * 0.25, 0, Math.PI * 2);
          g.fill();
          g.fillStyle = '#fef08a';
          g.beginPath();
          g.arc(tx, ty - 1, 1.8, 0, Math.PI * 2);
          g.fill();
        }
      } else {
        // 太陽／月の光輪
        const sunX = w * 0.76;
        const sunY = horizon * 0.34;
        const sunHalo = g.createRadialGradient(sunX, sunY, 4, sunX, sunY, 54);
        sunHalo.addColorStop(0, th.sun);
        sunHalo.addColorStop(0.3, 'rgba(255,255,255,0.28)');
        sunHalo.addColorStop(1, 'rgba(255,255,255,0)');
        g.fillStyle = sunHalo;
        g.beginPath();
        g.arc(sunX, sunY, 54, 0, Math.PI * 2);
        g.fill();

        // ゆっくり流れる雲
        g.fillStyle = this.biome === 'volcano' ? 'rgba(127, 29, 29, 0.45)' : 'rgba(255, 255, 255, 0.22)';
        for (let i = 0; i < 4; i++) {
          const cx = ((i * 175 + this.clock * (3 + i * 0.6)) % (w + 140)) - 70;
          const cy = 14 + (i % 2) * 16;
          g.beginPath();
          g.ellipse(cx, cy, 38 + (i % 3) * 10, 8, 0, 0, Math.PI * 2);
          g.ellipse(cx + 20, cy - 4, 24, 7, 0, 0, Math.PI * 2);
          g.fill();
        }

        // 遠景の山脈（ギザギザ稜線）
        g.fillStyle = th.mtFar;
        g.beginPath();
        g.moveTo(0, horizon);
        for (let x = 0; x <= w + 28; x += 28) {
          const peak = 24 + Math.sin(x * 0.018 + 0.6) * 15 + Math.cos(x * 0.052) * 9;
          g.lineTo(x, horizon - peak);
        }
        g.lineTo(w, horizon);
        g.closePath();
        g.fill();

        // 中景の丘・樹林帯シルエット
        g.fillStyle = th.mtNear;
        g.beginPath();
        g.moveTo(0, horizon);
        for (let x = 0; x <= w + 18; x += 18) {
          const ridge = this.biome === 'desert'
            ? 10 + Math.sin(x * 0.024) * 7
            : 12 + Math.cos(x * 0.045) * 6 + ((x % 36 === 0) ? 4 : 0);
          g.lineTo(x, horizon - ridge);
        }
        g.lineTo(w, horizon);
        g.closePath();
        g.fill();

        // 森・草原の木立シルエットまたは木漏れ日
        if (this.biome === 'forest' || this.biome === 'grass' || this.biome === 'flowers') {
          g.fillStyle = th.hill;
          const step = this.biome === 'forest' ? 16 : 34;
          for (let x = 6; x < w; x += step) {
            const thH = this.biome === 'forest' ? (16 + (x * 7) % 14) : (9 + (x * 5) % 9);
            g.beginPath();
            g.moveTo(x, horizon - thH);
            g.lineTo(x - 8, horizon + 1);
            g.lineTo(x + 8, horizon + 1);
            g.closePath();
            g.fill();
          }
          if (this.biome === 'forest') {
            // 斜めの木漏れ日シャフト
            g.save();
            g.fillStyle = 'rgba(167, 243, 208, 0.08)';
            for (let i = 0; i < 3; i++) {
              const bx = 90 + i * 185;
              g.beginPath();
              g.moveTo(bx, 0);
              g.lineTo(bx + 36, 0);
              g.lineTo(bx - 30, h);
              g.lineTo(bx - 76, h);
              g.closePath();
              g.fill();
            }
            g.restore();
          }
        }
      }

      // 2. 地面ベースグラデーション
      const gndGrad = g.createLinearGradient(0, horizon, 0, h);
      gndGrad.addColorStop(0, th.gndTop);
      gndGrad.addColorStop(1, th.gndBot);
      g.fillStyle = gndGrad;
      g.fillRect(0, horizon, w, h - horizon);

      // 3. 32bit地形タイルを遠近パース（モード7風）で地面へ投影
      if (this.groundTex) {
        g.save();
        const gndH = h - horizon;
        const strips = 14;
        for (let s = 0; s < strips; s++) {
          const t0 = s / strips;
          const t1 = (s + 1) / strips;
          const sy = horizon + Math.floor(t0 * t0 * gndH);
          const syNext = horizon + Math.ceil(t1 * t1 * gndH);
          const sh = Math.max(1, syNext - sy);
          const depth = 0.35 + t1 * 1.45;
          const tileW = Math.max(18, Math.floor(42 * depth));
          const offsetX = -Math.floor(((w * 0.5) % tileW));
          g.globalAlpha = 0.24 + t1 * 0.36;
          for (let x = offsetX; x < w + tileW; x += tileW) {
            g.drawImage(this.groundTex, x, sy, tileW + 1, sh + 1);
          }
        }
        g.restore();
      } else {
        // テクスチャ未読込時でも奥行きラインを入れて立体感を出す
        g.save();
        g.strokeStyle = 'rgba(255,255,255,0.08)';
        for (let i = 1; i <= 5; i++) {
          const y = horizon + Math.pow(i / 5, 1.8) * (h - horizon);
          g.beginPath();
          g.moveTo(0, y);
          g.lineTo(w, y);
          g.stroke();
        }
        g.restore();
      }

      // 4. 地平線の霧ブレンド（空と地面の境界を自然になじませる）
      const fogGrad = g.createLinearGradient(0, horizon - 14, 0, horizon + 20);
      fogGrad.addColorStop(0, 'rgba(0,0,0,0)');
      fogGrad.addColorStop(0.45, th.fog);
      fogGrad.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = fogGrad;
      g.fillRect(0, horizon - 14, w, 34);

      // 5. 空気中の光粒・ホタル・雪・火の粉
      g.save();
      g.fillStyle = th.mote;
      for (let i = 0; i < 12; i++) {
        const mx = (i * 53 + Math.sin(this.clock * 0.8 + i) * 24 + w) % w;
        const speedY = this.biome === 'volcano' ? -14 : (this.biome === 'snow' ? 16 : -5);
        const my = ((i * 29 + this.clock * speedY) % h + h) % h;
        g.globalAlpha = 0.25 + 0.35 * Math.abs(Math.sin(this.clock * 1.5 + i));
        g.fillRect(mx, my, 2, 2);
      }
      g.restore();

      // 6. 四隅のソフトビネット（画面に締まりを出す）
      const vig = g.createRadialGradient(w * 0.5, h * 0.52, w * 0.28, w * 0.5, h * 0.52, w * 0.65);
      vig.addColorStop(0, 'rgba(0,0,0,0)');
      vig.addColorStop(1, 'rgba(2,6,23,0.48)');
      g.fillStyle = vig;
      g.fillRect(0, 0, w, h);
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

      // 地面に展開する魔方陣（無回転・古代ルーンが静かに発光・脈動）
      for (let i = this.magicCircles.length - 1; i >= 0; i--) {
        const mc = this.magicCircles[i];
        mc.life--;
        const prog = 1 - mc.life / mc.maxLife;
        const expand = Math.min(1, prog * 5.2);
        const fade = mc.life < 16 ? mc.life / 16 : 1;
        const pulse = 0.78 + 0.22 * Math.sin(this.clock * 4 + i);
        const r = mc.maxRadius * expand;

        g.save();
        g.translate(mc.x, mc.y);
        g.scale(1, 0.44); // 地面に張り付く遠近感

        // 発光ベース
        const grd = g.createRadialGradient(0, 0, r * 0.1, 0, 0, r * 1.2);
        grd.addColorStop(0, mc.colorSub);
        grd.addColorStop(0.55, mc.colorMain);
        grd.addColorStop(1, 'rgba(0,0,0,0)');
        g.fillStyle = grd;
        g.globalAlpha = 0.34 * fade * pulse;
        g.beginPath();
        g.arc(0, 0, r * 1.2, 0, Math.PI * 2);
        g.fill();

        // 外周リング & 無回転の六芒星（熟練度で二重・三重化）
        g.globalAlpha = 0.92 * fade * pulse;
        g.strokeStyle = mc.colorMain;
        g.lineWidth = 2.2;
        g.beginPath();
        g.arc(0, 0, r, 0, Math.PI * 2);
        g.stroke();

        g.strokeStyle = mc.colorSub;
        g.lineWidth = 1.6;
        for (let k = 0; k < 2; k++) {
          g.beginPath();
          for (let p = 0; p < 3; p++) {
            const ang = (p * Math.PI * 2) / 3 - Math.PI / 2 + k * Math.PI;
            const px = Math.cos(ang) * r * 0.86;
            const py = Math.sin(ang) * r * 0.86;
            if (p === 0) g.moveTo(px, py);
            else g.lineTo(px, py);
          }
          g.closePath();
          g.stroke();
        }

        // ティア2以上：内輪の結界円
        if (mc.tier >= 2) {
          g.strokeStyle = mc.colorMain;
          g.lineWidth = 1.8;
          g.setLineDash([5, 4]);
          g.beginPath();
          g.arc(0, 0, r * 0.62, 0, Math.PI * 2);
          g.stroke();
          g.setLineDash([]);
        }

        // ティア3（上級）：外側の古代ルーン大輪
        if (mc.tier >= 3) {
          g.strokeStyle = mc.colorSub;
          g.lineWidth = 2;
          g.setLineDash([7, 5]);
          g.beginPath();
          g.arc(0, 0, r * 1.24, 0, Math.PI * 2);
          g.stroke();
          g.setLineDash([]);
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
        g.save();
        g.globalAlpha = Math.min(1, pop.life / 14);
        g.textAlign = 'center';

        if (pop.style === 'heroHit') {
          // 主人公への被弾：重みのある深紅のセリフ体イタリック＋強い揺らぎと黒縁＋赤グロー
          const jitterX = pop.life > 32 ? (Math.random() - 0.5) * 4 : 0;
          g.font = 'italic 900 24px Georgia, "Times New Roman", serif';
          g.shadowColor = 'rgba(220, 38, 38, 0.85)';
          g.shadowBlur = 10;
          g.strokeStyle = '#2b0505';
          g.lineWidth = 5;
          g.strokeText(pop.text, pop.x + jitterX, pop.y);
          g.fillStyle = pop.color;
          g.fillText(pop.text, pop.x + jitterX, pop.y);
        } else if (pop.style === 'allyHit') {
          // 仲間への被弾：オレンジ系のシャープなイタリック
          g.font = 'italic 800 19px "Trebuchet MS", sans-serif';
          g.strokeStyle = '#1c0f05';
          g.lineWidth = 4;
          g.strokeText(pop.text, pop.x, pop.y);
          g.fillStyle = pop.color;
          g.fillText(pop.text, pop.x, pop.y);
        } else if (pop.style === 'heal') {
          // 回復：明るく柔らかい丸みのある書体＋緑のグロー
          g.font = '700 20px Georgia, serif';
          g.shadowColor = 'rgba(74, 222, 128, 0.8)';
          g.shadowBlur = 8;
          g.strokeStyle = '#052e16';
          g.lineWidth = 4;
          g.strokeText(pop.text, pop.x, pop.y);
          g.fillStyle = pop.color;
          g.fillText(pop.text, pop.x, pop.y);
        } else {
          // 敵へのダメージ・通常演出：力強い太字サンセリフ
          g.font = '900 18px sans-serif';
          g.strokeStyle = '#020617';
          g.lineWidth = 4;
          g.strokeText(pop.text, pop.x, pop.y);
          g.fillStyle = pop.color;
          g.fillText(pop.text, pop.x, pop.y);
        }
        g.restore();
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