# Chibi Tower Rush — Equipment & Skill Icon Generation Prompt Catalog

Dokumen ini berisi **daftar lengkap seluruh 36 Equipment dan 54 Skill** beserta **nama file target** dan **prompt siap pakai** (mengikuti standar `create-game-assets` skill agar semua icon konsisten, tajam di ukuran kecil, dan serasi dengan gaya UI Soul Strike / Chibi Anime RPG).

---

## Cara Pakai (Drop-In Auto-Load)

Game sudah dikonfigurasi dengan **Custom Icon Drop-In System** ([IconRegistry.ts](../src/game/IconRegistry.ts)):
1. Generate gambar menggunakan prompt di bawah ini.
2. Simpan sebagai **PNG transparan (RGBA, 256×256 px)** dengan **nama file persis** sesuai kolom `Filename`:
   - **Equipment**: simpan di `public/equipment/<id>.png`
   - **Skill**: simpan di `public/skills/<id>.png`
3. **Refresh browser** — game otomatis langsung menampilkan icon baru kamu tanpa perlu edit kode apa pun! (File yang belum digenerate akan tetap memakai fallback sementara agar tidak pernah broken image).

---

## Global Style Lock (Tempel di Awal / System Prompt Generator)

Gunakan blok style ini sebagai acuan konsistensi semua batch agar outline, pencahayaan, dan gaya anime-chibi 2D tetap seragam:

```text
STYLE LOCK (CHIBI TOWER RUSH ICONS):
- Genre & Look: 2D mobile anime RPG game icon (Soul Strike / cel-shaded stylized fantasy sci-fi chibi RPG)
- Outline & Shading: Clean bold dark-navy/black ink outline, crisp cel-shading with vibrant rim highlights and glowing energy accents
- Composition: Single centered object/emblem filling ~80% of canvas with 10% safe margin on all sides, angled 3/4 or dynamic diagonal for weapons/skills
- Legibility: Strong readable silhouette even when scaled down to 32x32–48x48 px
- Output: 256x256 px (or 512x512 downscaled), isolated on PURE TRANSPARENT background (real alpha channel, NO checkerboard, NO backdrop box, NO UI border/frame)
- Exclude: text, letters, numbers, watermarks, UI borders, square cards, character faces/hands holding the item, cluttered backgrounds
```

### Panduan Warna Rarity & Set Trait
- **1★ Common**: Steel grey, muted bronze, clean simple silhouette.
- **2★ Uncommon**: Emerald / frost steel accents, subtle glow.
- **3★ Rare**: Electric cyan / sapphire energy trim, ornate silhouette.
- **4★ Epic**: Royal violet / arcane magenta energy, intricate filigree & aura.
- **5★ Mythic**: Radiant gold + blazing crimson/cyan/eclipse celestial aura, grand iconic silhouette.

---

## BAGIAN 1: DAFTAR EQUIPMENT (36 Item — 6 Slot)

Simpan semua file di folder: **`public/equipment/`**

### 1.1 WEAPON (`weapon`) — 6 Items

| # | Filename (`public/equipment/...`) | Name | Rarity | Set | Prompt Siap Pakai |
|---|---|---|---|---|---|
| 1 | `eq-wpn-iron-blade.png` | Iron Edge | 1★ | Crimson | 2D anime RPG game icon of a sturdy forged iron shortsword with subtle crimson leather grip wrap, diagonal 45-degree angle, crisp dark ink outline, cel-shaded metallic sheen, simple readable silhouette, isolated on pure transparent background, no text, no frame |
| 2 | `eq-wpn-frost-fang.png` | Rime Cleaver | 2★ | Frost | 2D anime RPG game icon of a jagged glacial ice-steel battle cleaver axe with translucent frost crystal edge and light icy mist, diagonal angle, bold dark outline, cel-shaded anime style, isolated on pure transparent background, no text, no frame |
| 3 | `eq-wpn-chrono-dagger.png` | Chrono Needle | 3★ | Chrono | 2D anime RPG game icon of a sleek futuristic rapier dagger with glowing lime-cyan clockwork gear hilt and phase-shifted energy blade, diagonal angle, bold dark outline, vibrant cel-shading, isolated on pure transparent background, no text, no frame |
| 4 | `eq-wpn-abyss-scepter.png` | Abyssal Conduit | 4★ | Abyss | 2D anime RPG game icon of an ornate dark-obsidian void scepter topped with a floating glowing purple abyssal eye orb and swirling violet rift rings, diagonal angle, bold dark outline, cel-shaded anime RPG style, isolated on pure transparent background, no text, no frame |
| 5 | `eq-wpn-ember-gauntlet.png` | Crimson Cataclysm | 5★ | Crimson | 2D anime RPG game icon of a mythic volcanic war gauntlet forged from black dragonsteel and gold trim, erupting with blazing crimson-orange sovereign flames, dynamic angle, bold dark outline, rich cel-shaded glow, isolated on pure transparent background, no text, no frame |
| 6 | `eq-wpn-eclipse-reaver.png` | Eclipse Severer | 5★ | Eclipse | 2D anime RPG game icon of a mythic twin-edge obsidian-and-gold greatsabre with glowing amber eclipse crescent guard and dark solar plasma edge, diagonal angle, bold dark outline, high-contrast cel-shading, isolated on pure transparent background, no text, no frame |

### 1.2 HELM (`helm`) — 6 Items

| # | Filename (`public/equipment/...`) | Name | Rarity | Set | Prompt Siap Pakai |
|---|---|---|---|---|---|
| 7 | `eq-hlm-scout-cap.png` | Recruit Visor | 1★ | Chrono | 2D anime RPG game icon of a compact tactical steel scout helmet with sleek lime-tinted visor strip, 3/4 front view, bold dark ink outline, clean cel-shading, isolated on pure transparent background, no face inside, no text, no frame |
| 8 | `eq-hlm-glacier-crest.png` | Frostguard Helm | 2★ | Frost | 2D anime RPG game icon of a reinforced ice-blue knight helmet with crystalline frost wing crests on the sides, 3/4 front view, bold dark outline, cel-shaded anime style, isolated on pure transparent background, no face, no text, no frame |
| 9 | `eq-hlm-crimson-horns.png` | Warlord Horns | 3★ | Crimson | 2D anime RPG game icon of a fierce crimson-and-black horned samurai-knight war helmet with glowing red visor slit, 3/4 front view, bold dark outline, vibrant cel-shading, isolated on pure transparent background, no text, no frame |
| 10 | `eq-hlm-abyss-gaze.png` | Abyssal Cowl | 3★ | Abyss | 2D anime RPG game icon of a mysterious dark-violet arcane mage hood with glowing purple rune embroidery and shadowy trim, 3/4 front view, bold dark outline, cel-shaded anime RPG style, isolated on pure transparent background, no face, no text, no frame |
| 11 | `eq-hlm-eclipse-mask.png` | Umbral Diadem | 4★ | Eclipse | 2D anime RPG game icon of a regal obsidian-and-gold eclipse battle crown mask with glowing amber crescent centerpiece, 3/4 front view, bold dark outline, cel-shaded anime RPG style, isolated on pure transparent background, no text, no frame |
| 12 | `eq-hlm-starwell-crown.png` | Starwell Sovereign | 5★ | Astral | 2D anime RPG game icon of a mythic celestial golden-and-cyan sovereign crown with floating starlight halo gems and prismatic glow, 3/4 front view, bold dark outline, vibrant cel-shading, isolated on pure transparent background, no text, no frame |

### 1.3 ACCESSORY / VISOR (`accessory`) — 6 Items

| # | Filename (`public/equipment/...`) | Name | Rarity | Set | Prompt Siap Pakai |
|---|---|---|---|---|---|
| 13 | `eq-acc-miner-lantern.png` | Delver Charm | 1★ | Astral | 2D anime RPG game icon of a small brass-and-glass glowing cyan crystal pendant charm on a short clasp, centered, bold dark outline, clean cel-shading, isolated on pure transparent background, no text, no frame |
| 14 | `eq-acc-chrono-compass.png` | Chrono Compass | 2★ | Chrono | 2D anime RPG game icon of an ornate golden-brass pocket chrono compass with glowing lime-green holographic clock hands, centered, bold dark outline, cel-shaded anime style, isolated on pure transparent background, no text, no frame |
| 15 | `eq-acc-storm-bell.png` | Tempest Chime | 3★ | Chrono | 2D anime RPG game icon of a sleek silver-and-cyan spirit bell talisman crackling with bright electric-lime lightning arcs, centered, bold dark outline, cel-shaded anime RPG style, isolated on pure transparent background, no text, no frame |
| 16 | `eq-acc-gem-magnet.png` | Eclipse Talisman | 3★ | Eclipse | 2D anime RPG game icon of a sharp dark-gold eclipse emblem brooch with glowing amber-crimson crescent gem in the center, centered, bold dark outline, cel-shaded anime RPG style, isolated on pure transparent background, no text, no frame |
| 17 | `eq-acc-astral-orrery.png` | Astral Orrery | 4★ | Astral | 2D anime RPG game icon of a hovering miniature celestial brass-and-cyan star-map orrery with glowing orbiting planet gems, centered, bold dark outline, vibrant cel-shading, isolated on pure transparent background, no text, no frame |
| 18 | `eq-acc-chrono-astrolabe.png` | Eternal Astrolabe | 5★ | Chrono | 2D anime RPG game icon of a mythic golden celestial astrolabe ring array glowing with intense lime-and-cyan time energy sparks, centered, bold dark outline, high-detail cel-shading, isolated on pure transparent background, no text, no frame |

### 1.4 ARMOR (`armor`) — 6 Items

| # | Filename (`public/equipment/...`) | Name | Rarity | Set | Prompt Siap Pakai |
|---|---|---|---|---|---|
| 19 | `eq-arm-vanguard-vest.png` | Vanguard Plate | 1★ | Frost | 2D anime RPG game icon of a compact steel-blue chestplate cuirass with light frost trim and sturdy shoulder guards, front 3/4 view, bold dark outline, clean cel-shading, isolated on pure transparent background, no mannequin/body, no text, no frame |
| 20 | `eq-arm-crimson-mail.png` | Bloodsteel Coat | 2★ | Crimson | 2D anime RPG game icon of a crimson-red and dark-iron armored battle coat with layered shoulder pauldrons, front view, bold dark outline, cel-shaded anime style, isolated on pure transparent background, no body, no text, no frame |
| 21 | `eq-arm-frost-mantle.png` | Glacier Mantle | 3★ | Frost | 2D anime RPG game icon of an ornate frostweave ice-crystal battle armor breastplate with glowing cyan glacier core gem, front view, bold dark outline, cel-shaded anime RPG style, isolated on pure transparent background, no text, no frame |
| 22 | `eq-arm-astral-robe.png` | Starlight Vestment | 3★ | Astral | 2D anime RPG game icon of a luminous navy-and-white astral battle robe with glowing cyan star-sigil collar and golden trim, front view, bold dark outline, cel-shaded anime style, isolated on pure transparent background, no text, no frame |
| 23 | `eq-arm-commander-plate.png` | Sovereign Cuirass | 4★ | Eclipse | 2D anime RPG game icon of an imposing obsidian-and-gold commander heavy chest armor with amber eclipse crest and crimson inner cape collar, front view, bold dark outline, rich cel-shading, isolated on pure transparent background, no text, no frame |
| 24 | `eq-arm-abyss-shroud.png` | Abyssal Aegis | 5★ | Abyss | 2D anime RPG game icon of a mythic dark-void living armor breastplate with glowing violet rift ribcage and floating purple abyssal energy wisps, front view, bold dark outline, vibrant cel-shading, isolated on pure transparent background, no text, no frame |

### 1.5 WINGS / BACK (`wings`) — 6 Items

| # | Filename (`public/equipment/...`) | Name | Rarity | Set | Prompt Siap Pakai |
|---|---|---|---|---|---|
| 25 | `eq-wng-scout-cloak.png` | Breeze Cloak | 1★ | Chrono | 2D anime RPG game icon of a light fluttering slate-and-lime tactical half-cape with silver clasp, symmetrical back view, bold dark outline, clean cel-shading, isolated on pure transparent background, no text, no frame |
| 26 | `eq-wng-crimson-cape.png` | Ember Mantle | 2★ | Crimson | 2D anime RPG game icon of a tattered crimson battle cape with glowing ember-orange hem sparks and dark iron shoulder pins, symmetrical view, bold dark outline, cel-shaded anime style, isolated on pure transparent background, no text, no frame |
| 27 | `eq-wng-frost-plumes.png` | Rime Pinions | 3★ | Frost | 2D anime RPG game icon of a pair of crystalline translucent ice-blue angel wings formed from sharp frost shards, symmetrical open wings, bold dark outline, cel-shaded anime RPG style, isolated on pure transparent background, no text, no frame |
| 28 | `eq-wng-void-wings.png` | Rift Wings | 4★ | Abyss | 2D anime RPG game icon of a pair of dramatic spectral dark-purple void energy wings with glowing violet crystal feathers, symmetrical open wings, bold dark outline, vibrant cel-shading, isolated on pure transparent background, no text, no frame |
| 29 | `eq-wng-eclipse-thrusters.png` | Eclipse Thrusters | 4★ | Eclipse | 2D anime RPG game icon of a pair of sleek dark-mecha golden-trimmed wing thrusters emitting intense amber-orange plasma jets, symmetrical open silhouette, bold dark outline, cel-shaded anime sci-fi style, isolated on pure transparent background, no text, no frame |
| 30 | `eq-wng-solaris-halo.png` | Solaris Elysium Wings | 5★ | Astral | 2D anime RPG game icon of mythic radiant golden-white seraphic mecha-angel wings with a glowing cyan celestial halo ring behind them, symmetrical grand silhouette, bold dark outline, luminous cel-shading, isolated on pure transparent background, no text, no frame |

### 1.6 SOUL CORE (`core`) — 6 Items

| # | Filename (`public/equipment/...`) | Name | Rarity | Set | Prompt Siap Pakai |
|---|---|---|---|---|---|
| 31 | `eq-cor-quartz-seal.png` | Quartz Core | 1★ | Abyss | 2D anime RPG game icon of a rough faceted pale-violet crystal soul gem core in a simple dark metal ring setting, centered, bold dark outline, clean cel-shading, isolated on pure transparent background, no text, no frame |
| 32 | `eq-cor-hourglass.png` | Celestial Hourglass | 2★ | Chrono | 2D anime RPG game icon of a compact ornate gold-and-glass mini hourglass filled with glowing lime-cyan glowing sand, centered, bold dark outline, cel-shaded anime style, isolated on pure transparent background, no text, no frame |
| 33 | `eq-cor-frost-sigil.png` | Glacier Sigil | 3★ | Frost | 2D anime RPG game icon of a hexagonal frozen crystal core medallion with a glowing cyan snowflake rune inside, centered, bold dark outline, cel-shaded anime RPG style, isolated on pure transparent background, no text, no frame |
| 34 | `eq-cor-prism-heart.png` | Prism Heart | 4★ | Astral | 2D anime RPG game icon of a radiant faceted diamond-heart crystal core refracting cyan, magenta, and gold light beams inside an astral silver halo, centered, bold dark outline, vibrant cel-shading, isolated on pure transparent background, no text, no frame |
| 35 | `eq-cor-crimson-spark.png` | Crimson Reactor | 4★ | Crimson | 2D anime RPG game icon of a volatile ruby-red energy reactor sphere caged in blackened gold blades, pulsing with crimson lightning, centered, bold dark outline, cel-shaded anime RPG style, isolated on pure transparent background, no text, no frame |
| 36 | `eq-cor-nightmare-core.png` | Eclipse Nightmare Core | 5★ | Eclipse | 2D anime RPG game icon of a mythic black-hole eclipse singularity orb ringed by blazing gold-and-violet accretion arcs and floating obsidian shards, centered, bold dark outline, dramatic cel-shading, isolated on pure transparent background, no text, no frame |

---

## BAGIAN 2: DAFTAR SKILL (54 Skill)

Simpan semua file di folder: **`public/skills/`**

> **Catatan gaya Skill Icon**: Berbeda dari Equipment (benda diam), **Skill Icon** dibuat sebagai **dynamic action VFX emblem** (tebasan pedang, ledakan sihir, perisai cahaya, aura buff, simbol kutukan) dengan warna dominan sesuai Archetype:
> - **STR** = Crimson Red / Fiery Orange
> - **AGI** = Electric Acid-Lime / Emerald
> - **INT** = Electric Cyan / Violet Arcane
> - **MHP** = Sky Blue / Ice Gold Shield
> - **SKILL** = Royal Purple / Prismatic Utility

### 2.1 STR SKILLS (12 Skills)

| # | Filename (`public/skills/...`) | Name | Rarity | Prompt Siap Pakai |
|---|---|---|---|---|
| 1 | `slash-strike.png` | Slash Strike | 1★ | 2D anime RPG skill icon of a sharp glowing crimson diagonal sword slash arc with white hot core and impact sparks, bold dark outline, cel-shaded VFX emblem, isolated on pure transparent background, no text, no border |
| 2 | `crimson-cleave.png` | Crimson Cleave | 2★ | 2D anime RPG skill icon of a heavy jagged blood-red crescent cleave wave with flying crimson bleed droplets and dark slashes, bold outline, cel-shaded VFX, isolated on pure transparent background, no text, no border |
| 3 | `frost-rend.png` | Frost Rend | 2★ | 2D anime RPG skill icon of a fierce red-and-ice-blue dual slash tearing through frozen icicle shards, bold outline, cel-shaded anime VFX, isolated on pure transparent background, no text, no border |
| 4 | `quick-flurry.png` | Quick Flurry | 2★ | 2D anime RPG skill icon of two rapid parallel crimson-orange cross-slash streaks with motion sparks, bold outline, cel-shaded anime VFX, isolated on pure transparent background, no text, no border |
| 5 | `abyssal-bite.png` | Abyssal Bite | 2★ | 2D anime RPG skill icon of glowing dark-purple and crimson spectral monster jaws chomping down with void sparks, bold outline, cel-shaded anime VFX, isolated on pure transparent background, no text, no border |
| 6 | `piercing-thrust.png` | Piercing Thrust | 2★ | 2D anime RPG skill icon of a blazing crimson spearhead energy thrust shattering a cracked blue shield barrier, bold outline, cel-shaded anime VFX, isolated on pure transparent background, no text, no border |
| 7 | `astral-lance.png` | Astral Lance | 2★ | 2D anime RPG skill icon of a radiant golden-crimson starlight lance beam piercing diagonally with subtle cyan barrier ring, bold outline, cel-shaded anime VFX, isolated on pure transparent background, no text, no border |
| 8 | `eclipse-breaker.png` | Eclipse Breaker | 3★ | 2D anime RPG skill icon of a colossal black-and-crimson eclipse greatsword energy wave splitting an armored shield in half, bold outline, dramatic cel-shaded VFX, isolated on pure transparent background, no text, no border |
| 9 | `overdrive-slash.png` | Overdrive Slash | 4★ | 2D anime RPG skill icon of an explosive X-shaped fiery crimson-and-gold twin overdrive slash with intense blazing shockwave and sparks, bold outline, high-impact cel-shaded VFX, isolated on pure transparent background, no text, no border |

### 2.2 AGI SKILLS (12 Skills)

| # | Filename (`public/skills/...`) | Name | Rarity | Prompt Siap Pakai |
|---|---|---|---|---|
| 10 | `swift-cut.png` | Swift Cut | 1★ | 2D anime RPG skill icon of a sleek razor-thin acid-lime wind blade slash with speed lines, bold outline, cel-shaded anime VFX, isolated on pure transparent background, no text, no border |
| 11 | `crimson-feint.png` | Crimson Feint | 2★ | 2D anime RPG skill icon of a curved lime-and-crimson dagger feint arc with red bleed sparks, bold outline, cel-shaded anime VFX, isolated on pure transparent background, no text, no border |
| 12 | `bleed-dart.png` | Bleed Dart | 2★ | 2D anime RPG skill icon of two razor-sharp crimson-tipped throwing kunai darts flying diagonally with lime wind trails, bold outline, cel-shaded anime VFX, isolated on pure transparent background, no text, no border |
| 13 | `chill-needle.png` | Chill Needle | 2★ | 2D anime RPG skill icon of a piercing ice-cyan frost needle bolt streaked with bright lime speed aura, bold outline, cel-shaded anime VFX, isolated on pure transparent background, no text, no border |
| 14 | `shadow-fang.png` | Shadow Fang | 2★ | 2D anime RPG skill icon of dark-violet and neon-lime spectral claw slash marks dripping with shadow mist, bold outline, cel-shaded anime VFX, isolated on pure transparent background, no text, no border |
| 15 | `hex-dart.png` | Hex Dart | 2★ | 2D anime RPG skill icon of a cursed purple glowing dart piercing a shadowy eye symbol with dark smoke wisps, bold outline, cel-shaded anime VFX, isolated on pure transparent background, no text, no border |
| 16 | `starlight-dash.png` | Starlight Dash | 2★ | 2D anime RPG skill icon of a dazzling lime-and-cyan shooting star streak curving forward with speed afterimages, bold outline, cel-shaded anime VFX, isolated on pure transparent background, no text, no border |
| 17 | `time-flicker.png` | Time Flicker | 3★ | 2D anime RPG skill icon of a glowing lime-cyan lightning blade cutting through a holographic golden clock face, bold outline, cel-shaded anime VFX, isolated on pure transparent background, no text, no border |
| 18 | `phantom-slash.png` | Phantom Slash | 3★ | 2D anime RPG skill icon of three overlapping neon-lime and violet phantom katana slashes forming a whirlwind strike, bold outline, dynamic cel-shaded VFX, isolated on pure transparent background, no text, no border |
| 19 | `zero-spark.png` | Zero Spark | 4★ | 2D anime RPG skill icon of an electrifying mythic acid-lime and cyan lightning bolt detonation with glowing chrono spark rings, bold outline, high-energy cel-shaded VFX, isolated on pure transparent background, no text, no border |

### 2.3 INT SKILLS (13 Skills)

| # | Filename (`public/skills/...`) | Name | Rarity | Prompt Siap Pakai |
|---|---|---|---|---|
| 20 | `arcane-bolt.png` | Arcane Bolt | 1★ | 2D anime RPG skill icon of a focused glowing electric-cyan arcane energy missile with geometric rune trail, bold outline, cel-shaded anime VFX, isolated on pure transparent background, no text, no border |
| 21 | `ember-burst.png` | Ember Burst | 2★ | 2D anime RPG skill icon of a fiery orange-cyan arcane fireball bursting outward with glowing embers, bold outline, cel-shaded anime VFX, isolated on pure transparent background, no text, no border |
| 22 | `glacier-lance.png` | Glacier Lance | 2★ | 2D anime RPG skill icon of a crystalline frost-cyan spear of frozen magic shooting diagonally with snow sparkles, bold outline, cel-shaded anime VFX, isolated on pure transparent background, no text, no border |
| 23 | `frost-barrier.png` | Frost Barrier | 2★ | 2D anime RPG skill icon of a hexagonal translucent ice-cyan arcane magic dome shield with frost runes, bold outline, cel-shaded anime VFX, isolated on pure transparent background, no text, no border |
| 24 | `chrono-pulse.png` | Chrono Pulse | 2★ | 2D anime RPG skill icon of concentric cyan-and-gold shockwave rings radiating from a glowing hourglass core, bold outline, cel-shaded anime VFX, isolated on pure transparent background, no text, no border |
| 25 | `mend-light.png` | Mend Light | 2★ | 2D anime RPG skill icon of a radiant golden-cyan healing light beam with floating green-gold restoration sparkles and cross-star, bold outline, cel-shaded anime VFX, isolated on pure transparent background, no text, no border |
| 26 | `star-mend.png` | Star Mend | 2★ | 2D anime RPG skill icon of a glowing celestial star emblem pouring warm emerald-and-cyan healing aura rings, bold outline, cel-shaded anime VFX, isolated on pure transparent background, no text, no border |
| 27 | `void-curse.png` | Void Curse | 3★ | 2D anime RPG skill icon of a sinister dark-purple arcane skull-sigil vortex radiating cursed violet flames, bold outline, cel-shaded anime VFX, isolated on pure transparent background, no text, no border |
| 28 | `soul-siphon.png` | Soul Siphon | 3★ | 2D anime RPG skill icon of swirling cyan-and-violet soul wisps being drained into a glowing arcane orb, bold outline, cel-shaded anime VFX, isolated on pure transparent background, no text, no border |
| 29 | `eclipse-nova.png` | Eclipse Nova | 3★ | 2D anime RPG skill icon of a dramatic dark-sun eclipse explosion with blinding cyan-violet shockwave rings and dizzy star sparks, bold outline, cel-shaded anime VFX, isolated on pure transparent background, no text, no border |
| 30 | `abyssal-judgment.png` | Abyssal Judgment | 5★ | 2D anime RPG skill icon of a mythic towering pillar of dark-violet and electric-cyan abyssal judgment lightning descending from a cosmic eye portal, bold outline, epic cel-shaded VFX, isolated on pure transparent background, no text, no border |

### 2.4 MHP / GUARD SKILLS (12 Skills)

| # | Filename (`public/skills/...`) | Name | Rarity | Prompt Siap Pakai |
|---|---|---|---|---|
| 31 | `shield-bash.png` | Shield Bash | 1★ | 2D anime RPG skill icon of a heavy sky-blue tower shield slamming forward with white impact shockwave lines, bold outline, cel-shaded anime VFX, isolated on pure transparent background, no text, no border |
| 32 | `iron-guard.png` | Iron Guard | 1★ | 2D anime RPG skill icon of a solid metallic steel-blue kite shield glowing with steady cyan defensive aura, bold outline, cel-shaded anime VFX, isolated on pure transparent background, no text, no border |
| 33 | `blood-aegis.png` | Blood Aegis | 2★ | 2D anime RPG skill icon of a spiked dark-iron shield rimmed with glowing crimson energy veins and red aura, bold outline, cel-shaded anime VFX, isolated on pure transparent background, no text, no border |
| 34 | `glacier-wall.png` | Glacier Wall | 2★ | 2D anime RPG skill icon of a massive jagged frozen ice-blue crystal barricade wall radiating cold mist, bold outline, cel-shaded anime VFX, isolated on pure transparent background, no text, no border |
| 35 | `frost-counter.png` | Frost Counter | 2★ | 2D anime RPG skill icon of an icy blue shield bristling with sharp outward-pointing crystal counter spikes, bold outline, cel-shaded anime VFX, isolated on pure transparent background, no text, no border |
| 36 | `stasis-guard.png` | Stasis Guard | 2★ | 2D anime RPG skill icon of a luminous sky-blue barrier shield overlaid with a golden chrono clockwork ring, bold outline, cel-shaded anime VFX, isolated on pure transparent background, no text, no border |
| 37 | `time-mend.png` | Time Mend | 2★ | 2D anime RPG skill icon of a glowing emerald-and-sky-blue heart crystal wrapped in a rewinding golden time arrow, bold outline, cel-shaded anime VFX, isolated on pure transparent background, no text, no border |
| 38 | `dread-bulwark.png` | Dread Bulwark | 2★ | 2D anime RPG skill icon of a dark obsidian fortress shield pulsing with violet abyssal curse runes, bold outline, cel-shaded anime VFX, isolated on pure transparent background, no text, no border |
| 39 | `abyss-thorns.png` | Abyss Thorns | 3★ | 2D anime RPG skill icon of coiled dark-purple thorny void vines erupting with glowing violet counter spikes, bold outline, cel-shaded anime VFX, isolated on pure transparent background, no text, no border |
| 40 | `obsidian-fortress.png` | Obsidian Fortress | 3★ | 2D anime RPG skill icon of a colossal black-and-gold fortress bastion shield surrounded by glowing amber counter aura, bold outline, cel-shaded anime VFX, isolated on pure transparent background, no text, no border |
| 41 | `retribution-slam.png` | Retribution Slam | 3★ | 2D anime RPG skill icon of a golden-blue warhammer-shield impact crater blasting outward with seismic shockwaves, bold outline, cel-shaded anime VFX, isolated on pure transparent background, no text, no border |
| 42 | `aegis-blessing.png` | Aegis Blessing | 3★ | 2D anime RPG skill icon of a radiant angelic gold-and-sky-blue winged shield glowing with warm healing light, bold outline, cel-shaded anime VFX, isolated on pure transparent background, no text, no border |
| 43 | `eternal-aegis.png` | Eternal Aegis | 5★ | 2D anime RPG skill icon of a mythic celestial golden-cyan hexagonal fortress aegis barrier with radiant angel wings and eternal healing halo, bold outline, epic cel-shaded VFX, isolated on pure transparent background, no text, no border |

### 2.5 UTILITY / TACTICAL SKILLS (`SKILL` Archetype — 11 Skills)

| # | Filename (`public/skills/...`) | Name | Rarity | Prompt Siap Pakai |
|---|---|---|---|---|
| 44 | `evasive-roll.png` | Evasive Roll | 1★ | 2D anime RPG skill icon of a sleek glowing cyan-and-violet swirling dodge wind ribbon with afterimage trail, bold outline, cel-shaded anime VFX, isolated on pure transparent background, no text, no border |
| 45 | `blood-surge.png` | Blood Surge | 2★ | 2D anime RPG skill icon of upward-rising crimson-and-violet power surge arrows with blazing aura flames, bold outline, cel-shaded anime VFX, isolated on pure transparent background, no text, no border |
| 46 | `chrono-step.png` | Chrono Step | 2★ | 2D anime RPG skill icon of a glowing cyan-lime teleportation footprint stepping through a golden time-gear portal, bold outline, cel-shaded anime VFX, isolated on pure transparent background, no text, no border |
| 47 | `curse-brand.png` | Curse Brand | 2★ | 2D anime RPG skill icon of a glowing violet hex seal sigil burning with eerie purple flames, bold outline, cel-shaded anime VFX, isolated on pure transparent background, no text, no border |
| 48 | `battle-focus.png` | Battle Focus | 2★ | 2D anime RPG skill icon of a sharp glowing crimson-gold targeting eye aura with converging battle energy lines, bold outline, cel-shaded anime VFX, isolated on pure transparent background, no text, no border |
| 49 | `supplement.png` | Overclock Pulse | 2★ | 2D anime RPG skill icon of an electrified cyan-and-lime energy battery core overcharging with bright sparks, bold outline, cel-shaded anime VFX, isolated on pure transparent background, no text, no border |
| 50 | `blind-flash.png` | Blind Flash | 2★ | 2D anime RPG skill icon of a blinding white-and-violet starburst flashbang flare with shattered shadow shards, bold outline, cel-shaded anime VFX, isolated on pure transparent background, no text, no border |
| 51 | `quick-draw.png` | Tempest Haste | 2★ | 2D anime RPG skill icon of a swirling emerald-cyan wind vortex spinning a glowing fast-forward clock symbol, bold outline, cel-shaded anime VFX, isolated on pure transparent background, no text, no border |
| 52 | `crimson-ritual.png` | Crimson Ritual | 2★ | 2D anime RPG skill icon of a floating crimson-and-purple arcane magic circle rising with glowing runes, bold outline, cel-shaded anime VFX, isolated on pure transparent background, no text, no border |
| 53 | `daze-sigil.png` | Daze Sigil | 2★ | 2D anime RPG skill icon of a spinning golden-purple psychic spiral sigil with dizzying star rings, bold outline, cel-shaded anime VFX, isolated on pure transparent background, no text, no border |
| 54 | `vital-fortify.png` | Vital Fortify | 2★ | 2D anime RPG skill icon of a clean white-and-cyan purifying shield drop washing away dark debuff smoke, bold outline, cel-shaded anime VFX, isolated on pure transparent background, no text, no border |
| 55 | `mana-surge.png` | Mana Surge | 3★ | 2D anime RPG skill icon of an erupting prismatic cyan-and-violet crystal mana fountain overflowing with glowing AP orbs, bold outline, vibrant cel-shaded VFX, isolated on pure transparent background, no text, no border |

---

## Checklist Kualitas Setelah Generate (`create-game-assets`)

Setelah selesai generate dan memasukkan file ke `public/equipment/` & `public/skills/`:
1. Pastikan background **benar-benar transparan (alpha channel)**, bukan kotak abu-putih (checkerboard) palsu.
2. Pastikan resolusi **256×256 px** (atau 128×128 / 512×512, rasio 1:1) agar tajam dan ringan di mobile/browser.
3. Jalankan dev server (`http://localhost:5174/`) → buka **ROSTER & EQUIP** dan **GACHA** untuk langsung melihat hasilnya secara live!
