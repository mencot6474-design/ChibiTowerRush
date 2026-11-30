# Chibi Tower Rush — Modifier, Sector Rule & Signal Icon Prompt Catalog (29 Icons)

Dokumen ini berisi **Global Style Lock**, **3 Master Sprite Sheet Prompts** (untuk batch generate cepat), dan **29 Prompt Satuan** untuk seluruh sistem **Jobmania-Style Modifiers**:
- **8 Pre-Run Tower Pacts** (Lobby Challenge Modifiers)
- **12 Sector Rules / Anomalies** (`3 Green · 5 Gold · 4 Red` pada Mirror Glass Route Portals)
- **6 Escalating Tower Laws** (`B30F / B60F / B90F / B120F+`)
- **3 Unknown Event Signals** (`Green / Violet / Crimson` pada Floor Picker)

---

## Cara Pakai (Drop-In Auto-Load)

Simpan semua gambar sebagai **PNG transparan (RGBA, 256×256 px)** di folder:
- **`public/modifiers/<filename>.png`**

Semua nama file di bawah sudah disinkronkan persis dengan ID engine sehingga begitu sistem modifier diterapkan di kode, icon akan langsung termuat otomatis via `IconRegistry.ts` (dengan fallback aman jika ada file yang belum digenerate).

---

## Global Style Lock (Tempel di Awal / System Prompt Generator)

Selaras 100% dengan gaya `public/equipment/`, `public/skills/`, dan `public/relics/`:

```text
STYLE LOCK (CHIBI TOWER RUSH MODIFIER ICONS):
- Genre & Look: 2D mobile anime RPG tactical emblem/modifier icon (Soul Strike / Jobmania / Neo-Shibuya cel-shaded fantasy sci-fi chibi RPG)
- Outline & Shading: Clean bold dark-navy/black ink outline, crisp high-contrast cel-shading, glowing neon rim energy matching the rule tier color
- Composition: Single centered iconic emblem/object filling ~80% of canvas with 10% safe margin on all sides (NO outer card, NO circular badge frame unless part of the object)
- Legibility: Instant readable silhouette even when scaled down to 24x24–36x36 px inside HUD pills & Lobby Pact chips
- Color Coding by Tier:
  * GREEN (Boon / Safe): Neon emerald (#34d399), bright mint & cyan energy
  * GOLD (Wild / Risk-Reward): Electric cyber-yellow (#f3e600), radiant amber-gold & white sparks
  * VIOLET (Mystery / Trade-Off): Arcane violet (#c084fc), deep indigo & neon magenta wisps
  * RED (Hard Law / Anti-Cheese): Blazing neon crimson (#ff1e6e), obsidian metal & molten scarlet core
- Technical Output: 256x256 px (or 512x512 downscaled), isolated on PURE TRANSPARENT background (real alpha channel, NO checkerboard, NO backdrop box, NO UI border)
- Exclude: text, letters, numbers, watermarks, square frames, card borders, hands/faces, cluttered backgrounds
```

---

## BAGIAN 1: 3 Master Sprite Sheet Prompts (Batch Generate Cepat)

Gunakan 3 sheet berukuran ringkas ini agar detail tiap ikon tetap tajam (lalu potong / slice tiap sel menjadi `256×256` px).

### Sheet 1 — 8 Pre-Run Tower Pacts (Grid 4×2 · Rasio 2:1, mis. `1024×512` px)

```text
ROLE/PURPOSE: Master 2D game UI modifier icon sprite sheet for a stylized anime fantasy-sci-fi chibi RPG.
LAYOUT: Strict uniform 4 columns by 2 rows invisible grid (8 equal square cells, 2:1 aspect ratio), each icon centered inside its cell with generous padding and zero overlap.
ART DIRECTION: 2D cel-shaded anime RPG emblem icons, bold dark-navy/black ink outlines, vivid glowing neon accents, high-contrast silhouette readable at 28x28 px.
BACKGROUND: Solid flat pure magenta (#FF00FF) or pure transparent background, NO grid lines, NO borders, NO frames, NO text, NO numbers.

CELL CONTENTS (Left-to-Right, Top-to-Bottom):
Row 1 (Red Hard Pacts — crimson & obsidian palette):
(1,1) Costly Tempo: cracked obsidian hourglass chained with glowing neon-crimson lightning shackles and burning red sand.
(1,2) Iron Bastion: heavy spiked blackened-steel fortress tower shield locked with blazing crimson steel bolts.
(1,3) Blood Tax: inverted gothic silver-and-crimson heart vial sealed with a glowing scarlet X-chain lock.
(1,4) Relay Desync: two jagged broken silver-and-crimson swap arrows jammed by a glowing red glitch bolt.

Row 2 (Red & Gold Wild Pacts):
(2,1) Apex Vendetta: fierce obsidian horned demonic skull crown glowing with blazing neon-crimson eyes and scarlet flame crest.
(2,2) Glass Protocol: razor-sharp translucent crystalline twin-edged dagger cracking with bright cyber-gold and white plasma fractures.
(2,3) Blackout Fog: mysterious cyber-gold radar eye half-shrouded in dark smoky glitch static and glowing amber scan rings.
(2,4) Famine Market: ornate tarnished golden coin scale tipped sharply downward by a glowing amber padlock weight.
```

---

### Sheet 2 — 12 Sector Rules / Portal Anomalies (Grid 4×3 · Rasio 4:3, mis. `1024×768` px)

```text
ROLE/PURPOSE: Master 2D game UI sector rule icon sprite sheet for a stylized anime fantasy-sci-fi chibi RPG.
LAYOUT: Strict uniform 4 columns by 3 rows invisible grid (12 equal square cells, 4:3 aspect ratio), each icon centered inside its cell with generous padding and zero overlap.
ART DIRECTION: 2D cel-shaded anime RPG emblem icons, bold dark-navy/black ink outlines, crisp neon specular highlights, sharp silhouette readable at 28x28 px.
BACKGROUND: Solid flat pure magenta (#FF00FF) or pure transparent background, NO grid lines, NO borders, NO frames, NO text, NO numbers.

CELL CONTENTS (Left-to-Right, Top-to-Bottom):
Row 1 (Green Rules — neon emerald & cyan palette):
(1,1) Resonance Surge: vibrant glowing neon-emerald triple-ring lightning tuning fork pulsing with bright mint combo sparks.
(1,2) Chrono Flow: sleek emerald-and-cyan futuristic pocket stopwatch trailing bright glowing mint speed wings.
(1,3) Bounty Horizon: overflowing neon-emerald crystal treasure pouch radiating bright gold-green starlight coins.
(1,4) Crimson Overdrive (Gold Wild): blazing cyber-gold and fiery orange crossed twin energy blades crackling with overcharge arcs.

Row 2 (Gold Wild Rules — cyber-yellow, amber & cyan palette):
(2,1) Mimic Protocol: mischievous metallic gold-and-obsidian treasure chest slightly open revealing glowing amber crystal fangs.
(2,2) Shield Fracture: glowing sky-cyan hexagonal energy shield split diagonally in half by a bright cyber-gold piercing lance bolt.
(2,3) Black Market Flux: sleek neon-amber cyber-merchant lantern mask with glowing golden holographic circuit trim.
(2,4) Signal Scramble: swirling cyber-gold and violet holographic question-prism orb fractured by glitch scanlines.

Row 3 (Red Rules — blazing neon-crimson & obsidian palette):
(3,1) Ambush Alert: glowing neon-crimson campfire emblem pierced diagonally by two sharp shadowy red assassin daggers.
(3,2) Costly Law: heavy obsidian-and-crimson spiked metronome lock wrapped in glowing red energy chains.
(3,3) Turn Pressure: roaring obsidian volcanic war horn erupting with neon-crimson shockwaves and rising scarlet fury embers.
(3,4) Blood Seal Law: dark gothic crimson wax seal emblem stamped with a broken medical cross and thorny scarlet briars.
```

---

### Sheet 3 — 6 Escalating Tower Laws & 3 Event Signals (Grid 3×3 · Rasio 1:1, mis. `1024×1024` px)

```text
ROLE/PURPOSE: Master 2D game UI endgame law & signal icon sprite sheet for a stylized anime fantasy-sci-fi chibi RPG.
LAYOUT: Strict uniform 3 columns by 3 rows invisible grid (9 equal square cells, 1:1 square aspect ratio), each icon centered inside its cell with generous padding and zero overlap.
ART DIRECTION: 2D cel-shaded anime RPG emblem icons, bold dark-navy/black ink outlines, dramatic celestial & neon rim lighting, unmistakable silhouette at 28x28 px.
BACKGROUND: Solid flat pure magenta (#FF00FF) or pure transparent background, NO grid lines, NO borders, NO frames, NO text, NO numbers.

CELL CONTENTS (Left-to-Right, Top-to-Bottom):
Row 1 (Escalating Laws 1–3):
(1,1) Titan Vitality Protocol: colossal armored crimson-and-gold mechanical heart core radiating blazing ruby vitality rings.
(1,2) Overclock Frenzy: hyper-charged twin crimson-and-yellow cyber lightning fangs surging around a glowing red reactor core.
(1,3) Bramble Matrix: coiled obsidian-iron spiked thorny ring wreath bristling with glowing neon-crimson metallic barbs.

Row 2 (Escalating Laws 4–6):
(2,1) Aegis Citadel: grand angular obsidian-and-cyan hexagonal fortress monolith shield crowned with blazing steel ramparts.
(2,2) Chrono Overdrive: luminous golden-cyan cosmic clockwork gear spinning inside a fractured crimson time-warp ring.
(2,3) Void Singularity: swirling abyssal black-hole eye orb ringed by fractured neon-magenta, violet, and gold accretion shards.

Row 3 (3 Color-Coded Unknown Event Signals):
(3,1) Green Signal: clean floating neon-emerald glowing crystal radio beacon radiating soft mint radar pulses.
(3,2) Violet Signal: enigmatic arcane purple floating crystal eye prism leaking swirling violet-magenta mist rings.
(3,3) Crimson Signal: menacing jagged neon-crimson hazard flare diamond pulsing with fierce red warning lightning arcs.
```

---

## BAGIAN 2: 29 Prompt Satuan (Untuk Generate Satu Per Satu)

Simpan semua hasil ke **`public/modifiers/<Filename>`** (256×256 px, transparent PNG).

### 2.1 Pre-Run Tower Pacts — 8 Icons (Lobby)

| # | Filename (`public/modifiers/...`) | Nama Pact | Tier | Prompt Siap Pakai |
|---|---|---|---|---|
| 1 | `pact-costly-tempo.png` | Costly Tempo | 🔴 Red | 2D anime RPG modifier emblem icon of a cracked obsidian hourglass bound in glowing neon-crimson energy chains with burning scarlet sand, centered silhouette, bold dark-navy ink outline, crisp cel-shading, isolated on pure transparent background, no text, no frame |
| 2 | `pact-iron-bastion.png` | Iron Bastion | 🔴 Red | 2D anime RPG modifier emblem icon of a heavy spiked blackened-steel fortress tower shield bolted with blazing neon-crimson rivets, centered 3/4 view, bold dark-navy ink outline, crisp cel-shading, isolated on pure transparent background, no text, no frame |
| 3 | `pact-blood-tax.png` | Blood Tax | 🔴 Red | 2D anime RPG modifier emblem icon of a gothic silver-and-ruby heart potion vial sealed tightly by a glowing scarlet X-shaped iron lock chain, centered, bold dark-navy ink outline, vibrant cel-shading, isolated on pure transparent background, no text, no frame |
| 4 | `pact-relay-desync.png` | Relay Desync | 🔴 Red | 2D anime RPG modifier emblem icon of two jagged broken metallic silver-and-crimson circular swap arrows jammed by a glowing red glitch lightning bolt, centered, bold dark-navy ink outline, crisp cel-shading, isolated on pure transparent background, no text, no frame |
| 5 | `pact-early-elites.png` | Apex Vendetta | 🔴 Red | 2D anime RPG modifier emblem icon of a fierce obsidian horned cyber-demon crown crest with blazing neon-crimson eye slits and scarlet flame aura, centered, bold dark-navy ink outline, high-contrast cel-shading, isolated on pure transparent background, no text, no frame |
| 6 | `pact-glass-protocol.png` | Glass Protocol | 🟡 Gold | 2D anime RPG modifier emblem icon of a razor-sharp translucent crystal twin-edged dagger fracturing with bright cyber-yellow and white plasma sparks, dynamic diagonal angle, bold dark-navy ink outline, crisp cel-shading, isolated on pure transparent background, no text, no frame |
| 7 | `pact-signal-fog.png` | Blackout Fog | 🟡 Gold | 2D anime RPG modifier emblem icon of a glowing cyber-gold futuristic scanner eye half-covered by dark smoky glitch static bands and amber radar rings, centered, bold dark-navy ink outline, crisp cel-shading, isolated on pure transparent background, no text, no frame |
| 8 | `pact-black-market.png` | Famine Market | 🟡 Gold | 2D anime RPG modifier emblem icon of an ornate tarnished golden merchant balance scale tipped sharply down by a heavy glowing amber padlock weight, centered, bold dark-navy ink outline, crisp cel-shading, isolated on pure transparent background, no text, no frame |

---

### 2.2 Sector Rules / Portal Anomalies — 12 Icons (`3 Green · 5 Gold · 4 Red`)

| # | Filename (`public/modifiers/...`) | Nama Rule | Tier | Prompt Siap Pakai |
|---|---|---|---|---|
| 9 | `rule-resonance-surge.png` | Resonance Surge | 🟢 Green | 2D anime RPG modifier emblem icon of a vibrant glowing neon-emerald energy tuning fork surrounded by triple pulsing mint-green combo shockwave rings, centered, bold dark-navy ink outline, crisp cel-shading, isolated on pure transparent background, no text, no frame |
| 10 | `rule-chrono-flow.png` | Chrono Flow | 🟢 Green | 2D anime RPG modifier emblem icon of a sleek emerald-and-cyan futuristic stopwatch with glowing mint holographic speed wings, centered, bold dark-navy ink outline, vibrant cel-shading, isolated on pure transparent background, no text, no frame |
| 11 | `rule-bounty-horizon.png` | Bounty Horizon | 🟢 Green | 2D anime RPG modifier emblem icon of an overflowing neon-emerald crystal loot pouch radiating sparkling golden-green coins and starlight shards, centered, bold dark-navy ink outline, crisp cel-shading, isolated on pure transparent background, no text, no frame |
| 12 | `rule-crimson-overdrive.png` | Crimson Overdrive | 🟡 Gold | 2D anime RPG modifier emblem icon of crossed twin blazing cyber-gold and fiery orange plasma blades crackling with intense overcharge lightning arcs, centered, bold dark-navy ink outline, high-contrast cel-shading, isolated on pure transparent background, no text, no frame |
| 13 | `rule-mimic-protocol.png` | Mimic Protocol | 🟡 Gold | 2D anime RPG modifier emblem icon of a sleek metallic gold-and-obsidian treasure chest cracked open showing gleaming glowing amber crystal mimic fangs inside, 3/4 view, bold dark-navy ink outline, crisp cel-shading, isolated on pure transparent background, no text, no frame |
| 14 | `rule-shield-fracture.png` | Shield Fracture | 🟡 Gold | 2D anime RPG modifier emblem icon of a glowing sky-cyan hexagonal energy barrier shield shattered cleanly in two by a piercing cyber-yellow lightning lance, centered, bold dark-navy ink outline, crisp cel-shading, isolated on pure transparent background, no text, no frame |
| 15 | `rule-black-market-flux.png` | Black Market Flux | 🟡 Gold | 2D anime RPG modifier emblem icon of a stylish cyber-gold hooded smuggler lantern mask glowing with neon amber circuit trim and floating coin sparks, centered, bold dark-navy ink outline, crisp cel-shading, isolated on pure transparent background, no text, no frame |
| 16 | `rule-signal-scramble.png` | Signal Scramble | 🟡 Gold | 2D anime RPG modifier emblem icon of a floating fractured cyber-gold and violet holographic question-prism orb distorting with neon glitch scanlines, centered, bold dark-navy ink outline, crisp cel-shading, isolated on pure transparent background, no text, no frame |
| 17 | `rule-ambush-alert.png` | Ambush Alert | 🔴 Red | 2D anime RPG modifier emblem icon of a glowing neon-crimson safehouse campfire flame pierced diagonally by two sleek dark-steel red-edged assassin daggers, centered, bold dark-navy ink outline, crisp cel-shading, isolated on pure transparent background, no text, no frame |
| 18 | `rule-costly-law.png` | Costly Law | 🔴 Red | 2D anime RPG modifier emblem icon of a heavy obsidian-and-crimson spiked arcane metronome wrapped in glowing scarlet energy shackles, centered, bold dark-navy ink outline, high-contrast cel-shading, isolated on pure transparent background, no text, no frame |
| 19 | `rule-turn-pressure.png` | Turn Pressure | 🔴 Red | 2D anime RPG modifier emblem icon of an obsidian volcanic war horn blasting glowing neon-crimson fury shockwaves and rising burning red embers, diagonal 3/4 view, bold dark-navy ink outline, crisp cel-shading, isolated on pure transparent background, no text, no frame |
| 20 | `rule-blood-seal-law.png` | Blood Seal Law | 🔴 Red | 2D anime RPG modifier emblem icon of a dark gothic crimson wax-and-iron seal stamped with a cracked healing emblem wrapped in glowing scarlet briar thorns, centered, bold dark-navy ink outline, crisp cel-shading, isolated on pure transparent background, no text, no frame |

---

### 2.3 Escalating Tower Laws (`B30F / B60F / B90F / B120F+`) — 6 Icons

| # | Filename (`public/modifiers/...`) | Nama Law | Prompt Siap Pakai |
|---|---|---|---|
| 21 | `law-enemy-hp-surge.png` | Titan Vitality Protocol | 2D anime RPG endgame law emblem icon of a colossal armored obsidian-and-gold mechanical heart core pulsing with blazing ruby-crimson vitality shockwave rings, centered, bold dark-navy ink outline, rich cel-shading, isolated on pure transparent background, no text, no frame |
| 22 | `law-enemy-atk-frenzy.png` | Overclock Frenzy | 2D anime RPG endgame law emblem icon of hyper-charged twin crimson-and-cyber-yellow plasma fangs arcing around a volatile red overclock reactor core, centered, bold dark-navy ink outline, high-contrast cel-shading, isolated on pure transparent background, no text, no frame |
| 23 | `law-thorns-protocol.png` | Bramble Matrix | 2D anime RPG endgame law emblem icon of a coiled dark-steel spiked thorn wreath bristling with sharp glowing neon-crimson metallic barbs, centered, bold dark-navy ink outline, crisp cel-shading, isolated on pure transparent background, no text, no frame |
| 24 | `law-iron-citadel.png` | Aegis Citadel | 2D anime RPG endgame law emblem icon of a grand angular obsidian-and-cyan hexagonal fortress monolith shield topped with glowing steel bastion towers, centered, bold dark-navy ink outline, crisp cel-shading, isolated on pure transparent background, no text, no frame |
| 25 | `law-chrono-overdrive.png` | Chrono Overdrive | 2D anime RPG endgame law emblem icon of a luminous golden-cyan celestial clockwork gear spinning inside a fractured neon-crimson time-warp halo ring, centered, bold dark-navy ink outline, vibrant cel-shading, isolated on pure transparent background, no text, no frame |
| 26 | `law-void-singularity.png` | Void Singularity | 2D anime RPG endgame law emblem icon of a swirling cosmic black-hole eye orb ringed by fractured neon-magenta, violet, and gold accretion crystal shards, centered, bold dark-navy ink outline, dramatic cel-shading, isolated on pure transparent background, no text, no frame |

---

### 2.4 Unknown Event Signals (Floor Picker `?` Tiers) — 3 Icons

| # | Filename (`public/modifiers/...`) | Signal Tier | Prompt Siap Pakai |
|---|---|---|---|
| 27 | `signal-green.png` | 🟢 Green Signal (Safe / Boon) | 2D anime RPG game icon of a sleek floating neon-emerald crystal radio beacon diamond emitting gentle glowing mint radar waves, centered, bold dark-navy ink outline, crisp cel-shading, isolated on pure transparent background, no text, no frame |
| 28 | `signal-violet.png` | 🟣 Violet Signal (Mystery / Pact) | 2D anime RPG game icon of an enigmatic floating arcane-purple crystal eye prism leaking swirling violet-and-magenta ethereal mist rings, centered, bold dark-navy ink outline, crisp cel-shading, isolated on pure transparent background, no text, no frame |
| 29 | `signal-crimson.png` | 🔴 Crimson Signal (Danger / Gamble) | 2D anime RPG game icon of a jagged blazing neon-crimson warning hazard diamond core crackling with sharp scarlet danger lightning arcs, centered, bold dark-navy ink outline, high-contrast cel-shading, isolated on pure transparent background, no text, no frame |
