'use strict';

// =========================================================================
// 流転の大地 - Aether Tectonica : FF 3DS風 3Dバトルエンジン (js/battle_3ds.js)
// 配置パス: ko1rosan-tectonica/js/battle_3ds.js
// =========================================================================
(function (global) {
  class Battle3DSEngine {
    constructor(canvas) {
      this.canvas = canvas;
      this.ready = false;
      this.active = false;
      this.scene = null;
      this.camera = null;
      this.renderer = null;
      this.rafId = null;

      this.playerMesh = null;
      this.playerShadow = null;
      this.enemyMesh = null;
      this.enemyShadow = null;
      this.groundMesh = null;
      this.skyLight = null;
      this.dirLight = null;
      this.propsGroup = null;
      this.fxParticles = [];
      this.floatingTexts = [];

      // カメラ＆アクション演出ステート
      this.clock = 0;
      this.camMode = 'idle'; // 'idle' | 'playerAct' | 'enemyAct' | 'victory'
      this.camTimer = 0;
      this.shakeTime = 0;
      this.shakePower = 0;
      this.playerPos = { x: 2.3, y: 0.95, z: 1.4 };
      this.enemyPos = { x: -2.3, y: 1.25, z: -1.4 };
      this.playerOffset = { x: 0, y: 0, z: 0 };
      this.enemyOffset = { x: 0, y: 0, z: 0 };
      this.enemyFlash = 0;
      this.playerFlash = 0;

      // オーバーレイUI（ダメージ数値表示用）
      this.overlayEl = null;

      if (typeof THREE !== 'undefined' && this.canvas) {
        this.initThree();
      }
    }

    initThree() {
      const w = this.canvas.width || 520;
      const h = this.canvas.height || 230;

      this.scene = new THREE.Scene();
      this.scene.fog = new THREE.FogExp2(0x0f172a, 0.042);

      this.camera = new THREE.PerspectiveCamera(42, w / h, 0.1, 100);
      this.camera.position.set(5.4, 3.4, 5.2);
      this.camera.lookAt(0, 0.9, 0);

      this.renderer = new THREE.WebGLRenderer({
        canvas: this.canvas,
        antialias: true,
        alpha: false
      });
      this.renderer.setSize(w, h, false);
      this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));

      // ライティング
      this.skyLight = new THREE.HemisphereLight(0xe0f2fe, 0x1e293b, 0.95);
      this.scene.add(this.skyLight);

      this.dirLight = new THREE.DirectionalLight(0xfffbeb, 1.15);
      this.dirLight.position.set(6, 12, 8);
      this.scene.add(this.dirLight);

      // アリーナ地面（円形ステージ＋外周リング）
      const groundGeo = new THREE.CylinderGeometry(7.2, 7.6, 0.4, 32);
      const groundMat = new THREE.MeshStandardMaterial({
        color: 0x2d5a27,
        roughness: 0.88,
        metalness: 0.05
      });
      this.groundMesh = new THREE.Mesh(groundGeo, groundMat);
      this.groundMesh.position.y = -0.2;
      this.scene.add(this.groundMesh);

      const ringGeo = new THREE.RingGeometry(6.8, 7.25, 32);
      const ringMat = new THREE.MeshBasicMaterial({
        color: 0xfbbf24,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.35
      });
      const ringMesh = new THREE.Mesh(ringGeo, ringMat);
      ringMesh.rotation.x = -Math.PI / 2;
      ringMesh.position.y = 0.01;
      this.scene.add(ringMesh);

      this.propsGroup = new THREE.Group();
      this.scene.add(this.propsGroup);

      // 接地影ヘルパー
      const makeShadow = (radius) => {
        const sg = new THREE.CircleGeometry(radius, 20);
        const sm = new THREE.MeshBasicMaterial({
          color: 0x020617,
          transparent: true,
          opacity: 0.48
        });
        const m = new THREE.Mesh(sg, sm);
        m.rotation.x = -Math.PI / 2;
        m.position.y = 0.02;
        this.scene.add(m);
        return m;
      };

      this.playerShadow = makeShadow(0.72);
      this.enemyShadow = makeShadow(0.98);

      // プレイヤー立体スプライト（縦横比1:1の板ポリゴン）
      const pGeo = new THREE.PlaneGeometry(1.75, 1.75);
      const pMat = new THREE.MeshBasicMaterial({
        transparent: true,
        alphaTest: 0.1,
        side: THREE.DoubleSide
      });
      this.playerMesh = new THREE.Mesh(pGeo, pMat);
      this.playerMesh.position.set(this.playerPos.x, this.playerPos.y, this.playerPos.z);
      this.scene.add(this.playerMesh);

      // モンスター立体スプライト
      const eGeo = new THREE.PlaneGeometry(2.35, 2.35);
      const eMat = new THREE.MeshBasicMaterial({
        transparent: true,
        alphaTest: 0.1,
        side: THREE.DoubleSide
      });
      this.enemyMesh = new THREE.Mesh(eGeo, eMat);
      this.enemyMesh.position.set(this.enemyPos.x, this.enemyPos.y, this.enemyPos.z);
      this.scene.add(this.enemyMesh);

      // ダメージポップアップ用のHTMLレイヤーを親要素に用意
      const parent = this.canvas.parentElement;
      if (parent) {
        this.overlayEl = document.createElement('div');
        this.overlayEl.style.cssText = 'position:absolute; inset:0; pointer-events:none; overflow:hidden;';
        parent.appendChild(this.overlayEl);
      }

      this.ready = true;
    }

    // 2Dスプライト（Canvas/Image）をThree.jsのドット絵鮮明テクスチャに変換
    makePixelTexture(sourceCanvas, filterCss = 'none', flipX = false) {
      const c = document.createElement('canvas');
      c.width = 128;
      c.height = 128;
      const g = c.getContext('2d');
      g.imageSmoothingEnabled = false;
      if (filterCss && filterCss !== 'none') g.filter = filterCss;
      if (flipX) {
        g.translate(128, 0);
        g.scale(-1, 1);
      }
      if (sourceCanvas) {
        g.drawImage(sourceCanvas, 0, 0, 128, 128);
      } else {
        g.fillStyle = '#38bdf8';
        g.beginPath();
        g.arc(64, 68, 40, 0, Math.PI * 2);
        g.fill();
      }
      const tex = new THREE.CanvasTexture(c);
      tex.magFilter = THREE.NearestFilter;
      tex.minFilter = THREE.NearestFilter;
      tex.needsUpdate = true;
      return tex;
    }

    // バイオームに応じた3Dステージ背景・遠景オブジェクト構築
    applyBiomeTheme(biome) {
      if (!this.ready) return;
      while (this.propsGroup.children.length > 0) {
        this.propsGroup.remove(this.propsGroup.children[0]);
      }

      const themes = {
        grass:    { sky: 0x1e3a5f, fog: 0x1e3a5f, ground: 0x3b7a2a, prop: 0x166534, type: 'tree' },
        forest:   { sky: 0x0b2918, fog: 0x0b2918, ground: 0x1e4d2b, prop: 0x064e3b, type: 'tree' },
        desert:   { sky: 0x78350f, fog: 0x78350f, ground: 0xd97706, prop: 0xb45309, type: 'rock' },
        mountain: { sky: 0x334155, fog: 0x334155, ground: 0x64748b, prop: 0x475569, type: 'rock' },
        snow:     { sky: 0x475569, fog: 0x64748b, ground: 0xe2e8f0, prop: 0xcbd5e1, type: 'rock' },
        volcano:  { sky: 0x450a0a, fog: 0x450a0a, ground: 0x292524, prop: 0xdc2626, type: 'crystal' },
        dungeon:  { sky: 0x090d16, fog: 0x090d16, ground: 0x334155, prop: 0x1e293b, type: 'pillar' }
      };
      const th = themes[biome] || themes.grass;

      this.scene.background = new THREE.Color(th.sky);
      this.scene.fog.color.setHex(th.fog);
      this.groundMesh.material.color.setHex(th.ground);

      // アリーナ外周に3D背景オブジェクト（木・岩山・石柱）を配置して奥行きを出す
      for (let i = 0; i < 12; i++) {
        const ang = (i / 12) * Math.PI * 2;
        const dist = 5.4 + (i % 3) * 0.55;
        const px = Math.cos(ang) * dist;
        const pz = Math.sin(ang) * dist;

        let mesh;
        if (th.type === 'tree') {
          const grp = new THREE.Group();
          const trunk = new THREE.Mesh(
            new THREE.CylinderGeometry(0.14, 0.2, 0.8, 6),
            new THREE.MeshStandardMaterial({ color: 0x5c3a21 })
          );
          trunk.position.y = 0.4;
          const crown = new THREE.Mesh(
            new THREE.ConeGeometry(0.65, 1.5, 7),
            new THREE.MeshStandardMaterial({ color: th.prop })
          );
          crown.position.y = 1.35;
          grp.add(trunk, crown);
          mesh = grp;
        } else if (th.type === 'pillar') {
          mesh = new THREE.Mesh(
            new THREE.BoxGeometry(0.55, 2.2, 0.55),
            new THREE.MeshStandardMaterial({ color: th.prop, roughness: 0.7 })
          );
          mesh.position.y = 1.1;
        } else if (th.type === 'crystal') {
          mesh = new THREE.Mesh(
            new THREE.OctahedronGeometry(0.65, 0),
            new THREE.MeshStandardMaterial({ color: th.prop, emissive: 0x7f1d1d })
          );
          mesh.position.y = 0.7;
        } else {
          mesh = new THREE.Mesh(
            new THREE.ConeGeometry(0.75, 1.4 + (i % 2) * 0.5, 5),
            new THREE.MeshStandardMaterial({ color: th.prop, roughness: 0.9 })
          );
          mesh.position.y = 0.7;
        }
        mesh.position.x = px;
        mesh.position.z = pz;
        this.propsGroup.add(mesh);
      }
    }

    start(opts) {
      if (!this.ready) return;
      this.active = true;
      this.clock = 0;
      this.camMode = 'idle';
      this.camTimer = 0;
      this.shakeTime = 0;
      this.enemyFlash = 0;
      this.playerFlash = 0;
      this.playerOffset = { x: 0, y: 0, z: 0 };
      this.enemyOffset = { x: 0, y: 0, z: 0 };
      this.clearParticles();
      if (this.overlayEl) this.overlayEl.innerHTML = '';

      this.applyBiomeTheme(opts.biome || 'grass');

      // プレイヤー（左奥の敵を向くよう左向き表示）
      if (this.playerMesh.material.map) this.playerMesh.material.map.dispose();
      this.playerMesh.material.map = this.makePixelTexture(
        opts.playerCanvas,
        opts.playerFilter || 'none',
        !!opts.playerFlipX
      );
      this.playerMesh.material.needsUpdate = true;

      // モンスター
      if (this.enemyMesh.material.map) this.enemyMesh.material.map.dispose();
      this.enemyMesh.material.map = this.makePixelTexture(opts.enemyCanvas, 'none', false);
      this.enemyMesh.material.needsUpdate = true;

      if (!this.rafId) this.loop();
    }

    stop() {
      this.active = false;
      if (this.rafId) {
        cancelAnimationFrame(this.rafId);
        this.rafId = null;
      }
      this.clearParticles();
      if (this.overlayEl) this.overlayEl.innerHTML = '';
    }

    clearParticles() {
      for (const p of this.fxParticles) {
        this.scene.remove(p.mesh);
        p.mesh.geometry.dispose();
        p.mesh.material.dispose();
      }
      this.fxParticles = [];
    }

    spawnParticles(x, y, z, colorHex, count = 18, spread = 0.14) {
      if (!this.ready) return;
      for (let i = 0; i < count; i++) {
        const geo = new THREE.SphereGeometry(0.08 + Math.random() * 0.06, 6, 6);
        const mat = new THREE.MeshBasicMaterial({
          color: colorHex,
          transparent: true,
          opacity: 1
        });
        const mesh = new THREE.Mesh(geo, mat);
        mesh.position.set(x, y, z);
        this.scene.add(mesh);
        this.fxParticles.push({
          mesh,
          vx: (Math.random() - 0.5) * spread * 2,
          vy: Math.random() * spread * 1.6 + 0.04,
          vz: (Math.random() - 0.5) * spread * 2,
          life: 28 + Math.floor(Math.random() * 14),
          maxLife: 42
        });
      }
    }

    spawnFloatingDamage(worldPos, text, color = '#fde047') {
      if (!this.ready || !this.overlayEl) return;
      const v = new THREE.Vector3(worldPos.x, worldPos.y + 0.9, worldPos.z);
      v.project(this.camera);
      const w = this.canvas.clientWidth || this.canvas.width;
      const h = this.canvas.clientHeight || this.canvas.height;
      const sx = (v.x * 0.5 + 0.5) * w;
      const sy = (-v.y * 0.5 + 0.5) * h;

      const el = document.createElement('div');
      el.textContent = text;
      el.style.cssText = `
        position:absolute; left:${sx}px; top:${sy}px;
        transform:translate(-50%, -50%);
        font-weight:900; font-size:20px; color:${color};
        text-shadow: 0 2px 0 #020617, -1px -1px 0 #020617, 1px -1px 0 #020617, -1px 1px 0 #020617, 1px 1px 0 #020617;
        transition: transform 0.65s cubic-bezier(0.2, 0.9, 0.3, 1), opacity 0.65s ease;
      `;
      this.overlayEl.appendChild(el);
      requestAnimationFrame(() => {
        el.style.transform = 'translate(-50%, -44px) scale(1.12)';
        el.style.opacity = '0';
      });
      setTimeout(() => { if (el.parentNode) el.parentNode.removeChild(el); }, 680);
    }

    // プレイヤー攻撃・魔法・回復・被弾の3D演出トリガー
    playPlayerAttack(dmg) {
      if (!this.ready) return;
      this.camMode = 'playerAct';
      this.camTimer = 34;
      this.playerOffset = { x: -1.8, y: 0.35, z: -1.1 };
      this.enemyFlash = 14;
      this.shakeTime = 12;
      this.shakePower = 0.16;
      this.spawnParticles(this.enemyPos.x, this.enemyPos.y, this.enemyPos.z, 0xfef08a, 20, 0.16);
      this.spawnFloatingDamage(this.enemyPos, `-${dmg}`, '#fde047');
    }

    playPlayerMagic(spellId, val, isHeal = false) {
      if (!this.ready) return;
      this.camMode = 'playerAct';
      this.camTimer = 38;
      if (isHeal) {
        this.spawnParticles(this.playerPos.x, this.playerPos.y, this.playerPos.z, 0x4ade80, 24, 0.12);
        this.spawnFloatingDamage(this.playerPos, `+${val}`, '#4ade80');
      } else {
        const col = spellId === 'blizzard' ? 0x38bdf8 : 0xf97316;
        const txtCol = spellId === 'blizzard' ? '#7dd3fc' : '#fb923c';
        this.enemyFlash = 16;
        this.shakeTime = 15;
        this.shakePower = 0.2;
        this.spawnParticles(this.enemyPos.x, this.enemyPos.y, this.enemyPos.z, col, 28, 0.19);
        this.spawnFloatingDamage(this.enemyPos, `-${val}`, txtCol);
      }
    }

    playEnemyAttack(dmg) {
      if (!this.ready) return;
      this.camMode = 'enemyAct';
      this.camTimer = 32;
      this.enemyOffset = { x: 1.7, y: 0.3, z: 1.0 };
      this.playerFlash = 14;
      this.shakeTime = 14;
      this.shakePower = 0.22;
      this.spawnParticles(this.playerPos.x, this.playerPos.y, this.playerPos.z, 0xef4444, 18, 0.15);
      this.spawnFloatingDamage(this.playerPos, `-${dmg}`, '#f87171');
    }

    playVictory() {
      if (!this.ready) return;
      this.camMode = 'victory';
      this.camTimer = 60;
      this.spawnParticles(this.enemyPos.x, this.enemyPos.y, this.enemyPos.z, 0xfbbf24, 34, 0.22);
    }

    loop() {
      if (!this.active || !this.ready) return;
      this.clock += 0.03;

      // オフセットのバネ減衰
      this.playerOffset.x *= 0.84;
      this.playerOffset.y *= 0.84;
      this.playerOffset.z *= 0.84;
      this.enemyOffset.x *= 0.84;
      this.enemyOffset.y *= 0.84;
      this.enemyOffset.z *= 0.84;

      // 呼吸バウンスと位置更新
      const pBob = Math.abs(Math.sin(this.clock * 2.2)) * 0.06;
      const eBob = Math.sin(this.clock * 1.8) * 0.08;

      this.playerMesh.position.set(
        this.playerPos.x + this.playerOffset.x,
        this.playerPos.y + this.playerOffset.y + pBob,
        this.playerPos.z + this.playerOffset.z
      );
      this.playerShadow.position.set(this.playerMesh.position.x, 0.02, this.playerMesh.position.z);

      this.enemyMesh.position.set(
        this.enemyPos.x + this.enemyOffset.x,
        this.enemyPos.y + this.enemyOffset.y + eBob,
        this.enemyPos.z + this.enemyOffset.z
      );
      this.enemyShadow.position.set(this.enemyMesh.position.x, 0.02, this.enemyMesh.position.z);

      // 被弾点滅
      if (this.enemyFlash > 0) {
        this.enemyFlash--;
        this.enemyMesh.visible = (this.enemyFlash % 4) < 2;
      } else {
        this.enemyMesh.visible = true;
      }
      if (this.playerFlash > 0) {
        this.playerFlash--;
        this.playerMesh.visible = (this.playerFlash % 4) < 2;
      } else {
        this.playerMesh.visible = true;
      }

      // 3DS風ダイナミックカメラワーク
      let targetCamX = 4.9 + Math.sin(this.clock * 0.45) * 1.1;
      let targetCamY = 3.2 + Math.cos(this.clock * 0.35) * 0.25;
      let targetCamZ = 4.9 + Math.cos(this.clock * 0.45) * 0.9;
      let lookX = 0, lookY = 0.95, lookZ = 0;

      if (this.camTimer > 0) {
        this.camTimer--;
        if (this.camMode === 'playerAct') {
          targetCamX = 2.6; targetCamY = 2.5; targetCamZ = 3.6;
          lookX = -1.2; lookY = 1.1; lookZ = -0.8;
        } else if (this.camMode === 'enemyAct') {
          targetCamX = 4.4; targetCamY = 2.6; targetCamZ = 3.2;
          lookX = 1.3; lookY = 0.95; lookZ = 0.8;
        } else if (this.camMode === 'victory') {
          targetCamX = 3.8 + Math.sin(this.clock * 1.5) * 1.8;
          targetCamY = 2.4;
          targetCamZ = 3.8 + Math.cos(this.clock * 1.5) * 1.8;
          lookX = this.playerPos.x * 0.6; lookY = 1.0; lookZ = this.playerPos.z * 0.6;
        }
        if (this.camTimer === 0) this.camMode = 'idle';
      }

      this.camera.position.x += (targetCamX - this.camera.position.x) * 0.1;
      this.camera.position.y += (targetCamY - this.camera.position.y) * 0.1;
      this.camera.position.z += (targetCamZ - this.camera.position.z) * 0.1;

      if (this.shakeTime > 0) {
        this.shakeTime--;
        this.camera.position.x += (Math.random() - 0.5) * this.shakePower;
        this.camera.position.y += (Math.random() - 0.5) * this.shakePower;
      }

      this.camera.lookAt(lookX, lookY, lookZ);

      // ビルボード（常にカメラ正面を向く）
      this.playerMesh.quaternion.copy(this.camera.quaternion);
      this.enemyMesh.quaternion.copy(this.camera.quaternion);

      // パーティクル更新
      for (let i = this.fxParticles.length - 1; i >= 0; i--) {
        const p = this.fxParticles[i];
        p.mesh.position.x += p.vx;
        p.mesh.position.y += p.vy;
        p.mesh.position.z += p.vz;
        p.vy -= 0.008;
        p.life--;
        p.mesh.material.opacity = Math.max(0, p.life / p.maxLife);
        if (p.life <= 0) {
          this.scene.remove(p.mesh);
          p.mesh.geometry.dispose();
          p.mesh.material.dispose();
          this.fxParticles.splice(i, 1);
        }
      }

      this.renderer.render(this.scene, this.camera);
      this.rafId = requestAnimationFrame(() => this.loop());
    }
  }

  global.Battle3DSEngine = Battle3DSEngine;
})(window);