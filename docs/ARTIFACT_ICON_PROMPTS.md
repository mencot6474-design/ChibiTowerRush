# Chibi Tower Rush — Artifact / Relic Icon Prompt Sheet (22 Items)

Dokumen ini berisi **Master Sprite Sheet Prompt (Grid 6×4)** dan **22 Prompt Satuan** untuk seluruh Artifact/Relic di [RelicCatalog.ts](../src/game/RelicCatalog.ts), mengikuti standar `create-game-assets` skill dan selaras dengan gaya icon `public/equipment/` & `public/skills/`.

---

## Cara Pakai (Drop-In Auto-Load)

Game sudah mendukung **Custom Relic Drop-In System** di [IconRegistry.ts](../src/game/IconRegistry.ts) dan komponen `<RelicIcon />` di [Icons.tsx](../src/ui/components/Icons.tsx):
1. Generate gambar lewat **Bagian 1 (1× Sheet 6×4 lalu slice)** atau **Bagian 2 (22 gambar satuan)**.
2. Simpan sebagai **PNG transparan (RGBA, 256×256 px)** di folder:
   - **`public/relics/<relicId>.png`**
   - Contoh: `public/relics/relic-boss-crown.png`
3. **Refresh browser** — semua Artifact di modal **NEW RUN LOADOUT**, **Victory Relic**, dan **Backpack → Relics** otomatis menampilkan ikon uniknya (file yang belum ada tetap aman memakai fallback `public/art/relic-default.png`).

---

## Global Style Lock (Tempel untuk Konsistensi Batch)

```text
STYLE LOCK (CHIBI TOWER RUSH ARTIFACT ICONS):
- ROLE/PURPOSE: 2D mobile anime RPG artifact/relic collectible icon (Soul Strike / cel-shaded stylized fantasy sci-fi chibi RPG)
- VIEW: Centered iconic 3/4 object view, filling ~80% of its tile with 10% safe margin on all sides
- ART DIRECTION: Clean bold dark-navy/black ink outline, crisp cel-shading, saturated metallic/crystal specular highlights, subtle magical rim energy matching item rarity
- GAME-SCALE READ: Strong, immediately distinct silhouette even when scaled down to 24x24–36x36 px in compact HUD bars
- TECHNICAL OUTPUT: Pure transparent alpha background (NO checkerboard, NO backdrop box, NO card frame, NO glow rectangle)
- EXCLUDE: text, letters, numbers, labels, grid lines in final cutouts, UI borders, hands/faces holding the object, watermarks
```

### Panduan Warna Rarity Artifact
- **1★ Common**: Brushed steel grey, iron bronze, simple sturdy silhouette.
- **2★ Uncommon**: Saturated emerald, crimson, or electric sky trim, clean crisp energy accent.
- **3★ Rare**: Bright cyan, cobalt, or radiant amber-gold arcane trim, ornate silhouette with floating energy wisps.
- **5★ Boss Mythic**: Sovereign gold, obsidian-violet, or prismatic celestial radiance, grand royal/apex silhouette.

---

## BAGIAN 1: Master Sprite Sheet Prompt (6 Kolom × 4 Baris = 22 Artifact)

Gunakan prompt ini kalau generator kamu mendukung gambar lebar rasio **3:2** (misal `1536×1024` px) untuk membuat 1 sheet sekaligus, lalu potong (*slice*) tiap sel jadi `256×256` px.

```text
ROLE/PURPOSE: Master 2D game UI artifact icon sprite sheet for an anime fantasy-sci-fi chibi RPG.
LAYOUT: Strict uniform 6 columns by 4 rows invisible grid (24 equal square cells, 3:2 aspect ratio), each artifact centered inside its own cell with generous padding and zero overlap across cell boundaries. Leave the bottom-right 2 cells (row 4 col 5 and row 4 col 6) completely empty.
ART DIRECTION: Cohesive 2D cel-shaded anime RPG icon set, bold dark-navy/black ink outlines, crisp specular highlights, high-contrast readable silhouettes at 32x32 px scale.
BACKGROUND: Solid flat pure magenta (#FF00FF) or pure transparent background, NO grid lines, NO borders, NO frames, NO text, NO numbers, NO shadows cast across cells.

CELL CONTENTS (Left-to-Right, Top-to-Bottom):
Row 1:
(1,1) Chrono Gear: ornate brass & glowing cyan clockwork gear cog with luminous sky-blue hourglass core.
(1,2) Iron Buckle: sturdy forged dark-steel knight belt buckle emblem with bronze rivets.
(1,3) Titan Heart: colossal faceted crimson-and-gold beating crystal heart encased in dark-iron ribs.
(1,4) Crimson Fang: razor-sharp blood-red monster fang charm bound in blackened steel wrap.
(1,5) Zephyr Feather: sleek glowing emerald-cyan wind spirit feather trailing faint lime breeze wisps.
(1,6) Astral Lens: antique brass monocle-astrolabe magnifying lens with glowing starry sapphire glass.

Row 2:
(2,1) Tag Medallion: twin interlocking silver-and-sky-blue tactical relay medallion crest.
(2,2) Relay Bell: ornate gold-and-azure spirit chime bell emitting crisp cyan sonic rings.
(2,3) Golden Idol: gleaming sculpted ancient golden chibi-owl treasure idol totem with ruby eyes.
(2,4) Crimson Chalice: gothic silver-and-ruby ritual goblet brimming with glowing crimson vitae mist.
(2,5) Barbed Ribbon: coiled dark-iron thorny crimson battle ribbon with sharp metallic barbs.
(2,6) Hex Censer: hanging dark-violet arcane incense censer lantern leaking eerie purple curse smoke.

Row 3:
(3,1) Frost Plate: hexagonal translucent glacier-blue ice crystal armor plate emblem with snowflake core.
(3,2) Exorcist Seal: glowing sacred paper-and-gold talisman seal charm stamped with twin cyan-and-crimson sigil rings.
(3,3) Detonator Core: volatile hexagonal dark-steel arcane bomb core glowing with bright amber-cyan fracture lines.
(3,4) Sacred Judgment: radiant golden-white angelic winged censer-scale relic with piercing beam motif.
(3,5) Aegis Chalice: noble paladin sky-blue and gold tower-shield chalice radiating protective light.
(3,6) Command Banner: regal crimson-and-gold tactical war standard pennant emblem with glowing aura crest.

Row 4:
(4,1) Aura Metronome: precision golden-and-violet arcane crystal metronome pendulum pulsing with rhythmic shockwave arcs.
(4,2) Sovereign Crown: mythic 5-star royal obsidian-and-gold sovereign crown crowned with blazing amber diamond spikes.
(4,3) Leviathan Scale: mythic 5-star iridescent abyssal-teal & gold dragon-leviathan armored scale crest.
(4,4) Singularity Prism: mythic 5-star floating prismatic black-hole octahedron crystal refracting cyan, magenta, and gold cosmic rays.
(4,5) EMPTY
(4,6) EMPTY
```

### Script Auto-Slice & Auto-Rename (Opsional, Python + Pillow)
Jika kamu men-generate 1 file `artifacts_sheet.png` (rasio 3:2, mis. `1536×1024`), jalankan script singkat ini dari root repo untuk memotong menjadi 22 file `256×256` bernama persis di `public/relics/`:

```python
from pathlib import Path
from PIL import Image

IDS = [
    "relic-chrono-gear", "relic-iron-buckle", "relic-titan-heart",
    "relic-crimson-fang", "relic-zephyr-feather", "relic-astral-lens",
    "relic-tag-medallion", "relic-relay-bell", "relic-golden-idol",
    "relic-vampire-cup", "relic-barbed-wire", "relic-hex-censer",
    "relic-frost-plate", "relic-exorcist-seal", "relic-detonator-core",
    "relic-sacred-censers", "relic-paladin-chalice", "relic-war-banner",
    "relic-chrono-metronome", "relic-boss-crown", "relic-boss-aegis",
    "relic-boss-prism",
]

sheet = Image.open("artifacts_sheet.png").convert("RGBA")
cw, ch = sheet.width // 6, sheet.height // 4
out_dir = Path("public/relics")
out_dir.mkdir(parents=True, exist_ok=True)

for idx, relic_id in enumerate(IDS):
    r, c = divmod(idx, 6)
    cell = sheet.crop((c * cw, r * ch, (c + 1) * cw, (r + 1) * ch))
    cell = cell.resize((256, 256), Image.Resampling.LANCZOS)
    cell.save(out_dir / f"{relic_id}.png")
print(f"Saved {len(IDS)} artifact icons to {out_dir}")
```

*(Jika background sheet berwarna solid magenta/putih, hapus background-nya terlebih dahulu sebelum atau sesudah slice agar alpha channel bersih.)*

---

## BAGIAN 2: Daftar 22 Prompt Satuan (256×256 Individual Icons)

Simpan semua file di folder: **`public/relics/`**

### 2.1 Common & Uncommon Relics (1★–2★ — 8 Items)

| # | Filename (`public/relics/...`) | Name | Rarity | Efek Singkat | Prompt Siap Pakai |
|---|---|---|---|---|---|
| 1 | `relic-iron-buckle.png` | Iron Buckle | 1★ | +20 Start Guard | 2D anime RPG artifact icon of a sturdy forged dark-steel knight belt buckle emblem with subtle bronze rivets and clean metallic sheen, centered 3/4 view, bold dark ink outline, cel-shaded style, isolated on pure transparent background, no text, no frame |
| 2 | `relic-crimson-fang.png` | Crimson Fang | 2★ | +15% STR | 2D anime RPG artifact icon of a razor-sharp glowing blood-crimson beast fang talisman bound in blackened steel collar, dynamic diagonal angle, bold dark outline, vibrant cel-shading, isolated on pure transparent background, no text, no frame |
| 3 | `relic-zephyr-feather.png` | Zephyr Feather | 2★ | +15% AGI | 2D anime RPG artifact icon of a sleek luminous emerald-and-cyan wind spirit feather with subtle swirling lime breeze wisps, diagonal angle, bold dark outline, cel-shaded anime style, isolated on pure transparent background, no text, no frame |
| 4 | `relic-astral-lens.png` | Astral Lens | 2★ | +15% INT | 2D anime RPG artifact icon of an antique brass arcane monocle lens set in a crescent rim with glowing starry sapphire crystal glass, centered 3/4 view, bold dark outline, cel-shaded anime RPG style, isolated on pure transparent background, no text, no frame |
| 5 | `relic-tag-medallion.png` | Tag Medallion | 2★ | Switch +16 Guard | 2D anime RPG artifact icon of twin interlocking silver-and-sky-blue relay crest medallions linked by a glowing cyan energy ring, centered, bold dark outline, cel-shaded anime style, isolated on pure transparent background, no text, no frame |
| 6 | `relic-golden-idol.png` | Golden Idol | 2★ | +30% Gold | 2D anime RPG artifact icon of a gleaming sculpted ancient golden chibi-owl treasure idol statuette with tiny glowing ruby eyes, centered 3/4 view, bold dark outline, warm cel-shaded gold highlights, isolated on pure transparent background, no text, no frame |
| 7 | `relic-barbed-wire.png` | Barbed Ribbon | 2★ | +4 Bleed DMG | 2D anime RPG artifact icon of a coiled dark-iron thorny crimson battle ribbon bristling with sharp metallic barbs and subtle red glint, centered, bold dark outline, cel-shaded anime style, isolated on pure transparent background, no text, no frame |
| 8 | `relic-hex-censer.png` | Hex Censer | 2★ | +5 Curse DMG | 2D anime RPG artifact icon of an ornate dark-violet iron hanging curse censer lantern leaking eerie glowing purple spirit smoke, centered 3/4 view, bold dark outline, cel-shaded anime RPG style, isolated on pure transparent background, no text, no frame |

### 2.2 Rare Relics (3★ — 11 Items)

| # | Filename (`public/relics/...`) | Name | Rarity | Efek Singkat | Prompt Siap Pakai |
|---|---|---|---|---|---|
| 9 | `relic-chrono-gear.png` | Chrono Gear | 3★ | +1 Start AP | 2D anime RPG artifact icon of an intricate brass-and-gold clockwork gear cog housing a glowing electric-cyan hourglass energy core, centered 3/4 view, bold dark outline, vibrant cel-shading, isolated on pure transparent background, no text, no frame |
| 10 | `relic-titan-heart.png` | Titan Heart | 3★ | +20% Max HP | 2D anime RPG artifact icon of a massive faceted ruby-crimson giant heart crystal encased in heavy dark-iron and gold armor ribs, centered, bold dark outline, rich cel-shaded glow, isolated on pure transparent background, no text, no frame |
| 11 | `relic-relay-bell.png` | Relay Bell | 3★ | Switch -1 CD | 2D anime RPG artifact icon of a sleek golden-and-azure spirit chime bell with wing-shaped handle emitting crisp glowing cyan sonic rings, centered 3/4 view, bold dark outline, cel-shaded anime RPG style, isolated on pure transparent background, no text, no frame |
| 12 | `relic-vampire-cup.png` | Crimson Chalice | 3★ | +12% Kill Heal | 2D anime RPG artifact icon of an ornate gothic silver-and-obsidian vampire chalice inlaid with ruby gems, brimming with glowing crimson vitae mist, centered 3/4 view, bold dark outline, dramatic cel-shading, isolated on pure transparent background, no text, no frame |
| 13 | `relic-frost-plate.png` | Frost Plate | 3★ | +12 Turn Guard | 2D anime RPG artifact icon of a hexagonal translucent glacier-blue ice-crystal armor plate emblem with glowing frost-white snowflake core, centered, bold dark outline, cel-shaded anime style, isolated on pure transparent background, no text, no frame |
| 14 | `relic-exorcist-seal.png` | Exorcist Seal | 3★ | Turn Start Sigils | 2D anime RPG artifact icon of a sacred glowing gold-and-ivory exorcist talisman charm medallion stamped with twin cyan-and-indigo arcane sigil rings, centered, bold dark outline, cel-shaded anime RPG style, isolated on pure transparent background, no text, no frame |
| 15 | `relic-detonator-core.png` | Detonator Core | 3★ | +40% Sigil Burst | 2D anime RPG artifact icon of a volatile hexagonal blackened-steel arcane detonator bomb core pulsing with bright amber-and-cyan fracture energy lines, centered, bold dark outline, vibrant cel-shading, isolated on pure transparent background, no text, no frame |
| 16 | `relic-sacred-censers.png` | Sacred Judgment | 3★ | 75% Offensive Heal | 2D anime RPG artifact icon of a radiant golden-white angelic winged judgment censer relic emitting a sharp piercing beam of holy amber light, centered 3/4 view, bold dark outline, luminous cel-shading, isolated on pure transparent background, no text, no frame |
| 17 | `relic-paladin-chalice.png` | Aegis Chalice | 3★ | 55% Protective Heal | 2D anime RPG artifact icon of a noble paladin sky-blue and gold winged chalice merged with a small crest shield, glowing with protective cyan aura, centered 3/4 view, bold dark outline, cel-shaded anime RPG style, isolated on pure transparent background, no text, no frame |
| 18 | `relic-war-banner.png` | Command Banner | 3★ | Buff Synergy | 2D anime RPG artifact icon of a regal crimson-and-gold tactical war standard pennant mounted on a short gilded spear finial, fluttering dynamically with golden aura sparks, bold dark outline, cel-shaded anime style, isolated on pure transparent background, no text, no frame |
| 19 | `relic-chrono-metronome.png` | Aura Metronome | 3★ | EoT Buff Echo | 2D anime RPG artifact icon of an ornate golden-and-violet arcane crystal metronome pendulum mid-swing, radiating crisp cyan rhythmic pulse arcs, centered 3/4 view, bold dark outline, cel-shaded anime RPG style, isolated on pure transparent background, no text, no frame |

### 2.3 Boss Mythic Relics (5★ — 3 Items)

| # | Filename (`public/relics/...`) | Name | Rarity | Efek Singkat | Prompt Siap Pakai |
|---|---|---|---|---|---|
| 20 | `relic-boss-crown.png` | Sovereign Crown | 5★ Boss | +1 Max AP / Turn | 2D anime RPG mythic artifact icon of a grand royal obsidian-and-gold sovereign emperor crown set with blazing amber-gold diamond spikes and radiant celestial halo sparks, centered 3/4 view, bold dark outline, high-contrast cel-shading, isolated on pure transparent background, no text, no frame |
| 21 | `relic-boss-aegis.png` | Leviathan Scale | 5★ Boss | +30% HP & +35 Guard | 2D anime RPG mythic artifact icon of a colossal iridescent abyssal-teal and gold dragon-leviathan armored scale crest rimmed with glowing cyan sea-barrier runes, centered 3/4 view, bold dark outline, rich cel-shading, isolated on pure transparent background, no text, no frame |
| 22 | `relic-boss-prism.png` | Singularity Prism | 5★ Boss | +25% STR/AGI/INT | 2D anime RPG mythic artifact icon of a hovering prismatic dark-void octahedron crystal core refracting dazzling cyan, magenta, and gold cosmic starlight rays inside a thin golden orbital ring, centered, bold dark outline, vibrant cel-shading, isolated on pure transparent background, no text, no frame |

---

## Checklist Kualitas (`create-game-assets`)

1. **Alpha Asli:** Pastikan background benar-benar transparan (RGBA alpha channel), bukan kotak abu-putih checkerboard.
2. **Ukuran & Margin:** `256×256` px (rasio 1:1), objek terpusat dengan ~10% margin agar tidak terpotong di slot rounded HUD.
3. **Uji Skala Kecil:** Cek ikon tetap terbaca jelas pada ukuran `24×24` px (di quick-bar modal) maupun `36×36` px (di list Artifact).
4. **Drop & Test:** Taruh seluruh PNG di `public/relics/` lalu refresh `http://localhost:5174/` → buka **DEPLOY TOWER → ARTIFACT**!
