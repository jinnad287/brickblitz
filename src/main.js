// ============================================================================
//  BRICKBLITZ — High-Octane Arcade Block Game
//  Powered by 2D Homogeneous Transformation Matrices (3×3)
// ============================================================================

import { community } from './community.js';
import { isFirebaseConfigured } from './firebase-config.js';

// ============================================================================
//  1. Mat3 — 2D Homogeneous Transformation Matrix (3×3)
//
//      | x' |   | a  b  tx |   | x |
//      | y' | = | c  d  ty | · | y |
//      | 1  |   | 0  0   1 |   | 1 |
//
//  Translation, rotation, scaling, and reflection combined via multiplication.
// ============================================================================

class Mat3 {
  constructor() {
    this.m = [
      [1, 0, 0],
      [0, 1, 0],
      [0, 0, 1],
    ];
  }

  static translation(tx, ty) {
    const t = new Mat3();
    t.m[0][2] = tx;
    t.m[1][2] = ty;
    return t;
  }

  static rotation(degrees) {
    const rad = (degrees * Math.PI) / 180;
    const c = Math.cos(rad);
    const s = Math.sin(rad);
    const r = new Mat3();
    r.m[0][0] = c;
    r.m[0][1] = -s;
    r.m[1][0] = s;
    r.m[1][1] = c;
    return r;
  }

  static scaling(sx, sy) {
    const sc = new Mat3();
    sc.m[0][0] = sx;
    sc.m[1][1] = sy;
    return sc;
  }

  static rotationAbout(degrees, px, py) {
    return Mat3.translation(px, py)
      .multiply(Mat3.rotation(degrees))
      .multiply(Mat3.translation(-px, -py));
  }

  static reflectionAboutX(px) {
    return Mat3.translation(px, 0)
      .multiply(Mat3.scaling(-1, 1))
      .multiply(Mat3.translation(-px, 0));
  }

  multiply(other) {
    const result = new Mat3();
    for (let i = 0; i < 3; i++) {
      for (let j = 0; j < 3; j++) {
        result.m[i][j] = 0;
        for (let k = 0; k < 3; k++) {
          result.m[i][j] += this.m[i][k] * other.m[k][j];
        }
      }
    }
    return result;
  }

  apply(x, y) {
    const nx = this.m[0][0] * x + this.m[0][1] * y + this.m[0][2];
    const ny = this.m[1][0] * x + this.m[1][1] * y + this.m[1][2];
    return { x: Math.round(nx), y: Math.round(ny) };
  }
}

// ============================================================================
//  2. Audio Engine (Web Audio API Synthesizer)
// ============================================================================

class SoundEngine {
  constructor() {
    this.ctx = null;
    this.muted = localStorage.getItem('brickblitz_muted') === 'true';
    this.volume = 1.0;
  }

  init() {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
  }

  toggleMute() {
    this.muted = !this.muted;
    localStorage.setItem('brickblitz_muted', this.muted);
    return !this.muted;
  }

  playTone(freq, type = 'sine', duration = 0.08, gainVal = 0.15) {
    if (this.muted || this.volume <= 0) return;
    this.init();
    if (!this.ctx) return;

    try {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      const now = this.ctx.currentTime;

      osc.type = type;
      osc.frequency.setValueAtTime(freq, now);

      gain.gain.setValueAtTime(Math.max(0.0002, gainVal * this.volume), now);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

      osc.connect(gain);
      gain.connect(this.ctx.destination);

      osc.start(now);
      osc.stop(now + duration);
    } catch (_) {}
  }

  playIntro() {
    if (this.muted || this.volume <= 0) return;
    this.init();

    const playSting = () => {
      if (this.muted || this.volume <= 0 || this.ctx?.state !== 'running') return;
      const landingNotes = [523.25, 587.33, 659.25, 698.46, 783.99, 880, 987.77, 1046.5, 1174.66, 1318.51];
      landingNotes.forEach((freq, index) => {
        setTimeout(() => this.playTone(freq, 'triangle', 0.105, 0.12), 680 + index * 35);
      });
      setTimeout(() => {
        this.playTone(392, 'sine', 0.24, 0.12);
        this.playTone(587.33, 'triangle', 0.22, 0.1);
        this.playTone(783.99, 'sine', 0.28, 0.08);
      }, 1050);
    };

    if (this.ctx?.state === 'running') {
      playSting();
      return;
    }

    this.introPending = true;
    const unlockAndPlay = () => {
      if (!this.introPending) return;
      this.cancelIntro();
      this.init();
      this.ctx?.resume().then(playSting).catch(() => {});
    };
    this.introGestureHandler = unlockAndPlay;
    window.addEventListener('pointerdown', unlockAndPlay, { once: true });
    window.addEventListener('keydown', unlockAndPlay, { once: true });
  }

  cancelIntro() {
    this.introPending = false;
    if (this.introGestureHandler) {
      window.removeEventListener('pointerdown', this.introGestureHandler);
      window.removeEventListener('keydown', this.introGestureHandler);
      this.introGestureHandler = null;
    }
  }

  playMove() {
    this.playTone(493.88, 'sine', 0.035, 0.035); // Quiet B4 movement tick
  }

  playRotate() {
    if (this.muted || this.volume <= 0) return;
    this.init();
    if (!this.ctx) return;
    try {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      const now = this.ctx.currentTime;

      osc.type = 'triangle';
      osc.frequency.setValueAtTime(659.25, now); // E5
      osc.frequency.exponentialRampToValueAtTime(783.99, now + 0.07); // G5

      gain.gain.setValueAtTime(Math.max(0.0002, 0.065 * this.volume), now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.07);

      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(now);
      osc.stop(now + 0.07);
    } catch (_) {}
  }

  playFlip() {
    if (this.muted || this.volume <= 0) return;
    this.init();
    if (!this.ctx) return;
    try {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      const now = this.ctx.currentTime;
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(587.33, now); // D5
      osc.frequency.exponentialRampToValueAtTime(392, now + 0.09); // G4
      gain.gain.setValueAtTime(0.0002, now);
      gain.gain.linearRampToValueAtTime(0.06 * this.volume, now + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.1);
      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(now);
      osc.stop(now + 0.1);
    } catch (_) {}
  }

  playHold() {
    this.playTone(440, 'triangle', 0.07, 0.07);
    setTimeout(() => this.playTone(659.25, 'triangle', 0.07, 0.07), 55);
  }

  playDrop() {
    if (this.muted || this.volume <= 0) return;
    this.init();
    if (!this.ctx) return;
    try {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      const now = this.ctx.currentTime;

      osc.type = 'sine';
      osc.frequency.setValueAtTime(164.81, now); // E3
      osc.frequency.exponentialRampToValueAtTime(82.41, now + 0.12); // E2

      gain.gain.setValueAtTime(Math.max(0.0002, 0.12 * this.volume), now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.12);

      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(now);
      osc.stop(now + 0.12);
    } catch (_) {}
  }

  playLineClear(count) {
    if (this.muted) return;
    const notes = [
      [659.25, 783.99],
      [659.25, 783.99, 987.77],
      [659.25, 783.99, 987.77, 1174.66],
      [659.25, 783.99, 987.77, 1174.66, 1318.51],
    ];
    const seq = notes[Math.min(count - 1, 3)];
    seq.forEach((freq, idx) => {
      setTimeout(() => {
        this.playTone(freq, 'triangle', 0.12, 0.09);
      }, idx * 60);
    });
  }

  playFrenzy() {
    if (this.muted) return;
    const fanfare = [659.25, 783.99, 987.77, 1174.66, 1318.51];
    fanfare.forEach((f, i) => {
      setTimeout(() => this.playTone(f, 'triangle', 0.1, 0.07), i * 50);
    });
  }

  playGameOver() {
    if (this.muted) return;
    const sad = [587.33, 493.88, 392, 329.63];
    sad.forEach((f, i) => {
      setTimeout(() => this.playTone(f, 'sine', 0.2, 0.1), i * 130);
    });
  }

  playDragonRoar(lineCount) {
    if (this.muted || this.volume <= 0) return;
    this.init();
    if (!this.ctx) return;

    try {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      const now = this.ctx.currentTime;

      // Different roar intensity based on line count
      const duration = 0.3 + lineCount * 0.1;
      const baseFreq = [82.41, 98, 110, 123.47][Math.max(0, Math.min(lineCount - 1, 3))];

      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(baseFreq, now);
      osc.frequency.exponentialRampToValueAtTime(baseFreq * 0.5, now + duration);

      const volume = Math.max(0.0002, (0.07 + lineCount * 0.025) * this.volume);
      gain.gain.setValueAtTime(volume, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + duration);

      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(now);
      osc.stop(now + duration);
    } catch (_) {}
  }

  playCountdown(go = false) {
    this.playTone(go ? 880 : 440, 'triangle', go ? 0.16 : 0.09, 0.14);
  }
}

// ============================================================================
//  3. Constants & Configurations
// ============================================================================

const BOARD_W = 10;
const BOARD_H = 20;
const CELL = 30; // 300x600 px board

// Tetromino models around origin (0, 0)
const SHAPES = [
  [[-1, 0], [0, 0], [1, 0], [2, 0]],  // 0: I
  [[ 0, 0], [1, 0], [0, 1], [1, 1]],  // 1: O
  [[-1, 0], [0, 0], [1, 0], [0, 1]],  // 2: T
  [[-1, 0], [0, 0], [0, 1], [1, 1]],  // 3: S
  [[-1, 1], [0, 1], [0, 0], [1, 0]],  // 4: Z
  [[-1, 1], [-1,0], [0, 0], [1, 0]],  // 5: J
  [[-1, 0], [0, 0], [1, 0], [1, 1]],  // 6: L
];

// High-voltage Neon Color Palette
const COLORS = [
  { r:   0, g: 240, b: 255 },  // I — Neon Cyan
  { r: 255, g: 220, b:   0 },  // O — Blitz Gold
  { r: 181, g:  23, b: 158 },  // T — Magenta / Neon Purple
  { r:   0, g: 245, b: 118 },  // S — Electric Lime
  { r: 255, g:   0, b:  85 },  // Z — Hot Crimson
  { r:   0, g: 119, b: 255 },  // J — Cobalt Blue
  { r: 255, g: 107, b:   0 },  // L — Tangerine Orange
];

const rgb = (c) => `rgb(${c.r},${c.g},${c.b})`;
const rgba = (c, a) => `rgba(${c.r},${c.g},${c.b},${a})`;

const SCORE_BASE = [0, 100, 300, 500, 1000];
const KICKS = [0, -1, 1, -2, 2];

// ============================================================================
//  4. Dragon Animation System
// ============================================================================

class DragonAnimation {
  constructor() {
    this.dragons = [];
  }

  spawnDragon(lineCount, canvasWidth, canvasHeight, clearedRow) {
    const dragon = {
      lineCount,
      x: 0,
      y: 0,
      targetX: 0,
      targetY: 0,
      progress: 0,
      rotation: 0,
      scale: 1,
      life: 1.0,
      wingFlap: 0,
      fireParticles: [],
      direction: null
    };

    // Different directions based on line count
    switch (lineCount) {
      case 1: // LEFT → RIGHT
        dragon.x = -100;
        dragon.y = (BOARD_H - 1 - clearedRow) * CELL + CELL / 2;
        dragon.targetX = canvasWidth + 100;
        dragon.targetY = dragon.y;
        dragon.rotation = 0;
        dragon.scale = 0.8;
        dragon.direction = 'horizontal-right';
        break;

      case 2: // RIGHT → LEFT
        dragon.x = canvasWidth + 100;
        dragon.y = (BOARD_H - 1 - clearedRow) * CELL + CELL / 2;
        dragon.targetX = -100;
        dragon.targetY = dragon.y;
        dragon.rotation = Math.PI;
        dragon.scale = 1.0;
        dragon.direction = 'horizontal-left';
        break;

      case 3: // TOP → BOTTOM (diving)
        dragon.x = canvasWidth / 2;
        dragon.y = -100;
        dragon.targetX = canvasWidth / 2;
        dragon.targetY = canvasHeight + 100;
        dragon.rotation = Math.PI / 2;
        dragon.scale = 1.2;
        dragon.direction = 'vertical-down';
        break;

      case 4: // BOTTOM → TOP (epic rise!)
        dragon.x = canvasWidth / 2;
        dragon.y = canvasHeight + 100;
        dragon.targetX = canvasWidth / 2;
        dragon.targetY = -100;
        dragon.rotation = -Math.PI / 2;
        dragon.scale = 1.5;
        dragon.direction = 'vertical-up';
        break;
    }

    this.dragons.push(dragon);
  }

  update(deltaTime = 0.016) {
    for (let i = this.dragons.length - 1; i >= 0; i--) {
      const d = this.dragons[i];

      // Update progress (0.6 seconds total)
      d.progress += deltaTime / 0.6;
      d.wingFlap += deltaTime * 20; // Wing animation speed

      // Interpolate position
      const t = d.progress;
      d.x = d.x + (d.targetX - d.x) * 0.15;
      d.y = d.y + (d.targetY - d.y) * 0.15;

      // Add fire particles trailing behind
      if (Math.random() < 0.3) {
        d.fireParticles.push({
          x: d.x,
          y: d.y,
          vx: (Math.random() - 0.5) * 2,
          vy: (Math.random() - 0.5) * 2,
          life: 1.0,
          size: Math.random() * 8 + 4,
          color: Math.random() > 0.5 ? '#ff6b00' : '#ffdf00'
        });
      }

      // Update fire particles
      for (let j = d.fireParticles.length - 1; j >= 0; j--) {
        const p = d.fireParticles[j];
        p.x += p.vx;
        p.y += p.vy;
        p.life -= 0.02;
        p.size *= 0.96;
        if (p.life <= 0) {
          d.fireParticles.splice(j, 1);
        }
      }

      // Remove dragon when animation completes
      if (d.progress >= 1.0) {
        this.dragons.splice(i, 1);
      }
    }
  }

  render(ctx) {
    for (const d of this.dragons) {
      ctx.save();

      // Draw fire particles first (behind dragon)
      for (const p of d.fireParticles) {
        ctx.globalAlpha = p.life * 0.8;
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
        ctx.fill();

        // Glow effect
        ctx.shadowColor = p.color;
        ctx.shadowBlur = 15;
        ctx.fill();
      }
      ctx.shadowBlur = 0;

      // Position and rotate dragon
      ctx.translate(d.x, d.y);
      ctx.rotate(d.rotation);
      ctx.scale(d.scale, d.scale);

      // Dragon body (fierce design)
      const size = 30;

      // Body (serpentine)
      ctx.fillStyle = '#cc0000';
      ctx.strokeStyle = '#990000';
      ctx.lineWidth = 2;

      ctx.beginPath();
      ctx.ellipse(0, 0, size * 1.5, size * 0.8, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Spikes on back
      ctx.fillStyle = '#880000';
      for (let i = 0; i < 3; i++) {
        ctx.beginPath();
        const sx = -size + i * size * 0.8;
        ctx.moveTo(sx, -size * 0.8);
        ctx.lineTo(sx + size * 0.3, -size * 1.4);
        ctx.lineTo(sx + size * 0.6, -size * 0.8);
        ctx.fill();
      }

      // Head
      ctx.fillStyle = '#dd0000';
      ctx.beginPath();
      ctx.ellipse(size * 1.5, 0, size * 0.9, size * 0.7, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Jaw (open mouth)
      ctx.fillStyle = '#bb0000';
      ctx.beginPath();
      ctx.ellipse(size * 1.8, size * 0.3, size * 0.6, size * 0.4, 0.3, 0, Math.PI * 2);
      ctx.fill();

      // Sharp teeth
      ctx.fillStyle = '#ffffff';
      for (let i = 0; i < 4; i++) {
        ctx.beginPath();
        const tx = size * 1.3 + i * size * 0.3;
        ctx.moveTo(tx, size * 0.2);
        ctx.lineTo(tx + size * 0.1, size * 0.5);
        ctx.lineTo(tx + size * 0.2, size * 0.2);
        ctx.fill();
      }

      // Eyes (glowing)
      ctx.fillStyle = '#ffff00';
      ctx.shadowColor = '#ffff00';
      ctx.shadowBlur = 10;
      ctx.beginPath();
      ctx.arc(size * 1.4, -size * 0.3, size * 0.15, 0, Math.PI * 2);
      ctx.fill();
      ctx.shadowBlur = 0;

      // Wings (animated flapping)
      const wingAngle = Math.sin(d.wingFlap) * 0.4;

      // Left wing
      ctx.fillStyle = '#aa0000';
      ctx.beginPath();
      ctx.moveTo(-size * 0.5, 0);
      ctx.quadraticCurveTo(
        -size * 1.5, -size * 2 + Math.sin(d.wingFlap) * size * 0.5,
        -size * 0.8, -size * 1.2
      );
      ctx.lineTo(-size * 0.5, -size * 0.3);
      ctx.fill();
      ctx.stroke();

      // Right wing
      ctx.beginPath();
      ctx.moveTo(-size * 0.5, 0);
      ctx.quadraticCurveTo(
        -size * 1.5, size * 2 - Math.sin(d.wingFlap) * size * 0.5,
        -size * 0.8, size * 1.2
      );
      ctx.lineTo(-size * 0.5, size * 0.3);
      ctx.fill();
      ctx.stroke();

      // Fire breath effect (from mouth)
      if (d.progress > 0.3 && d.progress < 0.7) {
        ctx.globalAlpha = 0.7;
        const breathSize = size * 0.5;
        for (let i = 0; i < 5; i++) {
          const bx = size * 2 + i * breathSize * 0.8;
          const by = size * 0.2 + (Math.random() - 0.5) * breathSize;
          ctx.fillStyle = i % 2 === 0 ? '#ff6b00' : '#ffdf00';
          ctx.beginPath();
          ctx.arc(bx, by, breathSize * (1 - i * 0.15), 0, Math.PI * 2);
          ctx.fill();
        }
      }

      // Tail
      ctx.fillStyle = '#cc0000';
      ctx.beginPath();
      ctx.moveTo(-size * 1.5, 0);
      ctx.quadraticCurveTo(
        -size * 2.5, Math.sin(d.wingFlap * 0.5) * size * 0.8,
        -size * 3, 0
      );
      ctx.lineTo(-size * 2.8, size * 0.2);
      ctx.lineTo(-size * 1.5, size * 0.3);
      ctx.fill();
      ctx.stroke();

      // Tail spike
      ctx.fillStyle = '#880000';
      ctx.beginPath();
      ctx.moveTo(-size * 3, -size * 0.3);
      ctx.lineTo(-size * 3.5, 0);
      ctx.lineTo(-size * 3, size * 0.3);
      ctx.fill();

      ctx.restore();
    }
  }
}

// ============================================================================
//  5. Particle System
// ============================================================================

class ParticleSystem {
  constructor() {
    this.particles = [];
  }

  emit(x, y, color, count = 12, speed = 4) {
    for (let i = 0; i < count; i++) {
      const angle = Math.random() * Math.PI * 2;
      const velocity = (Math.random() * 0.7 + 0.3) * speed;
      this.particles.push({
        x,
        y,
        vx: Math.cos(angle) * velocity,
        vy: Math.sin(angle) * velocity - 1.2,
        life: 1.0,
        decay: Math.random() * 0.03 + 0.02,
        size: Math.random() * 4 + 2,
        color,
      });
    }
  }

  emitLineClear(row, colors) {
    const y = (BOARD_H - 1 - row) * CELL + CELL / 2;
    for (let col = 0; col < BOARD_W; col++) {
      const x = col * CELL + CELL / 2;
      const c = colors[col] || { r: 255, g: 255, b: 255 };
      this.emit(x, y, rgb(c), 6, 5);
    }
  }

  update() {
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.x += p.vx;
      p.y += p.vy;
      p.vy += 0.15; // gravity
      p.life -= p.decay;
      if (p.life <= 0) {
        this.particles.splice(i, 1);
      }
    }
  }

  render(ctx) {
    ctx.save();
    for (const p of this.particles) {
      ctx.globalAlpha = Math.max(0, p.life);
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }
}

// ============================================================================
//  5. Floating Text FX
// ============================================================================

class FloatingTextSystem {
  constructor() {
    this.texts = [];
  }

  add(text, x, y, color = '#ffd700', size = 18) {
    this.texts.push({
      text,
      x,
      y,
      color,
      size,
      life: 1.0,
      decay: 0.02,
    });
  }

  update() {
    for (let i = this.texts.length - 1; i >= 0; i--) {
      const t = this.texts[i];
      t.y -= 0.9;
      t.life -= t.decay;
      if (t.life <= 0) {
        this.texts.splice(i, 1);
      }
    }
  }

  render(ctx) {
    ctx.save();
    ctx.textAlign = 'center';
    ctx.font = 'bold 18px -apple-system, system-ui, sans-serif';
    for (const t of this.texts) {
      ctx.globalAlpha = Math.max(0, t.life);
      ctx.fillStyle = t.color;
      ctx.shadowColor = t.color;
      ctx.shadowBlur = 10;
      ctx.fillText(t.text, t.x, t.y);
    }
    ctx.restore();
  }
}

// ============================================================================
//  6. BrickBlitz Game Engine
// ============================================================================

class BrickBlitzGame {
  constructor(canvas, previewCanvas, holdCanvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.previewCanvas = previewCanvas;
    this.previewCtx = previewCanvas.getContext('2d');
    this.mobilePreviewCanvas = document.getElementById('mobile-preview-canvas');
    this.mobilePreviewCtx = this.mobilePreviewCanvas?.getContext('2d');
    this.mobileHoldCanvas = document.getElementById('mobile-hold-canvas');
    this.mobileHoldCtx = this.mobileHoldCanvas?.getContext('2d');
    this.holdCanvas = holdCanvas;
    this.holdCtx = holdCanvas.getContext('2d');

    this.sound = new SoundEngine();
    this.backgroundMusic = new Audio(new URL('./assets/brickblitz-background.mp3', import.meta.url));
    this.backgroundMusic.loop = true;
    this.backgroundMusic.preload = 'auto';
    this.menuMusic = new Audio(new URL('./assets/brickblitz-menu.mp3', import.meta.url));
    this.menuMusic.loop = true;
    this.menuMusic.preload = 'auto';
    this.appSuspended = false;
    this.particles = new ParticleSystem();
    this.floats = new FloatingTextSystem();
    this.dragons = new DragonAnimation();

    // Mode: 'blitz' (2 min rush) or 'marathon' (classic progression)
    this.mode = 'blitz';
    this.blitzDuration = 120; // 120 seconds = 2 minutes
    this.blitzTimer = 120;
    this.elapsedSeconds = 0;

    // Frenzy / Blitz Meter
    this.blitzMeter = 0; // 0 to 100
    this.isFrenzy = false;
    this.frenzyTimer = 0;

    // Shake
    this.shakeAmount = 0;
    this.screenFlash = 0;

    // Board & Piece State
    this.board = [];
    this.cur = null;
    this.nextType = 0;
    this.holdType = null;
    this.canHold = true;
    this.bag = [];

    // Stats
    this.score = 0;
    this.lines = 0;
    this.level = 1;
    this.combo = 0;
    this.maxCombo = 0;
    this.highScore = 0;

    // Control & Loop
    this.paused = false;
    this.gameOver = false;
    this.inMenu = true;
    this.inCountdown = false;
    this.countdownTimer = null;
    this.gravityTimer = null;
    this.clockTimer = null;
    this.animFrameId = null;

    this.options = {
      mouseControl: true,
      showAnimations: true,
      showGhost: true,
      dasDelay: 170,
      arrSpeed: 50,
      sfxVolume: 100,
      musicVolume: 35,
      keys: {
        right: 'ArrowRight',
        left: 'ArrowLeft',
        rotate: 'ArrowUp',
        flip: 'KeyF',
        down: 'ArrowDown',
        drop: 'Space',
        hold: 'KeyC',
      },
    };
    this.dasTimers = new Map();

    this.board = Array.from({ length: BOARD_H }, () => Array(BOARD_W).fill(0));
    this.loadHighScore();
    this.updateModeUI();
    this.startRenderLoop();
  }

  // ═══════════════════════ Mode & Storage ══════════════════════════════

  setMode(newMode) {
    this.mode = newMode;
    this.loadHighScore();
    this.updateModeUI();
  }

  loadHighScore() {
    const key = `brickblitz_hi_${this.mode}`;
    this.highScore = parseInt(localStorage.getItem(key) || '0', 10);
    const el = document.getElementById('high-score');
    if (el) el.textContent = this.highScore.toLocaleString();
  }

  saveHighScore() {
    const key = `brickblitz_hi_${this.mode}`;
    if (this.score > this.highScore) {
      this.highScore = this.score;
      localStorage.setItem(key, this.score.toString());
      const el = document.getElementById('high-score');
      if (el) el.textContent = this.highScore.toLocaleString();
      community.syncHighScore(this.mode, this.score);
    }
  }

  updateModeUI() {
    const timerLabel = document.getElementById('timer-label');
    const timerVal = document.getElementById('timer-val');
    const modeTag = document.getElementById('active-mode-tag');
    const mobileLabel = document.getElementById('mobile-mode-label');
    const mobileTimer = document.getElementById('mobile-timer-val');

    if (this.mode === 'blitz') {
      if (modeTag) modeTag.textContent = 'Blitz';
      if (timerLabel) timerLabel.textContent = 'Time Left';
      if (timerVal) timerVal.textContent = '02:00';
      if (mobileLabel) mobileLabel.textContent = 'Time';
      if (mobileTimer) mobileTimer.textContent = '02:00';
    } else {
      if (modeTag) modeTag.textContent = 'Marathon';
      if (timerLabel) timerLabel.textContent = 'Level';
      if (timerVal) timerVal.textContent = this.level.toString();
      if (mobileLabel) mobileLabel.textContent = 'Level';
      if (mobileTimer) mobileTimer.textContent = this.level.toString();
    }
  }

  // ═══════════════════════ Game Lifecycle ═════════════════════════════

  newGame({ withCountdown = true } = {}) {
    this.stopTimers();
    this.clearCountdown();

    this.board = Array.from({ length: BOARD_H }, () => Array(BOARD_W).fill(0));
    this.score = 0;
    this.lines = 0;
    this.level = 1;
    this.combo = 0;
    this.maxCombo = 0;
    this.paused = false;
    this.gameOver = false;
    this.inMenu = false;
    this.bag = [];
    this.holdType = null;
    this.canHold = true;

    this.endFrenzy();
    this.shakeAmount = 0;
    this.blitzTimer = this.blitzDuration;
    this.elapsedSeconds = 0;

    const startedKey = `brickblitz_games_${this.mode}`;
    localStorage.setItem(startedKey, String((parseInt(localStorage.getItem(startedKey) || '0', 10) || 0) + 1));

    this.hideAllOverlays();

    this.nextType = this.takeFromBag();
    this.spawnPiece();
    this.updateHUD();
    this.updateModeUI();
    this.updateBlitzMeterUI();
    this.startBackgroundMusic(true);

    if (withCountdown) {
      this.runCountdown(() => this.startTimers());
    } else {
      this.startTimers();
    }
  }

  hideAllOverlays() {
    ['menu-overlay', 'countdown-overlay', 'pause-overlay', 'gameover-overlay'].forEach((id) => {
      const el = document.getElementById(id);
      if (el) el.classList.remove('active');
    });
  }

  clearCountdown() {
    if (this.countdownTimer) {
      clearTimeout(this.countdownTimer);
      this.countdownTimer = null;
    }
    this.inCountdown = false;
    const cd = document.getElementById('countdown-overlay');
    if (cd) cd.classList.remove('active');
  }

  runCountdown(onDone) {
    this.clearCountdown();
    this.inCountdown = true;
    const overlay = document.getElementById('countdown-overlay');
    const numEl = document.getElementById('countdown-num');
    if (!overlay || !numEl) {
      this.inCountdown = false;
      onDone();
      return;
    }

    overlay.classList.add('active');
    const steps = ['3', '2', '1'];
    let idx = 0;

    const tick = () => {
      if (idx >= steps.length) {
        this.sound.playCountdown(true);
        overlay.classList.remove('active');
        this.inCountdown = false;
        this.countdownTimer = null;
        onDone();
        return;
      }

      numEl.textContent = steps[idx];
      // Retrigger pop animation
      numEl.style.animation = 'none';
      void numEl.offsetWidth;
      numEl.style.animation = '';
      this.sound.playCountdown(false);
      idx++;
      this.countdownTimer = setTimeout(tick, 450);
    };

    tick();
  }

  takeFromBag() {
    if (this.bag.length === 0) {
      this.bag = [0, 1, 2, 3, 4, 5, 6];
      for (let i = this.bag.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [this.bag[i], this.bag[j]] = [this.bag[j], this.bag[i]];
      }
    }
    return this.bag.pop();
  }

  spawnPiece(typeToSpawn = null) {
    const pieceType = typeToSpawn !== null ? typeToSpawn : this.nextType;
    this.cur = {
      type: pieceType,
      M: Mat3.translation(Math.floor(BOARD_W / 2) - 1, BOARD_H - 2),
    };

    if (typeToSpawn === null) {
      this.nextType = this.takeFromBag();
    }

    this.canHold = true;

    if (!this.isValid(this.cur)) {
      this.triggerGameOver();
    }
  }

  triggerGameOver() {
    const isNewRecord = this.score > this.highScore;
    this.gameOver = true;
    this.stopTimers();
    this.pauseBackgroundMusic();
    this.clearCountdown();
    this.saveHighScore();
    this.sound.playGameOver();
    this.updateHUD();

    const titleEl = document.getElementById('go-title');
    const scoreEl = document.getElementById('go-score');
    const bestEl = document.getElementById('go-best');
    const linesEl = document.getElementById('go-lines');
    const levelEl = document.getElementById('go-level');
    const modeEl = document.getElementById('go-mode');
    const timeEl = document.getElementById('go-time');
    const comboEl = document.getElementById('go-combo');
    const recordEl = document.getElementById('go-record');
    const overlay = document.getElementById('gameover-overlay');

    if (titleEl) {
      titleEl.textContent = this.mode === 'blitz' && this.blitzTimer <= 0 ? "Time's Up!" : 'Game Over';
    }
    if (scoreEl) scoreEl.textContent = this.score.toLocaleString();
    if (bestEl) bestEl.textContent = this.highScore.toLocaleString();
    if (linesEl) linesEl.textContent = this.lines.toString();
    if (levelEl) levelEl.textContent = this.level.toString();
    if (modeEl) modeEl.textContent = this.mode === 'blitz' ? 'Blitz 2m' : 'Marathon';
    if (timeEl) {
      const mins = String(Math.floor(this.elapsedSeconds / 60)).padStart(2, '0');
      const secs = String(this.elapsedSeconds % 60).padStart(2, '0');
      timeEl.textContent = `${mins}:${secs}`;
    }
    if (comboEl) comboEl.textContent = `${this.maxCombo}×`;
    if (recordEl) recordEl.classList.toggle('visible', isNewRecord);
    if (overlay) overlay.classList.add('active');
  }

  // ═══════════════════════ Piece Transformations ═══════════════════════

  cellsOf(p) {
    return SHAPES[p.type].map(([x, y]) => p.M.apply(x, y));
  }

  pivotOf(p) {
    return p.M.apply(0, 0);
  }

  isValid(p) {
    for (const q of this.cellsOf(p)) {
      if (q.x < 0 || q.x >= BOARD_W || q.y < 0) return false;
      if (q.y < BOARD_H && this.board[q.y][q.x] !== 0) return false;
    }
    return true;
  }

  tryMove(dx, dy) {
    const p = { type: this.cur.type, M: Mat3.translation(dx, dy).multiply(this.cur.M) };
    if (!this.isValid(p)) return false;
    this.cur = p;
    return true;
  }

  tryRotate() {
    if (this.cur.type === 1) return; // O-piece
    const pv = this.pivotOf(this.cur);
    const R = Mat3.rotationAbout(-90, pv.x, pv.y);

    for (const k of KICKS) {
      const p = {
        type: this.cur.type,
        M: Mat3.translation(k, 0).multiply(R).multiply(this.cur.M),
      };
      if (this.isValid(p)) {
        this.cur = p;
        this.sound.playRotate();
        return;
      }
    }
  }

  tryFlip() {
    if (this.cur.type === 1) return; // O-piece
    const pv = this.pivotOf(this.cur);
    const F = Mat3.reflectionAboutX(pv.x);

    for (const k of KICKS) {
      const p = {
        type: this.cur.type,
        M: Mat3.translation(k, 0).multiply(F).multiply(this.cur.M),
      };
      if (this.isValid(p)) {
        this.cur = p;
        this.sound.playFlip();
        return;
      }
    }
  }

  holdPiece() {
    if (!this.canHold || this.paused || this.gameOver) return;

    this.sound.playHold();
    const currentType = this.cur.type;

    if (this.holdType === null) {
      this.holdType = currentType;
      this.spawnPiece();
    } else {
      const prevHold = this.holdType;
      this.holdType = currentType;
      this.spawnPiece(prevHold);
    }

    this.canHold = false;
    this.drawHoldPreview();
  }

  hardDrop() {
    if (this.paused || this.gameOver) return;
    let dropped = 0;
    while (this.tryMove(0, -1)) dropped++;

    const dropBonus = dropped * 2 * (this.isFrenzy ? 2 : 1);
    this.score += dropBonus;

    if (this.options.showAnimations) {
      this.shakeAmount = Math.min(this.shakeAmount + 4, 12);
      // Particle flash at landing
      for (const q of this.cellsOf(this.cur)) {
        this.particles.emit(
          q.x * CELL + CELL / 2,
          (BOARD_H - 1 - q.y) * CELL + CELL / 2,
          rgb(COLORS[this.cur.type]),
          3,
          2
        );
      }
    }

    this.sound.playDrop();
    this.chargeBlitzMeter(1);
    this.lockPiece();
  }

  // ═══════════════════════ Board Locking & Line Clearing ═══════════════

  lockPiece() {
    for (const q of this.cellsOf(this.cur)) {
      if (q.y >= 0 && q.y < BOARD_H) {
        this.board[q.y][q.x] = this.cur.type + 1;
      }
    }

    const clearedRows = [];
    for (let r = 0; r < BOARD_H; r++) {
      if (this.board[r].every((c) => c !== 0)) {
        clearedRows.push(r);
      }
    }

    const count = clearedRows.length;
    if (count > 0) {
      this.combo++;
      this.maxCombo = Math.max(this.maxCombo, this.combo);
      const multiplier = (this.isFrenzy ? 2 : 1) * Math.max(1, this.combo);
      const points = SCORE_BASE[count] * this.level * multiplier;
      this.score += points;
      this.lines += count;
      const totalLines = parseInt(localStorage.getItem('brickblitz_total_lines') || '0', 10) || 0;
      localStorage.setItem('brickblitz_total_lines', String(totalLines + count));
      if (this.options.showAnimations) {
        this.shakeAmount = Math.min(18, 6 * count);
      }

      // Blitz meter boost: 1 line = 15%, 4 lines = 50%
      const meterBoost = count === 4 ? 50 : count * 15;
      this.chargeBlitzMeter(meterBoost);

      // Sound & Particles
      this.sound.playLineClear(count);
      if (this.options.showAnimations) {
        clearedRows.forEach((r) => {
          const rowColors = this.board[r].map((t) => COLORS[t - 1]);
          this.particles.emitLineClear(r, rowColors);
        });

        // 🐉 SPAWN EPIC DRAGON ANIMATION!
        this.sound.playDragonRoar(count);
        this.dragons.spawnDragon(count, this.canvas.width, this.canvas.height, clearedRows[0]);

        // Screen flash for 4-line clear
        if (count === 4) {
          this.screenFlash = 0.5;
        }

        // Floating Score
        const label = count === 4 ? `BLITZ QUAD! +${points}` : `+${points}`;
        this.floats.add(label, 150, 200, count === 4 ? '#ffd700' : '#00f0ff', 20);

        if (this.combo > 1) {
          this.floats.add(`${this.combo}x COMBO!`, 150, 230, '#ff6b00', 16);
        }
      }

      // Remove cleared rows
      this.collapseRows(clearedRows);

      if (this.mode === 'marathon') {
        this.level = Math.floor(this.lines / 10) + 1;
        this.restartGravity();
      }
    } else {
      this.combo = 0;
    }

    this.saveHighScore();
    this.spawnPiece();
    this.updateHUD();
  }

  collapseRows(clearedRows) {
    // Sort descending
    clearedRows.sort((a, b) => b - a);
    for (const r of clearedRows) {
      for (let rr = r; rr < BOARD_H - 1; rr++) {
        for (let c = 0; c < BOARD_W; c++) {
          this.board[rr][c] = this.board[rr + 1][c];
        }
      }
      for (let c = 0; c < BOARD_W; c++) {
        this.board[BOARD_H - 1][c] = 0;
      }
    }
  }

  // ═══════════════════════ Blitz Meter & Frenzy ════════════════════════

  chargeBlitzMeter(amount) {
    if (this.isFrenzy) return;
    this.blitzMeter = Math.min(100, this.blitzMeter + amount);
    this.updateBlitzMeterUI();

    if (this.blitzMeter >= 100) {
      this.activateFrenzy();
    }
  }

  activateFrenzy() {
    this.isFrenzy = true;
    this.frenzyDurationMs = 10000;
    this.frenzyRemainingMs = 10000; // 10 seconds of pure frenzy!
    this.blitzMeter = 100;
    this.sound.playFrenzy();
    this.floats.add('FRENZY 2X!', 150, 160, '#ffcf24', 22);

    const boardBezel = document.getElementById('board-bezel');
    if (boardBezel) boardBezel.classList.add('frenzy-glow');
    const badge = document.getElementById('frenzy-badge');
    if (badge) badge.style.display = 'block';
    const fill = document.getElementById('meter-fill');
    if (fill) fill.classList.add('frenzy-draining');

    this.updateBlitzMeterUI();
    this.restartGravity();
  }

  endFrenzy() {
    this.isFrenzy = false;
    this.frenzyRemainingMs = 0;
    this.blitzMeter = 0;

    const boardBezel = document.getElementById('board-bezel');
    if (boardBezel) boardBezel.classList.remove('frenzy-glow');
    const badge = document.getElementById('frenzy-badge');
    if (badge) badge.style.display = 'none';
    const fill = document.getElementById('meter-fill');
    if (fill) fill.classList.remove('frenzy-draining');

    this.updateBlitzMeterUI();

    if (!this.inMenu && !this.paused && !this.gameOver && !this.inCountdown) {
      this.restartGravity();
    }
  }

  updateBlitzMeterUI() {
    const fill = document.getElementById('meter-fill');
    const pct = document.getElementById('meter-percent');
    if (fill) fill.style.width = `${Math.max(0, Math.min(100, this.blitzMeter))}%`;
    if (pct) {
      pct.textContent = this.isFrenzy
        ? `${(Math.max(0, this.frenzyRemainingMs) / 1000).toFixed(1)}s`
        : `${Math.round(this.blitzMeter)}%`;
    }
    const mobileFill = document.getElementById('mobile-meter-fill');
    const mobilePct = document.getElementById('mobile-meter-percent');
    if (mobileFill) mobileFill.style.width = `${Math.max(0, Math.min(100, this.blitzMeter))}%`;
    if (mobilePct) mobilePct.textContent = this.isFrenzy
      ? `${(Math.max(0, this.frenzyRemainingMs) / 1000).toFixed(1)}s`
      : `${Math.round(this.blitzMeter)}%`;
  }

  // ═══════════════════════ Timers & Clock ══════════════════════════════

  startTimers() {
    this.restartGravity();
    this.startBackgroundMusic();

    if (this.clockTimer) clearInterval(this.clockTimer);
    this.clockTimer = setInterval(() => {
      if (this.paused || this.gameOver) return;
      this.elapsedSeconds++;

      // 1. Blitz countdown timer
      if (this.mode === 'blitz') {
        this.blitzTimer--;
        const mins = String(Math.floor(this.blitzTimer / 60)).padStart(2, '0');
        const secs = String(this.blitzTimer % 60).padStart(2, '0');
        document.getElementById('timer-val').textContent = `${mins}:${secs}`;
        const mobileLabel = document.getElementById('mobile-mode-label');
        const mobileTimer = document.getElementById('mobile-timer-val');
        if (mobileLabel) mobileLabel.textContent = 'Time';
        if (mobileTimer) mobileTimer.textContent = `${mins}:${secs}`;

        if (this.blitzTimer <= 0) {
          this.triggerGameOver();
          return;
        }
      }
    }, 1000);
  }

  restartGravity() {
    if (this.gravityTimer) clearInterval(this.gravityTimer);
    const normalSpeed = Math.max(90, 750 - (this.level - 1) * 60);
    const speed = this.isFrenzy ? Math.min(180, normalSpeed) : normalSpeed;
    this.gravityTimer = setInterval(() => this.gameTick(), speed);
  }

  stopTimers() {
    if (this.gravityTimer) {
      clearInterval(this.gravityTimer);
      this.gravityTimer = null;
    }
    if (this.clockTimer) {
      clearInterval(this.clockTimer);
      this.clockTimer = null;
    }
  }

  gameTick() {
    if (this.paused || this.gameOver) return;
    if (!this.tryMove(0, -1)) {
      this.lockPiece();
    }
  }

  togglePause() {
    if (this.gameOver || this.inMenu || this.inCountdown) return;
    this.paused = !this.paused;
    const pauseOverlay = document.getElementById('pause-overlay');
    const pauseBtn = document.getElementById('btn-pause');

    if (this.paused) {
      this.stopTimers();
      this.pauseBackgroundMusic();
      if (pauseOverlay) pauseOverlay.classList.add('active');
      if (pauseBtn) pauseBtn.textContent = '▶ Resume';
    } else {
      if (pauseOverlay) pauseOverlay.classList.remove('active');
      if (pauseBtn) pauseBtn.textContent = '⏸ Pause';
      this.runCountdown(() => {
        if (!this.paused && !this.gameOver && !this.inMenu) {
          this.startTimers();
        }
      });
    }
  }

  startBackgroundMusic(restart = false) {
    if (this.appSuspended) return;
    this.menuMusic.pause();
    if (restart) this.backgroundMusic.currentTime = 0;
    this.updateBackgroundMusicVolume();
    this.backgroundMusic.play().catch(() => {});
  }

  startMenuMusic(restart = false) {
    if (this.appSuspended) return;
    this.backgroundMusic.pause();
    if (restart) this.menuMusic.currentTime = 0;
    this.updateBackgroundMusicVolume();
    this.menuMusic.play().catch(() => {});
  }

  pauseBackgroundMusic() {
    this.backgroundMusic.pause();
    this.menuMusic.pause();
  }

  updateBackgroundMusicVolume() {
    const volume = Math.max(0, Math.min(100, this.options.musicVolume ?? 35)) / 100;
    const effectiveVolume = this.sound.muted ? 0 : volume;
    this.backgroundMusic.volume = effectiveVolume;
    this.menuMusic.volume = effectiveVolume;
  }

  // ═══════════════════════ HUD Updates ═════════════════════════════════

  updateHUD() {
    document.getElementById('score').textContent = this.score.toLocaleString();
    const mobileScore = document.getElementById('mobile-score');
    if (mobileScore) mobileScore.textContent = this.score.toLocaleString();
    document.getElementById('lines-val').textContent = this.lines;
    document.getElementById('combo-val').textContent = `${this.combo}x`;

    if (this.mode === 'marathon') {
      document.getElementById('timer-val').textContent = this.level.toString();
      const mobileLabel = document.getElementById('mobile-mode-label');
      const mobileTimer = document.getElementById('mobile-timer-val');
      if (mobileLabel) mobileLabel.textContent = 'Level';
      if (mobileTimer) mobileTimer.textContent = this.level.toString();
    }
  }

  // ═══════════════════════ Rendering ══════════════════════════════════

  startRenderLoop() {
    let lastTime = performance.now();
    const loop = (now) => {
      const dtMs = Math.min(100, Math.max(0, now - lastTime));
      lastTime = now;
      this.render(dtMs);
      this.animFrameId = requestAnimationFrame(loop);
    };
    this.animFrameId = requestAnimationFrame(loop);
  }

  drawBlock(ctx, col, row, color, isGhost = false) {
    const x = col * CELL;
    const y = (BOARD_H - 1 - row) * CELL;

    if (isGhost) {
      ctx.strokeStyle = color;
      ctx.lineWidth = 1.5;
      ctx.strokeRect(x + 2, y + 2, CELL - 4, CELL - 4);
      return;
    }

    // Outer Fill
    ctx.fillStyle = color;
    ctx.fillRect(x + 1, y + 1, CELL - 2, CELL - 2);

    // Bevel Highlight (top & left)
    ctx.fillStyle = 'rgba(255, 255, 255, 0.28)';
    ctx.fillRect(x + 1, y + 1, CELL - 2, 3);
    ctx.fillRect(x + 1, y + 1, 3, CELL - 2);

    // Bevel Shadow (bottom & right)
    ctx.fillStyle = 'rgba(0, 0, 0, 0.35)';
    ctx.fillRect(x + CELL - 4, y + 1, 3, CELL - 2);
    ctx.fillRect(x + 1, y + CELL - 4, CELL - 2, 3);

    // Inner Core Glow
    ctx.fillStyle = 'rgba(255, 255, 255, 0.12)';
    ctx.fillRect(x + 5, y + 5, CELL - 10, CELL - 10);
  }

  render(dtMs = 16) {
    if (this.isFrenzy && !this.paused && !this.gameOver && !this.inMenu && !this.inCountdown) {
      this.frenzyRemainingMs = Math.max(0, this.frenzyRemainingMs - dtMs);
      this.blitzMeter = (this.frenzyRemainingMs / this.frenzyDurationMs) * 100;
      this.updateBlitzMeterUI();
      if (this.frenzyRemainingMs <= 0) {
        this.endFrenzy();
      }
    }

    const ctx = this.ctx;
    const w = this.canvas.width;
    const h = this.canvas.height;

    ctx.save();

    // ── Screen Shake ──
    if (this.shakeAmount > 0) {
      const sx = (Math.random() - 0.5) * this.shakeAmount;
      const sy = (Math.random() - 0.5) * this.shakeAmount;
      ctx.translate(sx, sy);
      this.shakeAmount *= 0.9;
      if (this.shakeAmount < 0.2) this.shakeAmount = 0;
    }

    // ── Canvas Background ──
    const phonePalette = window.matchMedia('(max-width: 760px)').matches;
    ctx.fillStyle = phonePalette ? '#07174f' : '#080c14';
    ctx.fillRect(0, 0, w, h);

    // ── Matrix Grid Lines ──
    ctx.strokeStyle = phonePalette ? 'rgba(80, 145, 255, 0.13)' : 'rgba(255, 255, 255, 0.035)';
    ctx.lineWidth = 1;
    for (let c = 0; c <= BOARD_W; c++) {
      ctx.beginPath();
      ctx.moveTo(c * CELL + 0.5, 0);
      ctx.lineTo(c * CELL + 0.5, h);
      ctx.stroke();
    }
    for (let r = 0; r <= BOARD_H; r++) {
      ctx.beginPath();
      ctx.moveTo(0, r * CELL + 0.5);
      ctx.lineTo(w, r * CELL + 0.5);
      ctx.stroke();
    }

    // ── Locked Board Blocks ──
    for (let r = 0; r < BOARD_H; r++) {
      for (let c = 0; c < BOARD_W; c++) {
        const typeIndex = this.board[r][c] - 1;
        if (typeIndex >= 0) {
          this.drawBlock(ctx, c, r, rgb(COLORS[typeIndex]));
        }
      }
    }

    // ── Active & Ghost Piece ──
    if (!this.gameOver && this.cur) {
      // 1. Ghost Piece
      if (this.options.showGhost) {
        let ghost = { type: this.cur.type, M: this.cur.M };
        for (;;) {
          const t = { type: ghost.type, M: Mat3.translation(0, -1).multiply(ghost.M) };
          if (!this.isValid(t)) break;
          ghost = t;
        }
        if (this.pivotOf(ghost).y !== this.pivotOf(this.cur).y) {
          for (const q of this.cellsOf(ghost)) {
            if (q.y >= 0 && q.y < BOARD_H) {
              this.drawBlock(ctx, q.x, q.y, rgba(COLORS[this.cur.type], 0.45), true);
            }
          }
        }
      }

      // 2. Active Piece
      for (const q of this.cellsOf(this.cur)) {
        if (q.y >= 0 && q.y < BOARD_H) {
          this.drawBlock(ctx, q.x, q.y, rgb(COLORS[this.cur.type]));
        }
      }
    }

    // ── Particle & Floating FX ──
    if (this.options.showAnimations) {
      this.particles.update();
      this.particles.render(ctx);

      this.floats.update();
      this.floats.render(ctx);

      // 🐉 Update and render DRAGON ANIMATIONS!
      this.dragons.update();
      this.dragons.render(ctx);

      // Screen flash effect for 4-line clears
      if (this.screenFlash > 0) {
        ctx.globalAlpha = this.screenFlash * 0.3;
        ctx.fillStyle = '#ffdf00';
        ctx.fillRect(0, 0, w, h);
        ctx.globalAlpha = 1.0;
        this.screenFlash -= 0.05;
        if (this.screenFlash < 0) this.screenFlash = 0;
      }
    } else {
      this.shakeAmount = 0;
      this.screenFlash = 0;
    }

    ctx.restore();

    // ── Preview Canvases ──
    this.drawPiecePreview(this.previewCtx, this.previewCanvas, this.inMenu ? null : this.nextType);
    if (this.mobilePreviewCtx && this.mobilePreviewCanvas) {
      this.drawPiecePreview(this.mobilePreviewCtx, this.mobilePreviewCanvas, this.inMenu ? null : this.nextType);
    }
    this.drawHoldPreview();
  }

  drawPiecePreview(ctx, targetCanvas, type) {
    const pw = targetCanvas.width;
    const ph = targetCanvas.height;
    const cell = 17;

    ctx.fillStyle = '#121418';
    ctx.fillRect(0, 0, pw, ph);

    if (type === null || type === undefined) return;

    const shape = SHAPES[type];
    let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
    for (const [x, y] of shape) {
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;
    }

    const ox = (pw - (maxX - minX + 1) * cell) / 2;
    const oy = (ph - (maxY - minY + 1) * cell) / 2;

    // Transformation pipeline: Model -> Scale/Flip -> Center
    const V = Mat3.translation(ox, oy)
      .multiply(Mat3.scaling(cell, -cell))
      .multiply(Mat3.translation(-minX, -maxY));

    const color = rgb(COLORS[type]);
    for (const [x, y] of shape) {
      const s = V.apply(x, y);
      ctx.fillStyle = color;
      ctx.fillRect(s.x + 1, s.y + 1, cell - 2, cell - 2);

      ctx.fillStyle = 'rgba(255, 255, 255, 0.2)';
      ctx.fillRect(s.x + 1, s.y + 1, cell - 2, 2);
      ctx.fillRect(s.x + 1, s.y + 1, 2, cell - 2);
    }
  }

  drawHoldPreview() {
    this.drawPiecePreview(this.holdCtx, this.holdCanvas, this.holdType);
    if (this.mobileHoldCtx && this.mobileHoldCanvas) {
      this.drawPiecePreview(this.mobileHoldCtx, this.mobileHoldCanvas, this.holdType);
    }
  }

  // ═══════════════════════ Input Handling ══════════════════════════════

  clearDas(code = null) {
    if (code) {
      const entry = this.dasTimers.get(code);
      if (entry) {
        clearTimeout(entry.delay);
        clearInterval(entry.repeat);
        this.dasTimers.delete(code);
      }
      return;
    }
    for (const entry of this.dasTimers.values()) {
      clearTimeout(entry.delay);
      clearInterval(entry.repeat);
    }
    this.dasTimers.clear();
  }

  handleKeyUp(ev) {
    this.clearDas(ev.code);
  }

  handleKey(ev) {
    if (ev.ctrlKey || ev.metaKey || ev.altKey) return;

    const key = ev.key;
    const code = ev.code;

    if (key === 'm' || key === 'M') {
      MenuManager.toggleSound();
      return;
    }

    if (this.inMenu || this.inCountdown) return;

    // Quick toggles
    if (key === 'n' || key === 'N') {
      this.newGame();
      const pauseBtn = document.getElementById('btn-pause');
      if (pauseBtn) pauseBtn.textContent = '⏸ Pause';
      return;
    }
    if (key === 'p' || key === 'P') {
      this.togglePause();
      return;
    }

    if (this.paused || this.gameOver) return;
    if (ev.repeat) {
      ev.preventDefault();
      return;
    }

    const keys = this.options.keys;
    const runAction = (action) => {
      if (this.paused || this.gameOver || this.inMenu || this.inCountdown) return;
      switch (action) {
        case 'left':
          if (this.tryMove(-1, 0)) this.sound.playMove();
          break;
        case 'right':
          if (this.tryMove(1, 0)) this.sound.playMove();
          break;
        case 'down':
          if (this.tryMove(0, -1)) {
            this.score += 1 * (this.isFrenzy ? 2 : 1);
            this.updateHUD();
          } else {
            this.lockPiece();
          }
          break;
      }
    };

    const startRepeat = (action) => {
      runAction(action);
      this.clearDas(code);
      const delay = setTimeout(() => {
        const repeat = setInterval(() => runAction(action), this.options.arrSpeed);
        const cur = this.dasTimers.get(code);
        if (cur) cur.repeat = repeat;
      }, this.options.dasDelay);
      this.dasTimers.set(code, { delay, repeat: null });
    };

    let handled = true;
    if (code === keys.left || code === 'KeyA') {
      startRepeat('left');
    } else if (code === keys.right || code === 'KeyD') {
      startRepeat('right');
    } else if (code === keys.down || code === 'KeyS') {
      startRepeat('down');
    } else if (code === keys.rotate || code === 'KeyW') {
      this.tryRotate();
    } else if (code === keys.flip) {
      this.tryFlip();
    } else if (code === keys.hold || code === 'ShiftLeft' || code === 'ShiftRight') {
      this.holdPiece();
    } else if (code === keys.drop) {
      this.hardDrop();
    } else {
      handled = false;
    }

    if (handled) {
      ev.preventDefault();
    }
  }

  handleCanvasClick() {
    if (!this.options.mouseControl) return;
    if (this.inMenu || this.inCountdown || this.paused || this.gameOver) return;
    this.tryRotate();
  }
}

// ============================================================================
//  7. Menu Manager
// ============================================================================

class MenuManager {
  static currentGame = null;
  static selectedMode = 'blitz';
  static touchControlsForced = null; // null = auto (CSS), true/false = user override
  static optionsReturnTo = 'menu';
  static listeningBind = null;
  static introTimer = null;

  static DEFAULT_OPTIONS = {
    mouseControl: true,
    showAnimations: true,
    showGhost: true,
    dasDelay: 170,
    arrSpeed: 50,
    sfxVolume: 100,
    musicVolume: 35,
    keys: {
      right: 'ArrowRight',
      left: 'ArrowLeft',
      rotate: 'ArrowUp',
      flip: 'KeyF',
      down: 'ArrowDown',
      drop: 'Space',
      hold: 'KeyC',
    },
  };

  static playStartupIntro() {
    const intro = document.getElementById('intro-overlay');
    const menu = document.getElementById('menu-overlay');
    if (!intro || !menu) return;

    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    this.introTimer = setTimeout(() => {
      intro.classList.remove('active');
      intro.setAttribute('aria-hidden', 'true');
      menu.classList.add('active');
      try {
        this.currentGame?.sound.cancelIntro();
        this.currentGame?.startMenuMusic();
      } catch (error) {
        console.warn('Menu audio could not start:', error);
      }
      this.introTimer = null;
    }, reducedMotion ? 450 : 2450);

    // Audio is optional; it must never prevent the loading screen from finishing.
    try {
      this.currentGame?.sound.playIntro();
    } catch (error) {
      console.warn('Intro audio could not start:', error);
      this.currentGame?.sound.cancelIntro();
    }
  }

  static init() {
    if (!localStorage.getItem('brickblitz_joined_at')) localStorage.setItem('brickblitz_joined_at', String(Date.now()));
    const gameCanvas = document.getElementById('game-canvas');
    const previewCanvas = document.getElementById('preview-canvas');
    const holdCanvas = document.getElementById('hold-canvas');

    this.currentGame = new BrickBlitzGame(gameCanvas, previewCanvas, holdCanvas);
    this.currentGame.setMode(this.selectedMode);

    this.loadOptions();
    this.loadHighScores();
    this.syncSoundUI();
    this.bindMenuEvents();
    this.bindOptionsEvents();
    this.bindGameControls();
    this.bindInfoPopups();
    this.bindCommunityEvents();
    this.setupTouchControls();
    this.fitBoardToViewport();
    this.syncNetworkMode();
    this.playStartupIntro();
    this.bindAudioLifecycle();
    document.addEventListener('pointerdown', () => {
      if (this.currentGame?.inMenu && this.currentGame.menuMusic.paused) this.currentGame.startMenuMusic();
    }, { once: true, capture: true });

    window.addEventListener('online', () => this.syncNetworkMode());
    window.addEventListener('offline', () => this.syncNetworkMode());
    this.networkMonitor = setInterval(() => {
      if (!document.hidden) this.syncNetworkMode();
    }, 5000);
    window.addEventListener('resize', () => this.fitBoardToViewport());
    window.addEventListener('orientationchange', () => {
      setTimeout(() => this.fitBoardToViewport(), 120);
    });
  }

  static suspendAppAudio() {
    const game = this.currentGame;
    if (!game || game.appSuspended) return;
    game.appSuspended = true;
    this.appAudioWasPlaying = !game.menuMusic.paused || !game.backgroundMusic.paused || game.inMenu;
    game.pauseBackgroundMusic();
    game.sound.cancelIntro();

    if (this.introTimer) {
      clearTimeout(this.introTimer);
      this.introTimer = null;
      document.getElementById('intro-overlay')?.classList.remove('active');
      document.getElementById('intro-overlay')?.setAttribute('aria-hidden', 'true');
      document.getElementById('menu-overlay')?.classList.add('active');
    }
  }

  static resumeAppAudio() {
    const game = this.currentGame;
    if (!game || !game.appSuspended) return;
    game.appSuspended = false;
    this.syncNetworkMode();
    if (!this.appAudioWasPlaying) return;
    this.appAudioWasPlaying = false;

    if (game.inMenu) {
      game.startMenuMusic();
    } else if (!game.paused && !game.gameOver && !game.inCountdown) {
      game.startBackgroundMusic();
    }
  }

  static bindAudioLifecycle() {
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) this.suspendAppAudio();
      else this.resumeAppAudio();
    });
    window.addEventListener('pagehide', () => this.suspendAppAudio());
    window.addEventListener('beforeunload', () => this.suspendAppAudio());
    window.addEventListener('pageshow', () => this.resumeAppAudio());

    // Tauri emits these directly from Android's Activity lifecycle, including
    // when the app is sent behind another app or the phone returns to home.
    const tauriEvents = window.__TAURI__?.event;
    tauriEvents?.listen?.('tauri://suspended', () => this.suspendAppAudio()).catch(() => {});
    tauriEvents?.listen?.('tauri://resumed', () => this.resumeAppAudio()).catch(() => {});
  }

  static loadOptions() {
    let saved = null;
    try {
      saved = JSON.parse(localStorage.getItem('brickblitz_options') || 'null');
    } catch (_) {}

    const opts = {
      ...this.DEFAULT_OPTIONS,
      ...(saved || {}),
      keys: {
        ...this.DEFAULT_OPTIONS.keys,
        ...((saved && saved.keys) || {}),
      },
    };
    this.applyOptions(opts);
  }

  static saveOptions() {
    if (!this.currentGame) return;
    localStorage.setItem('brickblitz_options', JSON.stringify(this.currentGame.options));
  }

  static applyOptions(opts) {
    if (!this.currentGame) return;
    this.currentGame.options = opts;
    this.currentGame.sound.volume = Math.max(0, Math.min(1, opts.sfxVolume / 100));
    this.currentGame.updateBackgroundMusicVolume();
    this.syncOptionsUI();
  }

  static formatKeyCode(code) {
    if (!code) return '---';
    if (code === 'ArrowRight') return 'RIGHT ARROW';
    if (code === 'ArrowLeft') return 'LEFT ARROW';
    if (code === 'ArrowUp') return 'UP ARROW';
    if (code === 'ArrowDown') return 'DOWN ARROW';
    if (code === 'Space') return 'SPACE';
    if (code.startsWith('Key')) return code.slice(3);
    if (code.startsWith('Digit')) return code.slice(5);
    return code.toUpperCase();
  }

  static syncOptionsUI() {
    if (!this.currentGame) return;
    const opts = this.currentGame.options;

    const mouseEl = document.getElementById('opt-mouse');
    const animEl = document.getElementById('opt-anim');
    const ghostEl = document.getElementById('opt-ghost');
    const dasEl = document.getElementById('opt-das-val');
    const arrEl = document.getElementById('opt-arr-val');
    const volEl = document.getElementById('opt-vol-val');
    const musicVolEl = document.getElementById('opt-music-vol-val');

    if (mouseEl) mouseEl.checked = !!opts.mouseControl;
    if (animEl) animEl.checked = !!opts.showAnimations;
    if (ghostEl) ghostEl.checked = !!opts.showGhost;
    if (dasEl) dasEl.textContent = `${opts.dasDelay} ms`;
    if (arrEl) arrEl.textContent = `${opts.arrSpeed} ms`;
    if (volEl) volEl.textContent = `${opts.sfxVolume}%`;
    if (musicVolEl) musicVolEl.textContent = `${opts.musicVolume}%`;

    document.querySelectorAll('.opt-pill[data-bind]').forEach((btn) => {
      const bind = btn.getAttribute('data-bind');
      btn.classList.toggle('listening', this.listeningBind === bind);
      btn.textContent = this.listeningBind === bind
        ? 'PRESS KEY...'
        : this.formatKeyCode(opts.keys[bind]);
    });
  }

  static openOptions(from = 'menu') {
    this.optionsReturnTo = from;
    this.listeningBind = null;
    this.syncOptionsUI();
    document.getElementById('menu-overlay')?.classList.remove('active');
    document.getElementById('pause-overlay')?.classList.remove('active');
    document.getElementById('options-overlay')?.classList.add('active');
    requestAnimationFrame(() => this.fitBoardToViewport());
  }

  static closeOptions() {
    this.listeningBind = null;
    this.syncOptionsUI();
    document.getElementById('options-overlay')?.classList.remove('active');
    if (this.optionsReturnTo === 'pause' && this.currentGame && this.currentGame.paused) {
      document.getElementById('pause-overlay')?.classList.add('active');
    } else {
      document.getElementById('menu-overlay')?.classList.add('active');
    }
    requestAnimationFrame(() => this.fitBoardToViewport());
  }

  static bindOptionsEvents() {
    document.getElementById('opt-mouse')?.addEventListener('change', (ev) => {
      this.currentGame.options.mouseControl = ev.target.checked;
      this.saveOptions();
    });

    document.getElementById('opt-anim')?.addEventListener('change', (ev) => {
      this.currentGame.options.showAnimations = ev.target.checked;
      this.saveOptions();
    });

    document.getElementById('opt-ghost')?.addEventListener('change', (ev) => {
      this.currentGame.options.showGhost = ev.target.checked;
      this.saveOptions();
    });

    document.querySelectorAll('.opt-pill[data-bind]').forEach((btn) => {
      btn.addEventListener('click', (ev) => {
        ev.currentTarget.blur();
        const bind = btn.getAttribute('data-bind');
        this.listeningBind = this.listeningBind === bind ? null : bind;
        this.syncOptionsUI();
      });
    });

    document.querySelectorAll('.opt-step-btn[data-step]').forEach((btn) => {
      btn.addEventListener('click', (ev) => {
        ev.currentTarget.blur();
        const stepType = btn.getAttribute('data-step');
        const dir = parseInt(btn.getAttribute('data-dir'), 10);
        const opts = this.currentGame.options;

        if (stepType === 'das') {
          opts.dasDelay = Math.max(50, Math.min(400, opts.dasDelay + dir * 20));
        } else if (stepType === 'arr') {
          opts.arrSpeed = Math.max(20, Math.min(150, opts.arrSpeed + dir * 10));
        } else if (stepType === 'vol') {
          opts.sfxVolume = Math.max(0, Math.min(100, opts.sfxVolume + dir * 5));
          this.currentGame.sound.volume = opts.sfxVolume / 100;
          this.currentGame.sound.playMove();
        } else if (stepType === 'music') {
          opts.musicVolume = Math.max(0, Math.min(100, opts.musicVolume + dir * 5));
          this.currentGame.updateBackgroundMusicVolume();
        }
        this.saveOptions();
        this.syncOptionsUI();
      });
    });

    document.getElementById('opt-reset-scores')?.addEventListener('click', (ev) => {
      ev.currentTarget.blur();
      localStorage.removeItem('brickblitz_hi_blitz');
      localStorage.removeItem('brickblitz_hi_marathon');
      this.loadHighScores();
    });

    document.getElementById('opt-reset-opts')?.addEventListener('click', (ev) => {
      ev.currentTarget.blur();
      const fresh = {
        ...this.DEFAULT_OPTIONS,
        keys: { ...this.DEFAULT_OPTIONS.keys },
      };
      this.applyOptions(fresh);
      this.saveOptions();
    });

    document.getElementById('opt-done')?.addEventListener('click', (ev) => {
      ev.currentTarget.blur();
      this.closeOptions();
    });
  }

  static loadHighScores() {
    const blitzHi = parseInt(localStorage.getItem('brickblitz_hi_blitz') || '0', 10);
    const marathonHi = parseInt(localStorage.getItem('brickblitz_hi_marathon') || '0', 10);

    const hiBlitzEl = document.getElementById('hi-blitz');
    const hiMarathonEl = document.getElementById('hi-marathon');
    if (hiBlitzEl) hiBlitzEl.textContent = blitzHi.toLocaleString();
    if (hiMarathonEl) hiMarathonEl.textContent = marathonHi.toLocaleString();

    if (this.currentGame) {
      this.currentGame.loadHighScore();
    }
  }

  static syncSoundUI() {
    const muted = this.currentGame ? this.currentGame.sound.muted : localStorage.getItem('brickblitz_muted') === 'true';
    const sideSound = document.getElementById('btn-sound');
    const menuSound = document.getElementById('btn-menu-sound');
    if (sideSound) sideSound.textContent = muted ? '🔇 Muted' : '🔊 Sound';
    if (menuSound) menuSound.textContent = muted ? '🔇   Sound: Off' : '🔊   Sound: On';
  }

  static renderLocalProfile() {
    const getCount = (key) => parseInt(localStorage.getItem(key) || '0', 10) || 0;
    const blitzGames = getCount('brickblitz_games_blitz');
    const marathonGames = getCount('brickblitz_games_marathon');
    const name = community.profile?.username || localStorage.getItem('brickblitz_player_name') || 'Guest Player';
    const values = {
      'local-profile-name': name === 'Guest Player' || name.startsWith('@') ? name : `@${name}`,
      'profile-blitz-best': getCount('brickblitz_hi_blitz').toLocaleString(),
      'profile-marathon-best': getCount('brickblitz_hi_marathon').toLocaleString(),
      'profile-join-date': new Date(parseInt(localStorage.getItem('brickblitz_joined_at') || Date.now(), 10)).toLocaleDateString(),
      'profile-games-played': (blitzGames + marathonGames).toLocaleString(),
      'profile-total-lines': getCount('brickblitz_total_lines').toLocaleString(),
      'profile-favorite-mode': blitzGames === marathonGames ? '—' : blitzGames > marathonGames ? 'Blitz' : 'Marathon',
    };
    Object.entries(values).forEach(([id, value]) => {
      const el = document.getElementById(id);
      if (el) el.textContent = value;
    });
  }

  static toggleSound() {
    if (!this.currentGame) return;
    this.currentGame.sound.toggleMute();
    this.currentGame.updateBackgroundMusicVolume();
    this.syncSoundUI();
  }

  static bindMenuEvents() {
    // Play button
    const playBtn = document.getElementById('btn-play');
    if (playBtn) {
      playBtn.addEventListener('click', (ev) => {
        ev.currentTarget.blur();
        this.startGame();
      });
    }

    // Mode pills inside entrance menu
    document.querySelectorAll('.mode-pill-btn[data-mode]').forEach((btn) => {
      btn.addEventListener('click', (ev) => {
        ev.currentTarget.blur();
        this.selectedMode = btn.getAttribute('data-mode');
        document.querySelectorAll('.mode-pill-btn').forEach((b) => b.classList.remove('active'));
        btn.classList.add('active');
        if (this.currentGame) {
          this.currentGame.setMode(this.selectedMode);
        }
      });
    });

    // Entrance icon buttons
    document.getElementById('btn-menu-sound')?.addEventListener('click', (ev) => {
      ev.currentTarget.blur();
      this.toggleSound();
    });

    document.getElementById('btn-open-help')?.addEventListener('click', (ev) => {
      ev.currentTarget.blur();
      this.openPopup('controls');
    });

    document.getElementById('btn-open-settings')?.addEventListener('click', (ev) => {
      ev.currentTarget.blur();
      this.openOptions('menu');
    });

    document.getElementById('btn-open-about')?.addEventListener('click', (ev) => {
      ev.currentTarget.blur();
      this.openPopup('about');
    });

    const moreButton = document.getElementById('btn-menu-more');
    const morePanel = document.getElementById('menu-more-panel');
    moreButton?.addEventListener('click', (ev) => {
      ev.stopPropagation();
      const open = morePanel?.classList.toggle('open') || false;
      moreButton.setAttribute('aria-expanded', String(open));
    });
    morePanel?.addEventListener('click', (ev) => {
      if (ev.target.closest('button')) {
        morePanel.classList.remove('open');
        moreButton?.setAttribute('aria-expanded', 'false');
      }
    });
    document.addEventListener('click', (ev) => {
      if (!ev.target.closest('.menu-more-wrap')) {
        morePanel?.classList.remove('open');
        moreButton?.setAttribute('aria-expanded', 'false');
      }
    });
    const profile = document.getElementById('profile-overlay');
    const closeProfile = () => {
      profile?.classList.remove('active');
      profile?.setAttribute('aria-hidden', 'true');
      document.getElementById('menu-overlay')?.classList.add('active');
    };
    document.getElementById('btn-open-profile')?.addEventListener('click', () => {
      this.renderLocalProfile();
      document.getElementById('menu-overlay')?.classList.remove('active');
      profile?.classList.add('active');
      profile?.setAttribute('aria-hidden', 'false');
    });
    document.getElementById('btn-profile-close')?.addEventListener('click', closeProfile);
    const openAccountProfile = async () => {
      closeProfile();
      await this.openCommunityModal('best', 'profile');
    };
    document.getElementById('btn-profile-account')?.addEventListener('click', openAccountProfile);
    document.getElementById('btn-profile-account-text')?.addEventListener('click', openAccountProfile);

    // Pause overlay buttons
    document.getElementById('btn-resume')?.addEventListener('click', (ev) => {
      ev.currentTarget.blur();
      this.currentGame?.togglePause();
    });

    document.getElementById('btn-pause-options')?.addEventListener('click', (ev) => {
      ev.currentTarget.blur();
      this.openOptions('pause');
    });

    document.getElementById('btn-pause-restart')?.addEventListener('click', (ev) => {
      ev.currentTarget.blur();
      this.startGame();
    });

    document.getElementById('btn-pause-help')?.addEventListener('click', (ev) => {
      ev.currentTarget.blur();
      this.openPopup('controls');
    });

    document.getElementById('btn-pause-quit')?.addEventListener('click', (ev) => {
      ev.currentTarget.blur();
      this.showStartMenu();
    });

    // Game Over overlay buttons
    document.getElementById('btn-go-again')?.addEventListener('click', (ev) => {
      ev.currentTarget.blur();
      this.startGame();
    });

    document.getElementById('btn-go-menu')?.addEventListener('click', (ev) => {
      ev.currentTarget.blur();
      this.showStartMenu();
    });
  }

  static bindGameControls() {
    const game = this.currentGame;
    const gameCanvas = document.getElementById('game-canvas');

    // Single global keyboard handler
    document.addEventListener('keydown', (ev) => {
      const popupOpen = document.getElementById('info-popup')?.classList.contains('open');
      const optionsOpen = document.getElementById('options-overlay')?.classList.contains('active');
      const commOpen = document.getElementById('community-modal')?.classList.contains('open');

      if (optionsOpen && this.listeningBind) {
        ev.preventDefault();
        if (ev.key !== 'Escape') {
          this.currentGame.options.keys[this.listeningBind] = ev.code;
          this.saveOptions();
        }
        this.listeningBind = null;
        this.syncOptionsUI();
        return;
      }

      if (ev.key === 'Escape') {
        if (commOpen) {
          ev.preventDefault();
          this.closeCommunityModal();
          return;
        }
        if (popupOpen) {
          ev.preventDefault();
          this.closePopup();
          return;
        }
        if (optionsOpen) {
          ev.preventDefault();
          this.closeOptions();
          return;
        }
        if (game && !game.inMenu && !game.gameOver) {
          ev.preventDefault();
          game.togglePause();
          return;
        }
      }

      if (popupOpen || optionsOpen || commOpen) return;
      if (game && game.inMenu && (ev.key === 'Enter' || ev.key === ' ')) {
        ev.preventDefault();
        this.startGame();
        return;
      }
      if (game) game.handleKey(ev);
    });

    document.addEventListener('keyup', (ev) => {
      if (game) game.handleKeyUp(ev);
    });

    window.addEventListener('blur', () => {
      if (game) game.clearDas();
    });

    // Canvas click to rotate (skip if just handled by touch gesture)
    let lastTouchTime = 0;
    gameCanvas.addEventListener('click', () => {
      if (Date.now() - lastTouchTime < 400) return;
      game.handleCanvasClick();
    });

    // Canvas touch gestures
    this.setupCanvasTouchGestures(gameCanvas, game, () => {
      lastTouchTime = Date.now();
    });

    // Side buttons
    document.getElementById('btn-pause')?.addEventListener('click', (ev) => {
      ev.currentTarget.blur();
      game.togglePause();
    });

    document.getElementById('btn-sound')?.addEventListener('click', (ev) => {
      ev.currentTarget.blur();
      this.toggleSound();
    });
  }

  static startGame() {
    if (!this.currentGame) return;
    this.currentGame.setMode(this.selectedMode);
    const pauseBtn = document.getElementById('btn-pause');
    if (pauseBtn) pauseBtn.textContent = '⏸ Pause';
    this.currentGame.newGame({ withCountdown: true });
    this.fitBoardToViewport();
  }

  static showStartMenu() {
    if (this.currentGame) {
      this.currentGame.stopTimers();
      this.currentGame.pauseBackgroundMusic();
      this.currentGame.clearCountdown();
      this.currentGame.endFrenzy();
      this.currentGame.paused = false;
      this.currentGame.gameOver = false;
      this.currentGame.inMenu = true;
      this.currentGame.hideAllOverlays();
      this.currentGame.board = Array.from({ length: BOARD_H }, () => Array(BOARD_W).fill(0));
      this.currentGame.holdType = null;
    }

    this.loadHighScores();
    const menu = document.getElementById('menu-overlay');
    if (menu) menu.classList.add('active');
    this.currentGame?.startMenuMusic();
    const pauseBtn = document.getElementById('btn-pause');
    if (pauseBtn) pauseBtn.textContent = '⏸ Pause';
  }

  static bindInfoPopups() {
    const popup = document.getElementById('info-popup');
    const closeBtn = document.getElementById('popup-close');

    document.querySelectorAll('.info-pill-btn[data-popup]').forEach((btn) => {
      btn.addEventListener('click', (ev) => {
        ev.currentTarget.blur();
        this.openPopup(btn.getAttribute('data-popup'));
      });
    });

    closeBtn?.addEventListener('click', () => this.closePopup());
    popup?.addEventListener('click', (ev) => {
      if (ev.target === popup) this.closePopup();
    });
  }

  static openPopup(type) {
    const popup = document.getElementById('info-popup');
    const titleEl = document.getElementById('popup-title');
    const bodyEl = document.getElementById('popup-body');
    if (!popup || !titleEl || !bodyEl) return;

    if (type === 'objective') {
      titleEl.textContent = 'Objective';
      bodyEl.innerHTML = `
        <p>Clear horizontal lines by moving, rotating, and mirroring falling blocks to fill every cell across a row.</p>
        <p><strong>Blitz Mode:</strong> Score as many points as possible in 2 minutes. Fill the Blitz Meter to trigger <strong>Frenzy Mode (2× score)</strong> for 10 seconds.</p>
        <p><strong>Marathon Mode:</strong> Endless classic play—every 10 lines increases the level and drop speed.</p>
      `;
    } else if (type === 'controls') {
      titleEl.textContent = 'Controls & Scores';
      bodyEl.innerHTML = `
        <div class="controls-grid">
          <div class="controls-box android-controls-box">
            <h4>Android Phone Controls</h4>
            <p class="android-controls-intro">Use the game board as your touch surface:</p>
            <div class="android-control-row"><strong>Tap once</strong><span>Rotate the falling piece 90° clockwise.</span></div>
            <div class="android-control-row"><strong>Swipe slowly ← / →</strong><span>Move the piece left or right. Keep swiping to move farther.</span></div>
            <div class="android-control-row"><strong>Drag slowly ↓</strong><span>Soft-drop the piece one row at a time while your finger moves down.</span></div>
            <div class="android-control-row"><strong>Flick quickly ↓</strong><span>Hard-drop the piece straight to the landing spot and lock it in place.</span></div>
            <div class="android-control-row"><strong>Tap with 2 fingers</strong><span>Mirror-flip the current piece horizontally.</span></div>
            <div class="android-control-row"><strong>Press and hold</strong><span>Keep one finger still on the board for about half a second to hold or swap a piece.</span></div>
            <div class="android-control-row"><strong>Pause · Pad</strong><span>Use the Ⅱ button to pause. Tap <strong>Pad</strong> to show the optional on-screen controls.</span></div>
          </div>
          <div class="controls-box">
            <h4>Keyboard &amp; Mouse</h4>
            <div class="ctrl-line"><span>Move</span><span><kbd>←</kbd> <kbd>→</kbd> / <kbd>A</kbd> <kbd>D</kbd></span></div>
            <div class="ctrl-line"><span>Rotate 90°</span><span><kbd>↑</kbd> / <kbd>W</kbd> / Click</span></div>
            <div class="ctrl-line"><span>Mirror Flip</span><span><kbd>F</kbd></span></div>
            <div class="ctrl-line"><span>Soft Drop</span><span><kbd>↓</kbd> / <kbd>S</kbd></span></div>
            <div class="ctrl-line"><span>Hard Drop</span><span><kbd>Space</kbd></span></div>
            <div class="ctrl-line"><span>Hold Piece</span><span><kbd>C</kbd> / <kbd>Shift</kbd></span></div>
            <div class="ctrl-line"><span>Pause / Mute</span><span><kbd>P</kbd> / <kbd>M</kbd></span></div>
          </div>
          <div class="controls-box">
            <h4>Line &amp; Touch Scores</h4>
            <div class="ctrl-line"><span>Single (1 Line)</span><strong>100 × Lvl</strong></div>
            <div class="ctrl-line"><span>Double (2 Lines)</span><strong>300 × Lvl</strong></div>
            <div class="ctrl-line"><span>Triple (3 Lines)</span><strong>500 × Lvl</strong></div>
            <div class="ctrl-line"><span>Blitz Quad (4)</span><strong>1000 × Lvl</strong></div>
            <div class="ctrl-line"><span>Frenzy Active</span><strong>2× All Points</strong></div>
            <div class="ctrl-line"><span>Touch</span><span>Tap Rot · Swipe</span></div>
          </div>
        </div>
      `;
    } else if (type === 'gameplay') {
      titleEl.textContent = 'Gameplay Info';
      bodyEl.innerHTML = `
        <ul>
          <li><strong>Mirror Flip (F):</strong> Reflects the active piece horizontally around its pivot—great for tight fits.</li>
          <li><strong>Blitz Meter:</strong> Charges +1% per hard drop, +15% per line, and +50% on a 4-line Quad. At 100%, Frenzy activates for 10 seconds with 2× points.</li>
          <li><strong>Hold &amp; Ghost:</strong> Store one piece for later with Hold, and use the outline Ghost Piece at the bottom to line up drops.</li>
        </ul>
      `;
    } else if (type === 'about') {
      titleEl.textContent = 'About BrickBlitz';
      bodyEl.innerHTML = `
        <div class="about-hero">
          <div class="about-block-mark" aria-hidden="true"><i></i><i></i><i></i><i></i></div>
          <div class="about-wordmark">BRICK<span>BLITZ</span></div>
          <div class="about-tagline">Stack up. Strike fast.</div>
        </div>
        <p class="about-description">BrickBlitz is a fast-paced arcade block puzzle with Blitz and Marathon modes, built for quick games and high-score runs.</p>
        <div class="about-credit-card">
          <span>BUILT BY</span>
          <strong>Jinnad · David · Mousam · Kuheli</strong>
        </div>
        <div class="about-credit-card about-tech-card">
          <span>MADE WITH</span>
          <strong>Tauri · HTML · CSS · JavaScript</strong>
        </div>
        <p class="about-footer">An independent game project, made with care by the BrickBlitz team.</p>
      `;
    } else if (type === 'settings') {
      const muted = this.currentGame ? this.currentGame.sound.muted : false;
      titleEl.textContent = 'Settings';
      bodyEl.innerHTML = `
        <div class="controls-box" style="margin-bottom:12px;">
          <div class="ctrl-line" style="align-items:center;">
            <span><strong>Sound Effects</strong></span>
            <button id="popup-sound-toggle" class="info-pill-btn" style="padding:5px 14px;">${muted ? 'OFF' : 'ON'}</button>
          </div>
        </div>
        <div class="controls-box">
          <h4>High Scores</h4>
          <div class="ctrl-line"><span>Blitz Best</span><strong>${(parseInt(localStorage.getItem('brickblitz_hi_blitz') || '0', 10)).toLocaleString()}</strong></div>
          <div class="ctrl-line"><span>Marathon Best</span><strong>${(parseInt(localStorage.getItem('brickblitz_hi_marathon') || '0', 10)).toLocaleString()}</strong></div>
          <div style="margin-top:10px;text-align:center;">
            <button id="popup-reset-scores" class="info-pill-btn" style="border-color:#dc2626;color:#dc2626;">Reset High Scores</button>
          </div>
        </div>
      `;

      document.getElementById('popup-sound-toggle')?.addEventListener('click', (ev) => {
        this.toggleSound();
        ev.currentTarget.textContent = this.currentGame?.sound.muted ? 'OFF' : 'ON';
      });

      document.getElementById('popup-reset-scores')?.addEventListener('click', () => {
        localStorage.removeItem('brickblitz_hi_blitz');
        localStorage.removeItem('brickblitz_hi_marathon');
        this.loadHighScores();
        this.openPopup('settings');
      });
    }

    popup.classList.add('open');
    popup.setAttribute('aria-hidden', 'false');
  }

  static closePopup() {
    const popup = document.getElementById('info-popup');
    if (!popup) return;
    popup.classList.remove('open');
    popup.setAttribute('aria-hidden', 'true');
  }

  static setupTouchControls() {
    const game = this.currentGame;
    const touchWrap = document.getElementById('touch-controls');
    const toggleBtn = document.getElementById('btn-touch-toggle');

    const applyTouchVisibility = () => {
      if (!touchWrap) return;
      if (this.touchControlsForced === true) {
        touchWrap.classList.add('visible');
        touchWrap.style.display = 'flex';
        if (toggleBtn) toggleBtn.textContent = '🎮 Touch: ON';
      } else if (this.touchControlsForced === false) {
        touchWrap.classList.remove('visible');
        touchWrap.style.display = 'none';
        if (toggleBtn) toggleBtn.textContent = '🎮 Touch: OFF';
      } else {
        touchWrap.classList.remove('visible');
        touchWrap.style.display = '';
        if (toggleBtn) toggleBtn.textContent = '🎮 Touch Pad';
      }
      this.fitBoardToViewport();
    };

    toggleBtn?.addEventListener('click', (ev) => {
      ev.currentTarget.blur();
      if (this.touchControlsForced === null) this.touchControlsForced = true;
      else if (this.touchControlsForced === true) this.touchControlsForced = false;
      else this.touchControlsForced = null;
      applyTouchVisibility();
    });
    document.getElementById('btn-mobile-touch-toggle')?.addEventListener('click', () => toggleBtn?.click());
    document.getElementById('btn-mobile-pause')?.addEventListener('click', () => game?.togglePause());
    applyTouchVisibility();

    if (!touchWrap) return;

    const triggerAction = (action) => {
      if (!game || game.inMenu || game.inCountdown || game.paused || game.gameOver) return;
      switch (action) {
        case 'left':
          if (game.tryMove(-1, 0)) game.sound.playMove();
          break;
        case 'right':
          if (game.tryMove(1, 0)) game.sound.playMove();
          break;
        case 'down':
          if (game.tryMove(0, -1)) {
            game.score += 1 * (game.isFrenzy ? 2 : 1);
            game.updateHUD();
          } else {
            game.lockPiece();
          }
          break;
        case 'rotate':
          game.tryRotate();
          break;
        case 'flip':
          game.tryFlip();
          break;
        case 'drop':
          game.hardDrop();
          break;
        case 'hold':
          game.holdPiece();
          break;
      }
    };

    const repeatable = new Set(['left', 'right', 'down']);
    touchWrap.querySelectorAll('.touch-btn[data-action]').forEach((btn) => {
      const action = btn.getAttribute('data-action');
      let delayTimer = null;
      let repeatTimer = null;

      const stopRepeat = () => {
        if (delayTimer) { clearTimeout(delayTimer); delayTimer = null; }
        if (repeatTimer) { clearInterval(repeatTimer); repeatTimer = null; }
        btn.classList.remove('pressed');
      };

      btn.addEventListener('pointerdown', (ev) => {
        ev.preventDefault();
        btn.classList.add('pressed');
        triggerAction(action);
        if (repeatable.has(action)) {
          delayTimer = setTimeout(() => {
            repeatTimer = setInterval(() => triggerAction(action), 65);
          }, 170);
        }
      });

      btn.addEventListener('pointerup', stopRepeat);
      btn.addEventListener('pointercancel', stopRepeat);
      btn.addEventListener('pointerleave', stopRepeat);
    });
  }

  static setupCanvasTouchGestures(canvas, game, onTouchEnd) {
    let startX = 0;
    let startY = 0;
    let anchorX = 0;
    let anchorY = 0;
    let startTime = 0;
    let moved = false;
    let multiTouch = false;
    let multiStartX = 0;
    let multiStartY = 0;
    let multiMoved = false;
    let heldByGesture = false;
    let holdTimer = null;

    canvas.addEventListener('touchstart', (ev) => {
      if (ev.touches.length > 1) {
        multiTouch = true;
        moved = true;
        const a = ev.touches[0];
        const b = ev.touches[1];
        multiStartX = (a.clientX + b.clientX) / 2;
        multiStartY = (a.clientY + b.clientY) / 2;
        multiMoved = false;
        if (holdTimer) clearTimeout(holdTimer);
        return;
      }
      multiTouch = false;
      heldByGesture = false;
      const t = ev.touches[0];
      startX = anchorX = t.clientX;
      startY = anchorY = t.clientY;
      startTime = Date.now();
      moved = false;
      if (!game.inMenu && !game.inCountdown && !game.paused && !game.gameOver) {
        holdTimer = setTimeout(() => {
          heldByGesture = true;
          game.holdPiece();
        }, 520);
      }
    }, { passive: true });

    canvas.addEventListener('touchmove', (ev) => {
      if (ev.touches.length > 1) {
        ev.preventDefault();
        const a = ev.touches[0];
        const b = ev.touches[1];
        if (Math.hypot((a.clientX + b.clientX) / 2 - multiStartX, (a.clientY + b.clientY) / 2 - multiStartY) > 18) multiMoved = true;
        return;
      }
      if (ev.touches.length !== 1 || game.inMenu || game.inCountdown || game.paused || game.gameOver) return;
      ev.preventDefault();
      const t = ev.touches[0];
      if (Math.hypot(t.clientX - startX, t.clientY - startY) > 14 && holdTimer) {
        clearTimeout(holdTimer);
        holdTimer = null;
      }
      const stepX = 30;
      const stepY = 32;

      while (t.clientX - anchorX >= stepX) {
        if (game.tryMove(1, 0)) game.sound.playMove();
        anchorX += stepX;
        moved = true;
      }
      while (anchorX - t.clientX >= stepX) {
        if (game.tryMove(-1, 0)) game.sound.playMove();
        anchorX -= stepX;
        moved = true;
      }
      while (t.clientY - anchorY >= stepY) {
        if (game.tryMove(0, -1)) {
          game.score += 1 * (game.isFrenzy ? 2 : 1);
          game.updateHUD();
        }
        anchorY += stepY;
        moved = true;
      }
    }, { passive: false });

    canvas.addEventListener('touchend', (ev) => {
      onTouchEnd();
      if (ev.touches.length > 0) return;
      if (holdTimer) { clearTimeout(holdTimer); holdTimer = null; }
      if (game.inMenu || game.inCountdown || game.paused || game.gameOver) return;
      const t = ev.changedTouches[0];
      if (!t) return;
      const dx = t.clientX - startX;
      const dy = t.clientY - startY;
      const dt = Date.now() - startTime;

      if (multiTouch && !multiMoved && dt < 420) {
        game.tryFlip();
      } else if (heldByGesture) {
        // Long press already performed hold.
      } else if (!moved && Math.hypot(dx, dy) < 12 && dt < 280) {
        game.tryRotate();
      } else if (dy > 55 && Math.abs(dy) > Math.abs(dx) * 1.4 && dt < 260 && dy / Math.max(dt, 1) > 0.55) {
        game.hardDrop();
      }
      multiTouch = false;
    }, { passive: true });

    canvas.addEventListener('touchcancel', () => {
      if (holdTimer) clearTimeout(holdTimer);
      holdTimer = null;
      multiTouch = false;
    }, { passive: true });
  }

  static fitBoardToViewport() {
    const canvas = document.getElementById('game-canvas');
    if (!canvas) return;

    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const isMobile = vw <= 760;

    if (!isMobile) {
      const infoEl = document.querySelector('.info-strip');
      const infoVisible = infoEl && getComputedStyle(infoEl).display !== 'none';
      const infoH = infoVisible ? infoEl.getBoundingClientRect().height + 16 : 0;
      const touchEl = document.getElementById('touch-controls');
      const touchVisible = touchEl && getComputedStyle(touchEl).display !== 'none';
      const touchH = touchVisible ? touchEl.getBoundingClientRect().height + 12 : 0;

      const maxH = Math.max(320, Math.min(600, vh - infoH - touchH - 72));
      const maxW = Math.max(160, Math.min(300, vw - 400));
      const targetH = Math.floor(Math.min(maxH, maxW * 2));
      const targetW = Math.floor(targetH / 2);

      canvas.style.width = `${targetW}px`;
      canvas.style.height = `${targetH}px`;
    } else {
      const hudEl = document.querySelector('.mobile-game-hud');
      const touchEl = document.getElementById('touch-controls');

      const hudVisible = hudEl && getComputedStyle(hudEl).display !== 'none';
      const topPanelsH = hudVisible ? hudEl.getBoundingClientRect().height : 0;
      const touchVisible = touchEl && getComputedStyle(touchEl).display !== 'none';
      const touchH = touchVisible ? touchEl.getBoundingClientRect().height + 6 : 0;

      const availH = Math.max(180, vh - topPanelsH - touchH - 76);
      const availW = Math.min(300, vw - 28);
      const targetH = Math.floor(Math.min(600, availH, availW * 2));
      const targetW = Math.floor(targetH / 2);

      canvas.style.width = `${targetW}px`;
      canvas.style.height = `${targetH}px`;
    }
  }

  static syncNetworkMode() {
    const requestId = (this.networkProbeId || 0) + 1;
    this.networkProbeId = requestId;
    const badge = document.getElementById('net-badge');
    const badgeText = document.getElementById('net-badge-text');
    const commBtn = document.getElementById('btn-community');
    const setStatus = (online, checking = false) => {
      if (badge) badge.classList.toggle('offline', !online);
      const profileButton = document.getElementById('menu-online-dot')?.closest('.menu-profile-trigger');
      profileButton?.classList.toggle('online', online && !checking);
      profileButton?.setAttribute('aria-label', `Open player profile, ${checking ? 'checking connection' : online ? 'online' : 'offline'}`);
      if (badgeText) badgeText.textContent = checking ? 'Checking Connection' : online ? 'Online Mode' : 'Offline Mode';
      if (commBtn) {
        commBtn.disabled = checking || !online;
        commBtn.setAttribute('aria-label', online ? 'Community' : 'Community unavailable offline');
        commBtn.title = online ? 'Community' : 'Connect to use Community';
      }
    };

    if (navigator.onLine === false) {
      setStatus(false);
      return;
    }

    if (this.networkOnline === undefined) setStatus(false, true);
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 3000);
    fetch(`https://connectivitycheck.gstatic.com/generate_204?ts=${Date.now()}`, {
      method: 'GET',
      mode: 'no-cors',
      cache: 'no-store',
      signal: controller.signal,
    }).then(() => {
      if (requestId !== this.networkProbeId) return;
      this.networkOnline = true;
      setStatus(true);
      if (isFirebaseConfigured() && !community.initialized) community.init();
    }).catch(() => {
      if (requestId !== this.networkProbeId) return;
      this.networkOnline = false;
      setStatus(false);
    }).finally(() => clearTimeout(timeoutId));
  }

  static bindCommunityEvents() {
    let authMode = 'login';
    let lbCategory = 'best';
    let usernameCheckTimer = null;
    let usernameIsAvailable = false;
    let profileUsernameCheckTimer = null;
    let profileUsernameIsAvailable = false;
    let activeCommunityView = 'lb';
    const setActiveCommunityView = (view) => {
      activeCommunityView = view;
      this.communityView = view;
    };

    const modal = document.getElementById('community-modal');
    const closeBtn = document.getElementById('comm-close');
    const commBtn = document.getElementById('btn-community');

    community.onAuthUpdate = () => {
      if (modal?.classList.contains('open')) {
        this.refreshCommunityView(lbCategory, this.communityView || activeCommunityView);
      }
    };

    commBtn?.addEventListener('click', async (ev) => {
      ev.currentTarget.blur();
      if (!navigator.onLine) return;
      await this.openCommunityModal(lbCategory);
    });

    document.getElementById('comm-profile-open')?.addEventListener('click', () => {
      setActiveCommunityView('profile');
      this.selectCommunityTab('profile');
    });

    const profileInput = document.getElementById('profile-username-input');
    const profileStatus = document.getElementById('profile-username-status');
    const profileSubmit = document.getElementById('profile-username-submit');
    const usernameCanChangeAt = () => community.getUsernameChangeAvailableAt();
    const setProfileCooldownMessage = () => {
      const cooldown = document.getElementById('profile-username-cooldown');
      const availableAt = usernameCanChangeAt();
      if (!cooldown) return !availableAt || Date.now() >= availableAt.getTime();
      if (!availableAt || Date.now() >= availableAt.getTime()) {
        cooldown.textContent = 'You can change your username now. Changes are limited to once every 7 days.';
        return true;
      }
      cooldown.textContent = `You can change your username again on ${availableAt.toLocaleDateString()}.`;
      return false;
    };

    profileInput?.addEventListener('input', () => {
      profileUsernameIsAvailable = false;
      if (profileSubmit) profileSubmit.disabled = true;
      if (profileUsernameCheckTimer) clearTimeout(profileUsernameCheckTimer);
      const value = profileInput.value.trim();
      if (!value) {
        if (profileStatus) { profileStatus.textContent = ''; profileStatus.className = 'comm-status'; }
        return;
      }
      if (!setProfileCooldownMessage()) {
        const availableAt = usernameCanChangeAt();
        if (profileStatus) {
          profileStatus.textContent = `Username changes unlock on ${availableAt.toLocaleDateString()}.`;
          profileStatus.className = 'comm-status err';
        }
        return;
      }
      const { clean, lower, valid } = community.validateUsernameFormat(value);
      if (!valid) {
        if (profileStatus) { profileStatus.textContent = 'Use 3–20 letters, numbers, or underscores.'; profileStatus.className = 'comm-status err'; }
        return;
      }
      if (lower === String(community.profile?.username || '').toLowerCase()) {
        if (profileStatus) { profileStatus.textContent = 'That is already your username.'; profileStatus.className = 'comm-status err'; }
        return;
      }
      if (profileStatus) { profileStatus.textContent = 'Checking availability...'; profileStatus.className = 'comm-status'; }
      profileUsernameCheckTimer = setTimeout(async () => {
        try {
          const result = await community.checkUsernameAvailable(clean);
          profileUsernameIsAvailable = result.available;
          if (profileStatus) {
            profileStatus.textContent = result.reason;
            profileStatus.className = `comm-status ${result.available ? 'ok' : 'err'}`;
          }
          if (profileSubmit) profileSubmit.disabled = !result.available;
        } catch (err) {
          if (profileStatus) { profileStatus.textContent = 'Could not verify username.'; profileStatus.className = 'comm-status err'; }
        }
      }, 260);
    });

    document.getElementById('profile-username-form')?.addEventListener('submit', async (ev) => {
      ev.preventDefault();
      if (!profileInput || !profileUsernameIsAvailable || !setProfileCooldownMessage()) return;
      if (profileSubmit) profileSubmit.disabled = true;
      if (profileStatus) { profileStatus.textContent = 'Changing username...'; profileStatus.className = 'comm-status'; }
      try {
        await community.changeUsername(profileInput.value);
        profileInput.value = '';
        profileUsernameIsAvailable = false;
        if (profileStatus) { profileStatus.textContent = 'Username changed successfully.'; profileStatus.className = 'comm-status ok'; }
        this.refreshCommunityView(lbCategory, 'profile');
        if (profileStatus) { profileStatus.textContent = 'Username changed successfully.'; profileStatus.className = 'comm-status ok'; }
      } catch (err) {
        if (profileStatus) { profileStatus.textContent = err?.message || 'Could not change username.'; profileStatus.className = 'comm-status err'; }
        if (profileSubmit) profileSubmit.disabled = false;
      }
    });

    closeBtn?.addEventListener('click', () => this.closeCommunityModal());
    modal?.addEventListener('click', (ev) => {
      if (ev.target === modal) this.closeCommunityModal();
    });

    // Auth tabs (Login vs Create Account)
    const tabLogin = document.getElementById('auth-tab-login');
    const tabSignup = document.getElementById('auth-tab-signup');
    const authSubmit = document.getElementById('comm-auth-submit');
    const authStatus = document.getElementById('comm-auth-status');

    const setAuthMode = (mode) => {
      authMode = mode;
      tabLogin?.classList.toggle('active', mode === 'login');
      tabSignup?.classList.toggle('active', mode === 'signup');
      if (authSubmit) authSubmit.textContent = mode === 'login' ? 'Login' : 'Create Account';
      if (authStatus) { authStatus.textContent = ''; authStatus.className = 'comm-status'; }
    };

    tabLogin?.addEventListener('click', () => setAuthMode('login'));
    tabSignup?.addEventListener('click', () => setAuthMode('signup'));

    document.getElementById('comm-auth-form')?.addEventListener('submit', async (ev) => {
      ev.preventDefault();
      const email = document.getElementById('comm-email')?.value.trim();
      const password = document.getElementById('comm-password')?.value || '';
      if (!email || !password) return;

      if (authSubmit) authSubmit.disabled = true;
      if (authStatus) { authStatus.textContent = 'Connecting...'; authStatus.className = 'comm-status'; }

      try {
        if (authMode === 'login') {
          await community.signIn(email, password);
        } else {
          await community.signUp(email, password);
        }
        this.refreshCommunityView(lbCategory, activeCommunityView);
      } catch (err) {
        if (authStatus) {
          authStatus.textContent = err?.message?.replace('Firebase: ', '') || 'Authentication failed.';
          authStatus.className = 'comm-status err';
        }
      } finally {
        if (authSubmit) authSubmit.disabled = false;
      }
    });

    // Live Unique Username Availability Check
    const userInput = document.getElementById('comm-username-input');
    const userStatus = document.getElementById('comm-username-status');
    const userSubmit = document.getElementById('comm-username-submit');

    userInput?.addEventListener('input', () => {
      const val = userInput.value;
      usernameIsAvailable = false;
      if (userSubmit) userSubmit.disabled = true;
      if (usernameCheckTimer) clearTimeout(usernameCheckTimer);

      if (!val.trim()) {
        if (userStatus) { userStatus.textContent = ''; userStatus.className = 'comm-status'; }
        return;
      }

      if (userStatus) { userStatus.textContent = 'Checking availability...'; userStatus.className = 'comm-status'; }
      usernameCheckTimer = setTimeout(async () => {
        try {
          const res = await community.checkUsernameAvailable(val);
          usernameIsAvailable = res.available;
          if (userStatus) {
            userStatus.textContent = res.reason;
            userStatus.className = `comm-status ${res.available ? 'ok' : 'err'}`;
          }
          if (userSubmit) userSubmit.disabled = !res.available;
        } catch (err) {
          if (userStatus) {
            userStatus.textContent = 'Could not verify username.';
            userStatus.className = 'comm-status err';
          }
        }
      }, 260);
    });

    document.getElementById('comm-username-form')?.addEventListener('submit', async (ev) => {
      ev.preventDefault();
      if (!usernameIsAvailable || !userInput) return;
      if (userSubmit) userSubmit.disabled = true;
      try {
        await community.claimUsername(userInput.value);
        this.refreshCommunityView(lbCategory, activeCommunityView);
      } catch (err) {
        if (userStatus) {
          userStatus.textContent = err?.message || 'Could not claim username.';
          userStatus.className = 'comm-status err';
        }
        if (userSubmit) userSubmit.disabled = false;
      }
    });

    // Sign out
    document.getElementById('comm-signout')?.addEventListener('click', async () => {
      await community.signOut();
      this.refreshCommunityView(lbCategory, activeCommunityView);
    });

    // Hub tabs
    const hubLbBtn = document.getElementById('hub-tab-lb');
    const hubChatBtn = document.getElementById('hub-tab-chat');
    const hubProfileBtn = document.getElementById('hub-tab-profile');
    hubLbBtn?.addEventListener('click', () => {
      setActiveCommunityView('lb');
      this.selectCommunityTab('lb');
    });
    hubChatBtn?.addEventListener('click', () => {
      setActiveCommunityView('chat');
      this.selectCommunityTab('chat');
      const box = document.getElementById('chat-box');
      if (box) box.scrollTop = box.scrollHeight;
    });
    hubProfileBtn?.addEventListener('click', () => {
      setActiveCommunityView('profile');
      this.selectCommunityTab('profile');
    });

    // Leaderboard category filter
    document.querySelectorAll('.lb-filter-btn[data-lb]').forEach((btn) => {
      btn.addEventListener('click', () => {
        lbCategory = btn.getAttribute('data-lb');
        document.querySelectorAll('.lb-filter-btn').forEach((b) => b.classList.remove('active'));
        btn.classList.add('active');
        community.subscribeLeaderboard(lbCategory, (rows) => this.renderLeaderboard(rows, lbCategory));
      });
    });

    // Emoji picker and message composer
    const chatForm = document.getElementById('chat-form');
    const chatInput = document.getElementById('chat-input');
    const emojiButton = document.getElementById('chat-emoji-toggle');
    const emojiPicker = document.getElementById('chat-emoji-picker');
    const chatStatus = document.getElementById('chat-send-status');
    const chatEmojis = ['😀','😃','😄','😁','😆','🥹','😂','🤣','😊','😎','😍','🥰','😘','😉','🙌','👏','👍','👎','❤️','🧡','💛','💚','💙','💜','🔥','✨','🎉','💯','🤔','😅','😴','🙏','💪','😢','😮','✅','❌','☕','🌟','👋'];
    if (emojiPicker) {
      emojiPicker.innerHTML = chatEmojis.map((emoji) => `<button type="button" aria-label="Insert ${emoji}">${emoji}</button>`).join('');
    }
    const setEmojiPickerOpen = (open) => {
      emojiPicker?.classList.toggle('open', open);
      emojiPicker?.setAttribute('aria-hidden', String(!open));
      emojiButton?.setAttribute('aria-expanded', String(open));
    };
    emojiButton?.addEventListener('click', () => setEmojiPickerOpen(!emojiPicker?.classList.contains('open')));
    emojiPicker?.addEventListener('click', (ev) => {
      const button = ev.target.closest('button');
      if (!button || !chatInput) return;
      const emoji = button.textContent || '';
      const start = chatInput.selectionStart ?? chatInput.value.length;
      const end = chatInput.selectionEnd ?? start;
      if (chatInput.value.length + emoji.length - (end - start) <= 300) {
        chatInput.setRangeText(emoji, start, end, 'end');
      }
      chatInput.focus();
      setEmojiPickerOpen(false);
    });
    document.addEventListener('click', (ev) => {
      if (!ev.target.closest('.chat-composer-wrap')) setEmojiPickerOpen(false);
    });
    chatInput?.addEventListener('keydown', (ev) => {
      if (ev.key === 'Escape' && emojiPicker?.classList.contains('open')) {
        setEmojiPickerOpen(false);
        emojiButton?.focus();
      }
    });
    chatInput?.addEventListener('input', () => {
      if (chatStatus?.textContent === 'Sent') chatStatus.textContent = '';
    });

    chatForm?.addEventListener('submit', async (ev) => {
      ev.preventDefault();
      if (!chatInput || !chatInput.value.trim()) return;
      const text = chatInput.value.trim();
      const sendButton = chatForm.querySelector('.chat-send-btn');
      if (sendButton?.disabled) return;
      if (sendButton) sendButton.disabled = true;
      if (chatStatus) chatStatus.textContent = 'Sending…';
      try {
        await community.sendChatMessage(text);
        chatInput.value = '';
        if (chatStatus) chatStatus.textContent = 'Sent';
        setEmojiPickerOpen(false);
        chatInput.focus();
      } catch (err) {
        console.warn('Send chat failed:', err);
        if (chatStatus) chatStatus.textContent = err?.message || 'Message could not be sent. Try again.';
      } finally {
        if (sendButton) sendButton.disabled = false;
      }
    });
  }

  static async openCommunityModal(lbCategory = 'best', view = 'lb') {
    const modal = document.getElementById('community-modal');
    if (!modal) return;
    modal.classList.add('open');
    modal.setAttribute('aria-hidden', 'false');
    this.communityView = view;

    if (isFirebaseConfigured() && !community.initialized) {
      await community.init();
    }
    this.refreshCommunityView(lbCategory, view);
  }

  static closeCommunityModal() {
    const modal = document.getElementById('community-modal');
    if (!modal) return;
    modal.classList.remove('open');
    modal.setAttribute('aria-hidden', 'true');
    community.stopListeners();
  }

  static refreshCommunityView(lbCategory = 'best', view = 'lb') {
    const configNotice = document.getElementById('comm-config-notice');
    const authView = document.getElementById('comm-auth-view');
    const usernameView = document.getElementById('comm-username-view');
    const hubView = document.getElementById('comm-hub-view');
    const userPill = document.getElementById('comm-user-pill');
    const userLabel = document.getElementById('comm-username-label');

    [configNotice, authView, usernameView, hubView].forEach((el) => {
      if (el) el.style.display = 'none';
    });
    if (userPill) userPill.style.display = 'none';

    if (!isFirebaseConfigured()) {
      if (configNotice) configNotice.style.display = 'block';
      return;
    }

    if (!community.user) {
      if (authView) authView.style.display = 'block';
      return;
    }

    if (!community.profile || !community.profile.username) {
      if (usernameView) usernameView.style.display = 'block';
      return;
    }

    if (userPill) userPill.style.display = 'inline-flex';
    if (userLabel) userLabel.textContent = `@${community.profile.username}`;
    localStorage.setItem('brickblitz_player_name', community.profile.username);
    const profileName = document.getElementById('profile-current-username');
    if (profileName) profileName.textContent = `@${community.profile.username}`;
    const cooldown = document.getElementById('profile-username-cooldown');
    const changeAvailableAt = community.getUsernameChangeAvailableAt();
    if (cooldown) {
      cooldown.textContent = !changeAvailableAt || Date.now() >= changeAvailableAt.getTime()
        ? 'You can change your username now. Changes are limited to once every 7 days.'
        : `You can change your username again on ${changeAvailableAt.toLocaleDateString()}.`;
    }
    if (hubView) hubView.style.display = 'block';
    this.selectCommunityTab(view);

    community.subscribeLeaderboard(lbCategory, (rows) => this.renderLeaderboard(rows, lbCategory));
    community.subscribeChat((msgs) => this.renderChat(msgs));
  }

  static selectCommunityTab(view = 'lb') {
    const selected = ['lb', 'chat', 'profile'].includes(view) ? view : 'lb';
    const panels = {
      lb: document.getElementById('hub-lb-panel'),
      chat: document.getElementById('hub-chat-panel'),
      profile: document.getElementById('hub-profile-panel'),
    };
    const tabs = {
      lb: document.getElementById('hub-tab-lb'),
      chat: document.getElementById('hub-tab-chat'),
      profile: document.getElementById('hub-tab-profile'),
    };
    Object.entries(panels).forEach(([key, panel]) => { if (panel) panel.style.display = key === selected ? 'block' : 'none'; });
    Object.entries(tabs).forEach(([key, tab]) => tab?.classList.toggle('active', key === selected));
  }

  static escapeHtml(str) {
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  static renderLeaderboard(rows, category) {
    const list = document.getElementById('lb-list');
    if (!list) return;
    if (!rows.length) {
      list.innerHTML = '<div class="lb-row"><span class="lb-name" style="color:#64748b;">No scores yet—play a round!</span></div>';
      return;
    }
    const myUid = community.user?.uid;
    list.innerHTML = rows.map((r, i) => {
      const score = category === 'blitz'
        ? (r.blitzHighScore || 0)
        : category === 'marathon'
          ? (r.marathonHighScore || 0)
          : (r.bestScore || 0);
      const isMe = r.uid === myUid;
      return `
        <div class="lb-row ${isMe ? 'me' : ''}">
          <span class="lb-rank">#${i + 1}</span>
          <span class="lb-name">@${this.escapeHtml(r.username || 'player')}</span>
          <span class="lb-score">${Number(score).toLocaleString()}</span>
        </div>
      `;
    }).join('');
  }

  static renderChat(msgs) {
    const box = document.getElementById('chat-box');
    if (!box) return;
    if (!msgs.length) {
      box.innerHTML = '<div class="chat-empty">No messages yet. Start the conversation!</div>';
      return;
    }
    const myUid = community.user?.uid;
    const nearBottom = box.scrollHeight - box.scrollTop - box.clientHeight < 72;
    box.innerHTML = msgs.map((m) => {
      const isMe = Boolean(myUid && m.uid === myUid);
      let time = '';
      try {
        const createdAt = typeof m.createdAt?.toDate === 'function'
          ? m.createdAt.toDate()
          : m.createdAt instanceof Date ? m.createdAt : null;
        if (createdAt && !Number.isNaN(createdAt.getTime())) {
          time = createdAt.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
        }
      } catch { /* A pending server timestamp may not be available yet. */ }
      return `
        <div class="chat-msg-row ${isMe ? 'me' : ''}">
          <article class="chat-msg">
            <div class="chat-msg-head">${isMe ? 'You' : `@${this.escapeHtml(m.username || 'player')}`}</div>
            <div class="chat-msg-body">${this.escapeHtml(m.text || '')}</div>
            ${time ? `<time class="chat-msg-time">${this.escapeHtml(time)}</time>` : ''}
          </article>
        </div>
      `;
    }).join('');
    if (nearBottom) box.scrollTop = box.scrollHeight;
  }
}

// ============================================================================
//  8. Initialization
// ============================================================================

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', () => MenuManager.init());
} else {
  MenuManager.init();
}
