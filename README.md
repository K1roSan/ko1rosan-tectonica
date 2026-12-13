# Aether Tectonica - 流転の大地

[English](#english) | [日本語](#japanese)

---

<a id="english"></a>

## English

A retro-modern, **JSON data-driven 2D browser RPG**.  
Because maps, NPCs, equipment, monsters, and quests are separated into external JSON files, you can **create new towns, worlds, and events without editing the game's source code**.

### Features

- **100% Browser-Based**: Runs directly on static hosting such as GitHub Pages.
- **English / Japanese Toggle**: Switch UI, menus, battle logs, and names in real time using the top-right `🌐 EN` / `🌐 日本語` button.
- **Up to 4-Member Party & Monster Scouting**: Recruit human, elf, dwarf, and beastkin allies (who return to town if dismissed) and scout monsters in battle.
- **External JSON Driven & Debug Panel `[D]`**: Export/import JSON files locally for instant testing, warp to any area, and trigger test battles.
- **Bundled Asset Generators**: Includes browser-based generators for transparent magic effect GIFs (`gif_generator.html`) and public-domain classical remix BGM & SFX (`sound_generator.html`).

### How to Play & Controls

| Key / Button | Action |
| :--- | :--- |
| `Arrow Keys` / `W A S D` / `D-Pad` | Move character |
| `Enter` / `Space` / `Inspect` | Talk to NPCs, open chests, confirm |
| `M` / `Menu` | Open Adventure Menu (Status, Party, Save/Load) |
| `Tab` / `Map` | Open the 88×88 Magic World Map |
| `D` / `Debug / JSON` | Open Debug Panel (JSON export/import, warp, test battle) |
| `I` / `Assets` | Check & reload image asset status |
| `G` / `Grid` | Toggle tile grid overlay |
| `Esc` | Close menus and dialogs |

### Directory Structure

```text
.
├── index.html                 # Main game application
├── js/
│   └── battle_3ds.js          # Battle stage & transparent magic GIF overlay engine
├── data/
│   ├── master.json            # Weapons, armors, spells, monsters, and quests
│   └── maps/
│       ├── capital.json       # Local town map, objects, and NPCs
│       └── world.json         # 88x88 world map biomes and POIs
├── assets/
│   ├── maps/                  # Terrain, building, and dungeon tilesets
│   ├── chars/                 # Hero and multi-race NPC sprite sheets
│   ├── monsters/              # Monster sprite sheet
│   ├── effects/               # Transparent magic GIFs (magic_fire.gif, etc.)
│   └── backgrounds/           # Optional custom battle backgrounds
├── audio/                     # 4 BGM tracks & 5 SFX tracks (.wav)
├── gif_generator.html         # Transparent magic GIF generator tool
└── sound_generator.html       # BGM & SFX generator tool
```

### Loading & Testing JSON Data

1. Launch the game and open **`Debug / JSON [D]`** in the top-right corner.
2. Click **`3ファイル一括書き出し` (Export All 3 JSONs)** to download the currently active `capital.json`, `world.json`, and `master.json`.
3. Edit the JSON files manually—or have an AI generate new ones using the specification below.
4. **Instant Local Test**: Click **`ローカルJSONを読込テスト` (Import Local JSON)** in the Debug Panel and select your edited file to preview it immediately.
5. **Deploy**: Place your files at `data/maps/capital.json`, `data/maps/world.json`, and `data/master.json`. Any missing file automatically falls back to the built-in default.

---

### AI Prompt Guide & JSON Schema Specification

You can copy and paste this entire section into any generative AI (Gemini, ChatGPT, Claude, etc.) along with the prompt template at the bottom to generate valid, ready-to-load JSON files for this game.

#### 1. Local Map (`data/maps/capital.json`)
- **Required fields**: `schema` (`"aether_local_map_v1"`), `id`, `name`, `size` (square side length, default `64`), `spawn` (`{ "x", "y" }`), `map` (`size × size` 2D string array), `objects` (array), `npcs` (array).
- **Valid `map` tile names**:
  - Passable: `"grass"`, `"road"`, `"plaza"`, `"woodFloor"`, `"carpet"`, `"exit"` (exits to world map)
  - Impassable: `"wall"`, `"moat"` (passable if a bridge object with `passable: true` is placed on top)
- **Valid `objects` `type` values**:
  - Structures: `"stoneBridgeV"` (`passable: true`, `edgeLeft`, `edgeRight`), `"gateArch"` (`passable: true`, `overlay: true`), `"counter"` (allows talking to NPCs across it)
  - Props: `"fountain"`, `"torchLamp"`, `"stallRed"`, `"stallBlue"`, `"wagon"`, `"armorStand"`, `"swordRack"`, `"barrel"`, `"bookshelf"`, `"bedBlue"`, `"bedRed"`
  - Chests: `"chest"` (extra fields: unique `chestId`, `rewardType`: `"copper" | "potion" | "ore"`, `amount`: number)
- **Valid `npcs` fields**:
  - Common: `id`, `name`, `speaker` (optional), `outfit`, `x`, `y`, `dir` (`"up"|"down"|"left"|"right"`), `wander` (boolean), `actionType`, `dialog`
  - `outfit` options: `"knight"`, `"mage"`, `"traveler"`, `"merchant"`, `"king"`, `"princess"`, `"human_m"`, `"human_f"`, `"elf_m"`, `"elf_f"`, `"elf_f_silver"`, `"dwarf_m"`, `"dwarf_f"`, `"beast_m"`, `"beast_f"`
  - `actionType` options:
    - `"talk"`: Standard dialog
    - `"king_heal"`: Dialog + full party HP/MP recovery
    - `"inn"`: Inn (`cost`: price in copper)
    - `"guild"`: Quest progress check & reward claim
    - `"shop"`: Shop (`shopItems`: `[{ "kind": "weapon"|"armor"|"spell"|"potion", "id": "ID", "price": number }]`)
    - `"recruit"`: Recruitable ally (`declineLabel` optional, `recruit`: `{ "id", "name", "role": "warrior"|"mage", "isMonster": false, "hp", "maxHp", "mp", "maxMp", "atk", "def", "skill": { "name", "mp", "mult" }, "spells": ["fire","blizzard","heal"] }`)

#### 2. World Map (`data/maps/world.json`)
- **Required fields**: `schema` (`"aether_world_v2"`), `size` (default `88`), `pois` (array), `biomes` (`size × size` 2D string array).
- **Valid `biomes` names**:
  - Passable: `"grass"`, `"flowers"`, `"forest"`, `"desert"`, `"wasteland"`, `"beach"`, `"volcano"`
  - Impassable: `"deepSea"`, `"shallowSea"`, `"mountain"`, `"snow"`
- **Valid `pois` `type` values**: `"capital"` (enters local map), `"village"` (full heal), `"dungeon"` (B1F–B3F labyrinth).

#### 3. Master Data (`data/master.json`)
- **Required fields**: `schema` (`"aether_master_v1"`), `weapons`, `armors`, `spells`, `monsters`, `quests`.
- Note: Define at least one entry in `weapons` and `armors` (`armors.*.outfit` must be `"traveler" | "knight" | "mage"`). `monsters.*.idx` maps to indices `0`–`15` on the 4×4 monster sheet.

#### Copy-Paste AI Prompt Template (English)

```text
Follow the "AI Prompt Guide & JSON Schema Specification" above strictly and generate the data below.
Output ONLY valid JSON that can be imported directly into the game.

[What to create]
- Type: data/maps/capital.json (schema: "aether_local_map_v1", size: 32)
- Theme: Snowy fortress town "Silver Bastion"
- Elements to include:
  - Central fountain plaza with a weapon shop and an inn
  - 1 recruitable elf mage and 1 recruitable dwarf warrior
  - 3 treasure chests (copper, potion, ore)
  - A 4-tile wide "exit" row at the south edge leading to the world map
  - Ensure the spawn coordinates are on a passable tile
```

### License (The Unlicense / Public Domain)

This repository's source code, JSON data, and assets generated by the bundled tools (`gif_generator.html` / `sound_generator.html`) are released into the public domain under **The Unlicense**—the most permissive license available.

- Commercial & personal use: **Allowed**
- Modification, derivative works, & redistribution: **Allowed**
- Attribution / copyright notice: **Not required**
- Warranty: Provided **"AS IS"**, without warranty of any kind.

---

<a id="japanese"></a>

## 日本語

ブラウザだけで遊べる、**JSONデータ駆動型のレトロモダン2D RPG**です。  
マップ・NPC・武器防具・モンスター・クエストをすべて外部 JSON ファイルに分離しているため、**プログラムを書き換えずに新しい街や世界・イベントを追加・改造**できます。

### 特徴

- **完全ブラウザ動作**：GitHub Pages 等の静的ホスティングでそのままプレイ可能
- **日本語 / English 切替対応**：右上の `🌐 EN` / `🌐 日本語` ボタンでリアルタイム切替
- **最大4人パーティ ＆ 従魔スカウト**：街の仲間（男女各族）の勧誘・別れ（街への復帰）と、戦闘中の魔物スカウトに対応
- **外部JSON駆動 ＆ デバッグパネル `[D]`**：JSONの書き出し・ローカル読込テスト・ワープ・即バトル検証が可能
- **オリジナル生成アセット**：透過魔法エフェクトGIF（`gif_generator.html`）およびパブリックドメイン原曲リミックスBGM・効果音（`sound_generator.html`）を同梱

### 遊び方・操作方法

| キー / ボタン | 動作 |
| :--- | :--- |
| `↑ ↓ ← →` / `W A S D` / 十字キー | キャラクターの移動 |
| `Enter` / `Space` / `しらべる` | 話す・宝箱を開ける・決定 |
| `M` / `メニュー` | 冒険メニュー（つよさ・パーティ編成・セーブ/ロード） |
| `Tab` / `地図` | 魔法の地図（88×88 世界地図）を開く |
| `D` / `デバッグ・JSON` | デバッグパネル（JSON書き出し/読込・ワープ・テスト戦闘） |
| `I` / `画像セット読込` | 画像アセットの読み込み状況確認・再読込 |
| `G` / `グリッド調整` | マップのタイルグリッド表示 ON / OFF |
| `Esc` | メニュー・ダイアログを閉じる |

### JSONデータの読み込み・テスト手順

1. ゲームを起動し、右上の **`デバッグ・JSON [D]`** を開きます。
2. **`3ファイル一括書き出し`** を押すと、現在稼働中の `capital.json` / `world.json` / `master.json` をダウンロードできます。
3. 書き出した JSON を編集（または下記仕様書を使って AI に生成）します。
4. **手元ですぐ試す場合**：`デバッグ・JSON [D]` → **`ローカルJSONを読込テスト`** からファイルを選択すると即座に画面へ反映されます。
5. **本番反映する場合**：リポジトリの `data/maps/capital.json`・`data/maps/world.json`・`data/master.json` に上書き配置してください（未配置のファイルは自動的に内蔵デフォルトが使用されます）。

---

### AI指示用 JSONデータ仕様書（そのままAIに渡して使えます）

以下のセクションを丸ごと生成AI（Gemini / ChatGPT / Claude 等）に貼り付け、末尾の「依頼テンプレート」を書き換えることで、このゲームにそのまま読み込めるJSONを生成できます。

#### 1. ローカルマップ (`data/maps/capital.json`)
- 必須フィールド：`schema` (`"aether_local_map_v1"`), `id`, `name`, `size` (正方形の1辺・既定 `64`), `spawn` (`{ "x", "y" }`), `map` (`size × size` の2次元文字列配列), `objects` (配列), `npcs` (配列)
- **使用可能な `map` タイル名**：
  - 通行可能：`"grass"`（草地）, `"road"`（石畳）, `"plaza"`（レンガ広場）, `"woodFloor"`（室内木床）, `"carpet"`（赤い絨毯）, `"exit"`（ワールドマップ出口）
  - 通行不可：`"wall"`（石壁）, `"moat"`（堀 ※`passable: true` の橋オブジェクトを重ねると通行可能）
- **使用可能な `objects` の `type`**：
  - 構造・橋：`"stoneBridgeV"` (`passable: true`, `edgeLeft`, `edgeRight`), `"gateArch"` (`passable: true`, `overlay: true`), `"counter"` (カウンター越しに会話可能)
  - 装飾：`"fountain"`, `"torchLamp"`, `"stallRed"`, `"stallBlue"`, `"wagon"`, `"armorStand"`, `"swordRack"`, `"barrel"`, `"bookshelf"`, `"bedBlue"`, `"bedRed"`
  - 宝箱：`"chest"`（追加プロパティ：`chestId` 一意文字列, `rewardType`: `"copper" | "potion" | "ore"`, `amount`: 数値）
- **使用可能な `npcs` の定義**：
  - 共通：`id`, `name`, `speaker` (任意), `outfit`, `x`, `y`, `dir` (`"up"|"down"|"left"|"right"`), `wander` (boolean), `actionType`, `dialog`
  - `outfit` 一覧：`"knight"`, `"mage"`, `"traveler"`, `"merchant"`, `"king"`, `"princess"`, `"human_m"`, `"human_f"`, `"elf_m"`, `"elf_f"`, `"elf_f_silver"`, `"dwarf_m"`, `"dwarf_f"`, `"beast_m"`, `"beast_f"`
  - `actionType` 一覧：
    - `"talk"`：通常会話
    - `"king_heal"`：会話＋パーティ全員HP/MP全回復
    - `"inn"`：宿屋（`cost`: 宿泊費の銅貨数）
    - `"guild"`：クエストの進行確認・報酬受取
    - `"shop"`：ショップ（`shopItems`: `[{ "kind": "weapon"|"armor"|"spell"|"potion", "id": "ID", "price": 数値 }]`）
    - `"recruit"`：仲間勧誘（`declineLabel` 任意, `recruit`: `{ "id", "name", "role": "warrior"|"mage", "isMonster": false, "hp", "maxHp", "mp", "maxMp", "atk", "def", "skill": { "name", "mp", "mult" }, "spells": ["fire","blizzard","heal"] }`）

#### ローカルマップ最小サンプル
```json
{
  "schema": "aether_local_map_v1",
  "id": "capital",
  "name": "港町ポート・アエテル",
  "size": 24,
  "spawn": { "x": 12, "y": 20 },
  "map": [
    ["wall", "wall", "... 24列 × 24行 ..."]
  ],
  "objects": [
    { "type": "fountain", "x": 12, "y": 12, "passable": false },
    { "type": "chest", "x": 5, "y": 5, "passable": false, "chestId": "port_1", "rewardType": "copper", "amount": 200 }
  ],
  "npcs": [
    {
      "id": "sailor_01",
      "name": "船乗りアラン",
      "outfit": "human_m",
      "x": 11,
      "y": 14,
      "dir": "down",
      "wander": true,
      "actionType": "talk",
      "dialog": "ようこそ港町へ！東の海を渡れば新しい大陸があるぜ。"
    }
  ]
}
```

#### 2. ワールドマップ (`data/maps/world.json`)
- 必須フィールド：`schema` (`"aether_world_v2"`), `size` (既定 `88`), `pois` (配列), `biomes` (`size × size` の2次元文字列配列)
- **使用可能な `biomes` 名**：
  - 通行可能：`"grass"`, `"flowers"`, `"forest"`, `"desert"`, `"wasteland"`, `"beach"`, `"volcano"`
  - 通行不可：`"deepSea"`, `"shallowSea"`, `"mountain"`, `"snow"`
- **使用可能な `pois` の `type`**：`"capital"`（ローカルマップへ入る拠点・最低1つ推奨）, `"village"`（全回復する村）, `"dungeon"`（地下迷宮 B1F〜B3F 入口）

#### 3. マスタデータ (`data/master.json`)
- 必須フィールド：`schema` (`"aether_master_v1"`), `weapons`, `armors`, `spells`, `monsters`, `quests`
- 注意：`weapons` のキーと `armors` のキーは最低1つ以上定義してください（`armors.*.outfit` は `"traveler" | "knight" | "mage"`）。`monsters.*.idx` はモンスター画像シート（4×4）のインデックス `0`〜`15` を指定します。

#### AIへのコピペ用プロンプト例（日本語）

```text
上記の「AI指示用 JSONデータ仕様書」に厳密に従って、以下のデータを作成してください。
出力はそのままゲームにインポートできる有効な JSON のみにしてください。

【作りたいもの】
- 種別: data/maps/capital.json (schema: "aether_local_map_v1", size: 32)
- テーマ: 雪国の城塞都市「白銀の砦」
- 配置したい要素:
  - 中央に噴水広場と武器屋・宿屋
  - 仲間にできるエルフの魔法使いと、ドワーフの戦士を1名ずつ
  - 宝箱を3つ（銅貨・ポーション・鉄鉱石）
  - 南端にワールドマップへ出る "exit" タイルを4マス幅で配置
  - spawn位置は確実に通行可能なタイルにすること
```

### ライセンス（The Unlicense / パブリックドメイン）

本リポジトリのソースコード・JSONデータ・同梱ツール（`gif_generator.html` / `sound_generator.html`）で生成されたアセットは、最も制限のゆるい **The Unlicense**（パブリックドメイン相当）の下で公開しています。

- 商用利用・個人利用：自由
- 改変・二次創作・再配布：自由
- クレジット表記・著作権表示：不要（記載していただいても構いません）
- 免責事項：本ソフトウェアは「現状のまま（AS IS）」提供され、いかなる保証も行いません。

> ※GitHubリポジトリに `LICENSE` ファイルを置く場合は、GitHub の「Add file → Create new file → `LICENSE` → Choose a license template」から **The Unlicense**（または **CC0 1.0 Universal**）を選択すると自動で適用されます。

This project was built entirely by Gemini Neon—not a single line of code was written by a human.
（このプロジェクトはすべて Gemini Neon によって作られており、人間はコードを書いていません）
