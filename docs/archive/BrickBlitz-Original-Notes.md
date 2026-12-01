# ⚡ BrickBlitz — High-Octane Arcade Block Game

A **Tetris-style block puzzle game** built as a native macOS desktop app using **Tauri v2** (Rust backend) with a **vanilla HTML/CSS/JavaScript** frontend. Features a cyberpunk/neon aesthetic and several unique twists beyond classic Tetris.

---

## 1. Architecture

| Layer | Tech | Role |
|-------|------|------|
| **Frontend** | Vanilla HTML + CSS + JS (`index.html`, `src/main.js`) | All game logic, rendering, UI |
| **Backend** | Tauri v2 + Rust (`src-tauri/`) | Desktop app wrapper, native window |
| **Rendering** | HTML5 Canvas (2D) | Game board, pieces, particles, dragons |
| **Audio** | Web Audio API synthesizer | All sounds are generated procedurally — no audio files |
| **Math Engine** | Custom `Mat3` class (3×3 homogeneous matrices) | Piece translation, rotation, reflection, scaling |

The Rust backend is minimal — basically just the Tauri shell. All game logic lives in `src/main.js` (~1,800 lines).

---

## 2. Game Modes

### ⚡ Blitz Mode (2 minutes)

- **Timed score rush** — you have exactly 2 minutes
- Race to get the highest score before time runs out
- Features the **Frenzy Meter** system (see Section 7)
- When time hits 0 → "TIME'S UP!" screen

### ♾️ Marathon Mode (Endless)

- Classic endless Tetris with **progressive difficulty**
- Level increases every 10 lines cleared
- Gravity speed increases each level (750ms → 90ms floor)
- Game ends when the board fills up

---

## 3. Pieces & Colors

**7 standard tetrominoes** (I, O, T, S, Z, J, L) with a neon color palette:

| Piece | Color |
|-------|-------|
| I | Neon Cyan |
| O | Blitz Gold |
| T | Magenta |
| S | Electric Lime |
| Z | Hot Crimson |
| J | Cobalt Blue |
| L | Tangerine Orange |

Uses a **7-bag randomizer**: all 7 pieces appear once before any repeats.

---

## 4. Controls

| Key | Action |
|-----|--------|
| `←` `→` / `A` `D` | Move left/right |
| `↑` / `W` | Rotate 90° |
| `Space` | Hard drop |
| `↓` / `S` | Soft drop |
| `C` / `Shift` | Hold piece |
| `F` | Mirror flip (unique!) |
| `P` | Pause |
| `N` | New game |
| `M` | Toggle sound |
| `ESC` | Return to menu |
| 🖱️ Click board | Rotate piece |

---

## 5. Unique Mechanics

### Mirror Flip (`F` key)

- Reflects the current piece horizontally around its pivot
- Uses the `Mat3.reflectionAboutX()` matrix transformation
- A mechanic not found in standard Tetris

### Combo System

- Consecutive line clears build a **combo multiplier**
- Score formula: `SCORE_BASE[lines] × level × max(1, combo) × (frenzy ? 2 : 1)`
- Base points: 1 line = 100, 2 = 300, 3 = 500, 4 = 1000

### 🐉 Dragon Animations

- **Every line clear spawns a dragon** that flies across the board
- Direction varies by lines cleared:
  - 1 line → dragon flies left → right
  - 2 lines → right → left
  - 3 lines → dives top → bottom
  - 4 lines → **epic rise** bottom → top (biggest dragon)
- Dragons have animated wings, fire breath, spikes, teeth, tail, and fire particle trails
- Accompanied by a "dragon roar" sound

---

## 6. Visual & Audio Effects

### Visual Effects

- **Particle system** — explosions of colored particles on line clears and hard drops
- **Floating score text** — "+500", "3x COMBO!", "⚡ BLITZ QUAD!" rise up from the action
- **Screen shake** — intensity scales with lines cleared / drop distance
- **Screen flash** — golden flash on 4-line (quad) clears
- **Ghost piece** — translucent preview showing where the piece will land
- **Bevel-style blocks** — highlights and shadows on each cell for a 3D look
- **Neon/cyberpunk UI** — dark backgrounds, glowing borders, gradient text

### Audio (All Procedurally Generated)

No audio files — everything is synthesized with Web Audio API oscillators:

| Event | Sound |
|-------|-------|
| Move | Quick sine tone (220Hz) |
| Rotate | Rising triangle sweep (320→540Hz) |
| Hard drop | Descending thud (140→45Hz) |
| Hold | Two-note chime (440→660Hz) |
| Line clear | Ascending arpeggio (more notes for more lines) |
| Frenzy activate | Sawtooth fanfare |
| Dragon roar | Deep descending sawtooth growl |
| Game over | Sad descending melody |

---

## 7. Blitz Meter — How It Works

The Blitz Meter is an **energy gauge** (0–100%) that charges up during gameplay and triggers a powerful **Frenzy Mode** when full.

### 📊 Charging the Meter

The meter charges from two sources:

| Action | Meter Boost |
|--------|-------------|
| **Hard drop** (Space) | +1% |
| **1 line clear** | +15% |
| **2 line clear** | +30% |
| **3 line clear** | +45% |
| **4 line clear (Quad!)** | +50% |

The relevant code at `src/main.js:958-960`:

```js
// Blitz meter boost: 1 line = 15%, 4 lines = 50%
const meterBoost = count === 4 ? 50 : count * 15;
this.chargeBlitzMeter(meterBoost);
```

And hard drops add +1 at `src/main.js:929`:

```js
this.chargeBlitzMeter(1);
```

**Important:** The meter does **not** charge while Frenzy is already active (`src/main.js:1020`):

```js
chargeBlitzMeter(amount) {
    if (this.isFrenzy) return;  // ← blocked during frenzy
    this.blitzMeter = Math.min(100, this.blitzMeter + amount);
    ...
}
```

### 🔥 Frenzy Mode (at 100%)

When the meter hits 100%, `activateFrenzy()` fires (`src/main.js:1029-1039`):

```js
activateFrenzy() {
    this.isFrenzy = true;
    this.frenzyTimer = 10; // 10 seconds of frenzy
    this.sound.playFrenzy();
    this.floats.add('⚡ FRENZY MODE! 2X ⚡', ...);
    // gold glowing border + badge
}
```

**During Frenzy (10 seconds):**

1. **2× score multiplier** on everything — line clears, soft drops, hard drops
2. **Faster gravity** — drops to 180ms (normally 750ms at level 1) — see `src/main.js:1095-1096`:

   ```js
   const speed = this.isFrenzy
       ? 180
       : Math.max(90, 750 - (this.level - 1) * 60);
   ```

3. **Visual effects** — gold glowing border pulses around the board, "⚡ FRENZY ACTIVE · 2X ⚡" badge appears
4. **Meter drains** — the bar counts down from 100% → 0% over 10 seconds as a visual timer (`src/main.js:1082-1084`):

   ```js
   this.blitzMeter = (this.frenzyTimer / 10) * 100;
   ```

### ⏱️ Frenzy Countdown & End

The frenzy timer ticks down once per second inside the clock interval (`src/main.js:1082-1089`):

```js
if (this.isFrenzy) {
    this.frenzyTimer--;                              // 10 → 9 → 8 → ... → 0
    this.blitzMeter = (this.frenzyTimer / 10) * 100; // bar drains visually
    if (this.frenzyTimer <= 0) {
        this.endFrenzy();                            // back to normal
    }
}
```

When it ends (`src/main.js:1041-1050`):

- Meter resets to **0%**
- Gold border removed
- Frenzy badge hidden
- You start charging all over again

### 🔄 The Full Cycle

```
  Hard drops & line clears
         │
         ▼
  ┌──────────────┐
  │ Meter: 0–99% │ ◄──── charges up
  └──────┬───────┘
         │ hits 100%
         ▼
  ┌──────────────────┐
  │ FRENZY MODE (10s)│ ──── 2× score, fast gravity
  │ Meter: 100% → 0% │     meter can't charge
  └──────┬───────────┘
         │ timer expires
         ▼
  ┌──────────────┐
  │ Meter: 0%    │ ──── start over
  └──────────────┘
```

### 🎯 Optimal Strategy

Chain **line clears quickly** (especially quads at +50%) to trigger Frenzy as often as possible, then capitalize on the **2× multiplier** during those 10-second windows.

---

## 8. UI Layout

A three-column layout inside a glass-morphism card:

- **Left column**: Hold piece preview, Blitz Meter gauge, audio toggle, controls reference
- **Center**: 300×600px game canvas (10×20 grid, 30px cells)
- **Right column**: Scoreboard (score, high score, timer/level, combo, lines), next piece preview, action buttons

There's also a **start menu** with mode selection and a **settings screen** for audio/high score management.

---

## 9. Build & Distribution

- **macOS DMG**: `npm run build:dmg` → Tauri builds a `.dmg` installer
- **Dev build**: `npm run build` → copies files to `dist/`
- Window: 920×720px, resizable
- High scores persist via `localStorage`
- A compiled release binary exists at `src-tauri/target/release/brickblitz`
