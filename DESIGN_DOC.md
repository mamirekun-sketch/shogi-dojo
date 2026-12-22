# ☗ 『極・木製将棋道場』全面刷新 確定設計書（DESIGN_DOC.md）

本ドキュメントは、既存GAS版将棋アプリ（`legacy_gas/` に退避された全6ファイル）の全機能を100%継承した上で、**GitHub Pages での即時公開**、**PS1（初代プレイステーション）クラスの擬似3Dグラフィック＆演出**、**SFC（SPC700）レベルの和風サウンド＆BGM**、**新デザイン・トロフィー＆メダル獲得システム**へと全面刷新するための確定設計書である。

すべての後続エンジニア（`image-artist`, `bgm-composer`, `data-architect`, `core-logic-engineer`, `vfx-ui-artist`, `qa-browser-tester`）は、本書に記載されたファイル構成・名前空間・インターフェース契約・数値仕様・アートディレクションを厳守して実装すること。

---

## 1. コンセプト・世界観・体験目標（MDA）

- **正式タイトル**：`極・木製将棋道場 〜全320種大図鑑＆30段階AI〜`
- **コア体験（Aesthetics）**：
  1. **重厚な和室と盤駒の手触り**：PS1時代の名作将棋ソフトのように、本榧（ほんかや）五寸盤の木目と艶、御蔵島黄楊（つげ）の盛上駒の立体感、駒を「パシッ！」と指す快感を五感で味わう。
  2. **集める・育てる・強くなる喜び**：全320種の戦法・囲い・手筋・道場勲章を美しい立体トロフィー＆メダルとして収集し、「お手本ナビ」や「師範の二択指南」を通じて幼稚園レベルからアマ五段極（将棋鬼神）まで無理なく成長できる。
  3. **SFC和風サウンドの没入感**：温かみのあるSPC700風の和風BGMと、和室に響くやまびこエコー付き効果音により、子どもから大人まで何度でも盤に向かいたくなる心地よい空間を作る。
- **対応環境**：PCブラウザ（Chrome / Edge / Safari / Firefox）およびタブレット・スマートフォン。GitHub Pages（静的ホスティング）およびローカル簡易HTTPサーバーで即動作すること。

---

## 2. ファイル構成とモジュール境界（GitHub Pages 標準静的構成）

GAS依存（`コード.js`, `<?!= include(...) ?>`, `google.script.run`）を完全撤廃し、以下の標準静的Web構成とする。ES Modules（`type="module"`）によるCORS制約を避けるため、標準 `<script defer>` または順序付き `<script>` タグでグローバル名前空間に公開し、かつ `js/ai-worker.js` から `importScripts('data.js', 'engine.js')` でロジックを共有できる設計とする。

```text
/
├── index.html                  # エントリーHTML（UI骨格・モーダル・Canvas VFX層）
├── css/
│   └── style.css               # PS1風擬似3D盤面・漆塗りUI・新メダル図鑑・レスポンシブCSS
├── js/
│   ├── data.js                 # マスターデータ（30段階AI・10定跡・14駒種＆PST・詰将棋10問・320種図鑑・ステージ/メダル定義）
│   ├── engine.js               # 将棋ルールエンジン・30段階ハイブリッドAI・戦法判定・指南・見落とし検出（Worker共有可）
│   ├── ai-worker.js            # Web Worker（高段AI思考・指南探索のバックグラウンド実行）
│   ├── audio.js                # SFC/SPC700風 Web Audio効果音エンジン＋4曲BGMクロスフェード管理
│   ├── vfx.js                  # 60fps Canvas VFX（着地衝撃波・王手雷光・成り閃光・戦法カットイン・メダル授与演出）
│   └── main.js                 # アプリ状態管理・対局進行・擬似3D盤面レンダリング＆モーション・UI/モーダル・セーブ/JSON入出力
├── assets/
│   ├── images/                 # image-artist（Nano Banana 3）生成アート（全7枚・NO TEXT）
│   └── audio/                  # bgm-composer（Lyria 3.5）生成BGM（全4曲）
└── legacy_gas/                 # 元GAS版ソースの退避フォルダ（参照専用・本番読み込み対象外）
```

### グローバル名前空間・インターフェース契約

各スクリプトファイルは `self`（ブラウザでは `window`、Workerでは `self`）へ以下の名前空間を公開する。

#### ① `js/data.js` → `self.SHOGI_DATA`
| エクスポート名 | 型 | 内容 |
| :--- | :--- | :--- |
| `AI_LEVELS` | `Object<number, AiLevelConfig>` | Lv.1〜Lv.30の全30段階AI設定（`legacy_gas/data.html` 完全継承＋`stageId`, `portraitIdx`, `auraColor` を追加） |
| `AI_OPENING_BOOKS` | `Object<string, Array>` | 10戦型（`IBISHA`, `FURIBISHA`, `NAKABISHA`, `YAGURA`, `ANAGUMA`, `SHIKEN`, `KAKUGAWARI`, `SANGEN`, `MIGIGYOKU`, `MASTER`）定跡ブック |
| `PIECE_DEFS` | `Object<string, PieceDef>` | 全14駒種（`FU`, `KY`, `KE`, `GI`, `KI`, `KA`, `HI`, `OU`, `TO`, `NY`, `NK`, `NG`, `UM`, `RY`） |
| `PIECE_PST` | `Object<string, number[][]>` | 全14駒種の9×9位置評価テーブル |
| `TSUME_PUZZLES` | `Array<PuzzleDef>` | 詰将棋パズル全10問（1手詰〜3手詰） |
| `TROPHY_CATALOG` | `Array<TrophyDef>` | 全320種コレクション（`IBISHA`:50, `FURIBISHA`:50, `KAKOI`:60, `TESUJI`:60, `RECORD`:100） |
| `MEDAL_TIERS` | `Object<string, MedalTierDef>` | レアリティ別メダル定義（`bronze`, `silver`, `gold`, `legend` のポイント・名称・色・スプライト座標） |
| `DOJO_STAGES` | `Object<string, StageDef>` | 道場背景3ステージ（`normal`: Lv.1〜15, `dan`: Lv.16〜24, `boss`: Lv.25〜30）の背景画像パス・雰囲気設定 |
| `PORTRAIT_SPRITES` | `Array<PortraitDef>` | `portraits_sheet.png`（4列×2行=8枠）の座標マッピング定義 |
| `AVATAR_OPTIONS` | `Array<string>` | プレイヤー選択用アバターアイコン配列 |

#### ② `js/engine.js` → `self.SHOGI_ENGINE`
※DOMに一切依存しない純粋ロジックとして実装し、メインスレッドと `ai-worker.js` の両方で動作すること。`legacy_gas/logic.html` の二重定義関数群を完全に整理・単一化する。
| 関数シグネチャ | 戻り値 | 役割 |
| :--- | :--- | :--- |
| `createInitialBoard(handicap)` | `Board` | 初期盤面生成（`none`, `rook_bishop`, `rook`, `bishop`, `four_piece` 対応） |
| `cloneState(b, h)` | `{ b, h }` | 盤面・持ち駒ディープコピー |
| `getBaseType(type)` | `string` | 成り駒を元の駒種へ変換 |
| `hasUnpromotedPawnInColumn(b, side, x)` | `boolean` | 二歩判定 |
| `findKing(b, side)` | `{x,y}\|null` | 玉位置検索 |
| `isKingInCheck(b, h, side)` | `boolean` | 高速王手判定 |
| `generatePseudoMoves(b, h, side)` | `Move[]` | 疑似合法手生成 |
| `generateTacticalMoves(b, h, side)` | `Move[]` | 静止探索用の駒取り・成り手生成 |
| `generateLegalMoves(b, h, side)` | `Move[]` | 打ち歩詰め除外を含む完全合法手生成 |
| `applyMoveOnClone(state, move, side)` | `void` | 盤面・持ち駒への着手適用 |
| `computeAttackMap(b, side)` | `AttackCell[][]` | 81マス利きマップ算出 |
| `evaluateCaptureSEE(b, move, side)` | `number` | 静的交換評価（SEE） |
| `isSquareDangerousAfterMove(b, h, side, move)` | `boolean` | 移動先危険マス判定 |
| `evaluatePosition(b, h, moveCount, lvConfig)` | `number` | 3要素評価関数（後手有利が正） |
| `findForcedMate(b, h, side, maxPly)` | `Move\|null` | 1〜5手即詰みソルバー |
| `chooseAIMove(b, h, level, moveCount)` | `Move\|null` | 危機察知型定跡＋即詰み＋反復深化AI着手決定 |
| `getBestHintMoveForPlayer(b, h, moveCount, isPuzzle)` | `HintBundle\|null` | 二択指南（本命・次善手・予想応手・理由・危険警告） |
| `checkPlayerBlunderRisk(b, h)` | `BlunderRisk[]` | 見落としセーフティ（大駒・金銀のタダ取られ検出） |
| `formatMoveNotation(b, move, side)` | `string` | 棋譜表記（例：`▲７六歩(7七)`, `△５二金打`） |
| `scanCollectionsForSide(b, h, side, context)` | `TrophyDef[]` | 戦法・囲い・手筋のリアルタイム成立判定（`context`: `{ moveCount, lastPlayerMoveObj, playerOuteCount, alreadyTriggeredSet }`） |

#### ③ `js/ai-worker.js`（Web Worker 契約）
- `importScripts('data.js', 'engine.js');` を先頭で読み込み。
- **受信メッセージ (`onmessage`)**:
  - `{ reqId, type: 'CHOOSE_MOVE', board, hands, level, moveCount }`
  - `{ reqId, type: 'COMPUTE_HINT', board, hands, moveCount, isPuzzle }`
- **送信メッセージ (`postMessage`)**:
  - `{ reqId, type: 'CHOOSE_MOVE_RESULT', move }`
  - `{ reqId, type: 'HINT_RESULT', hintBundle }`
  - エラー時：`{ reqId, type: 'ERROR', message }`
- **フォールバック契約**：`main.js` は `new Worker('js/ai-worker.js')` が環境制約（`file://` 直開き等）で失敗した場合、自動的にメインスレッドの `SHOGI_ENGINE` 呼び出し（`requestAnimationFrame` + `setTimeout(50)`）へフォールバックすること。

#### ④ `js/audio.js` → `window.SHOGI_AUDIO`
| 関数シグネチャ | 役割 |
| :--- | :--- |
| `init()` | ユーザー操作時に `AudioContext` を安全に起動・`resume()` |
| `playBgm(trackId)` | BGM再生＆クロスフェード（`'normal'`, `'tense'`, `'boss'`, `'victory'`, `'none'`） |
| `setBgmVolume(v)` / `setSeVolume(v)` | 音量設定（`0.0`〜`1.0`、`localStorage` 自動保存） |
| `toggleMute()` | 全体ミュート切替（戻り値：`boolean`） |
| `getSettings()` | `{ bgmVolume, seVolume, muted, currentTrack }` を返す |
| `playKomaPickup()` | 駒選択時の乾いた木音 |
| `playKomaSound(intensity)` | 駒着地音（`'normal'` / `'capture'` / `'strong'` / `'check'` の4段階ダイナミクス） |
| `playCheckSound()` | 王手時のSPC700風緊張エコー音 |
| `playPromoteSound()` | 成り変身時の和風クリスタル音 |
| `playCutinSound(isNewUnlock)` | 戦法・囲いカットイン＋新コレクション解放音 |
| `playMedalSound(rarity)` | メダル獲得時のレアリティ別ファンファーレ（`bronze`〜`legend`） |
| `playFanfareSound()` | 対局勝利・詰将棋クリア時のSFCブラス＆ベル凱旋音 |
| `playDefeatSound()` | 敗北・投了時の哀愁ジングル |
| `playUiSound(kind)` | UI操作音（`'click'`, `'cancel'`, `'undo'`, `'hint'`, `'warn'`, `'page'`） |

#### ⑤ `js/vfx.js` → `window.SHOGI_VFX`
| 関数シグネチャ | 役割 |
| :--- | :--- |
| `init(canvasEl)` | 60fps `requestAnimationFrame` ループ開始・リサイズ追従 |
| `setAmbientTheme(stageId)` | ステージに応じた環境パーティクル（`normal`: 陽だまりの微塵、`dan`: 舞う桜/金粉、`boss`: 紅蓮と蒼雷の火の粉） |
| `emitKomaImpact(screenX, screenY, intensity)` | 駒着地時の衝撃波リング＆木屑/光粒パーティクル |
| `emitPromoteBurst(screenX, screenY, isMajor)` | 成り時の黄金/朱色の放射閃光＆龍馬オーラ波動 |
| `emitCheckFlash(kingScreenX, kingScreenY)` | 王手時の墨筆一閃＋雷光フラッシュ |
| `emitMedalBurst(rarity)` | メダル獲得時の金箔＆ホログラム紙吹雪 |
| `showStamp(text, colorType)` | 終局時の朱印演出（`'勝利'`, `'詰み'`, `'敗北'`, `'投了'`） |
| `showCutin(item, isNew, isAI)` | 戦法・囲い・手筋カットイン（和紙帯＋金箔/蒼炎＋新規メダルバッジ） |

---

## 3. マスターデータ仕様（`js/data.js` 向け）

1. **既存データの100%継承**：
   - `legacy_gas/data.html` に定義されている `AI_LEVELS`（全30段階）、`AI_OPENING_BOOKS`（全10戦型）、`PIECE_DEFS`（全14駒種）、`PIECE_PST`（全14駒種）、`TSUME_PUZZLES`（全10問）、`TROPHY_CATALOG`（全320種：居飛車50・振飛車50・囲い60・手筋60・道場勲章100）を1件も欠かさず完全継承する。
2. **30段階AIへのビジュアル属性追加**：
   各 `AI_LEVELS[lv]` に以下を追加する：
   - `stageId`: Lv.1〜15 → `'normal'`、Lv.16〜24 → `'dan'`、Lv.25〜30 → `'boss'`
   - `portraitIdx`: `portraits_sheet.png` の8枠（0〜7）への割り当て
     - `0`（入門動物・ひよこ/うさぎ系）: Lv.1〜5
     - `1`（初級動物・きつね/しばいぬ/ふくろう系）: Lv.6〜10
     - `2`（中級猛獣・おおかみ/ひぐま/イヌワシ系）: Lv.11〜15
     - `3`（有段・黒ひょう/猛虎/獅子/剣豪系）: Lv.16〜19
     - `4`（天狗・武者・麒麟・鳳凰系）: Lv.20〜23
     - `5`（四神・白虎/青龍/朱雀/玄武）: Lv.24〜27
     - `6`（最高峰・修羅王/竜王神/将棋鬼神）: Lv.28〜30
     - `7`（道場師範・詰将棋＆指南担当）: 詰将棋・指南表示用
   - `auraColor`: 階層ごとの額縁・オーラ発光色（入門:`#88e070`、初級:`#58c4ff`、中級:`#ffae42`、有段:`#c084fc`、四神:`#ff5252`、鬼神:`#ffd700`）
3. **新デザイン・メダル＆トロフィー体系（`MEDAL_TIERS`）**：
   - 全320種の `rarity` に対応し、メダルポイントと豪華デザインを定義する：
     - `bronze`: 名称 `銅メダル`、ポイント `1`、スプライト枠 `0`、色 `#cd7f32`
     - `silver`: 名称 `銀メダル`、ポイント `3`、スプライト枠 `1`、色 `#d8e2ec`
     - `gold`: 名称 `金メダル`、ポイント `5`、スプライト枠 `2`、色 `#ffd700`
     - `legend`: 名称 `極・王冠メダル`、ポイント `10`、スプライト枠 `3`、色 `#ff7ae5`
   - カテゴリ紋章（`IBISHA`: 枠4, `FURIBISHA`: 枠5, `KAKOI`: 枠6, `TESUJI`: 枠7, `RECORD`: レアリティメダル枠を使用）を図鑑カードおよびカットインに表示する。
   - **メダルコレクター称号**：獲得メダル数（およびポイント）に応じてヘッダー・図鑑に豪華なメダルカウンター（例：`🥉12 🥈8 🥇5 👑2`）を表示する。

---

## 4. コアロジック・AI・セーブデータ仕様（`js/engine.js` & `js/main.js`）

### 4.1 クリーンアップ＆AI思考のWeb Worker化
- `legacy_gas/logic.html` の重複定義（前半787〜1130行と後半1131〜1609行の重複）を統合し、後半ブロックの高精度版（利きマップ・SEE・置換表・1〜5手詰み・タイムアウト汚染防止反復深化）のみを `js/engine.js` として単一化する。
- AI思考（`chooseAIMove`）および指南探索（`getBestHintMoveForPlayer`）は `js/ai-worker.js` で非同期実行し、思考中も60fps Canvas VFX・BGMクロスフェード・思考中オーラ演出が一切停止しないようにする。
- **盤面操作のロック管理**：AI思考中や成りモーダル表示中は盤面クリックを安全にブロックし、二重着手や状態不整合を防止する。

### 4.2 追加機能仕様
1. **棋譜履歴パネル（`#kifuList`）**：
   - 右カラム（持ち駒の下）に漆塗り和紙調の棋譜パネルを配置。
   - 毎手 `formatMoveNotation()` でフォーマットした指し手（例：`1. ▲７六歩(7七)`、`2. △３四歩(3三)`）をリスト追加し、最新手へ自動スクロール。
   - 各手をクリックすると、その時点の着手マスを盤面上に一時ハイライトし、手数と指し手をトースト表示する。
2. **投了ボタン（`#btnResign`）**：
   - 対局中（詰将棋以外）に押下可能。押下時はブラウザ標準 `confirm()` を使わず、**漆塗りカスタム確認モーダル**（「本当に投了しますか？」）を表示し、確定すると `handleGameFinish("GOTE", true)` を実行（敗北ジングル＋「投了」朱印演出）。
3. **セーブデータ（`localStorage` ＋ JSON書き出し／読み込み）**：
   - 保存キーは既存の `SHOGI_DOJO_STATE_V2` を継承（旧GAS版と同一ブラウザならデータもそのまま引き継げる）。
   - ユーザー管理モーダル内に以下を追加：
     - **📤 セーブデータ書き出し（JSON）**：`appData` を `shogi_dojo_backup_YYYYMMDD.json` としてダウンロード。
     - **📥 セーブデータ読み込み（JSON）**：ファイル選択（`<input type="file" accept=".json">`）で読み込み、スキーマ検証（`users` 配列の存在チェック）＋30段階マイグレーション後に適用し、トースト通知で完了を知らせる。
4. **`alert()` / `confirm()` の完全撤廃**：
   - すべての通知は画面右上の漆塗りトースト（`showToast(msg, type)`）へ、すべての確認（ユーザー削除・投了・データ上書き等）はカスタム確認モーダル（`showConfirmModal(title, message, onConfirm)`）へ統一する。

---

## 5. PS1クラス擬似3Dビジュアル・UI・Nano Bananaアート仕様

### 5.1 Nano Banana 3（`image-artist`）生成アセット一覧（全7枚・`NO TEXT` 厳守）

統一アートディレクション：
- **画風**：PS1時代の重厚なプリレンダリング3D背景・木工質感と、子どもから大人まで親しみやすい温かみのある和風イラスト（色彩豊か・丁寧な陰影・和紙と漆の調和）。
- **絶対禁止**：画像内に文字・漢字・アルファベット・数字を一切含めない（`NO TEXT, no letters, no watermark`）。

| ファイル名（`assets/images/`） | 比率 | 用途・プロンプト指針 |
| :--- | :--- | :--- |
| `bg_dojo_normal.png` | 16:9 | 温かみのある木造の将棋道場。畳敷き、障子越しの柔らかな午後の陽光、縁側の緑、和風の静穏な雰囲気。中央は盤面を置くためやや落ち着いた暗めの畳・床面。NO TEXT |
| `bg_dojo_dan.png` | 16:9 | 厳粛で格式高い名人の間（高級和室）。床の間、掛け軸（絵のみ・文字なし）、行灯の暖かいオレンジ色の光、重厚な杉の柱と畳。NO TEXT |
| `bg_dojo_boss.png` | 16:9 | 荘厳な「将棋鬼神の霊殿」。金屏風、暗い紫紺の空に漂う金粉と紅蓮・蒼雷のオーラ、威厳ある幻想的和室ステージ。NO TEXT |
| `tex_kaya_board.png` | 1:1 | 最高級・本榧（ほんかや）将棋盤のシームレスな柾目（まさめ）木目テクスチャ。黄金色を帯びた温かな蜂蜜色、繊細な縦の年輪、自然な光沢。枠線・格子線なし。NO TEXT |
| `tex_tsuge_piece.png` | 1:1 | 御蔵島黄楊（つげ）の駒用シームレス木目テクスチャ。上品な淡いクリーム黄金色、きめ細かい木肌、微細な木目。文字なし。NO TEXT |
| `portraits_sheet.png` | 1:1 | **4列×2行（計8枠）均等グリッド**の和風キャラクターポートレート集（各枠独立・親しみやすい和風イラスト調・背景付き）：(1)元気なひよこ＆小動物の将棋見習い、(2)凛々しい柴犬＆狐の和服剣士、(3)力強い狼＆熊の和装道場生、(4)精悍な黒豹＆猛虎の和服有段者、(5)神秘的な大天狗＆鳳凰の達人、(6)威厳ある四神（青龍・白虎・朱雀・玄武モチーフ）の守護神、(7)圧倒的風格の「将棋鬼神」（黄金の冠と和装・親しみつつも威厳あるラスボス）、(8)優しい笑顔の白髭「将棋道場師範」（羽織袴）。NO TEXT |
| `medals_sheet.png` | 1:1 | **4列×2行（計8枠）均等グリッド**の豪華立体トロフィー＆メダル集（黒背景・金属光沢・PS1プリレンダリング3D調）：(1)重厚な銅メダル（和柄月桂樹）、(2)輝く銀メダル（桜と銀装飾）、(3)豪華な金メダル（金箔と宝石）、(4)伝説の極・王冠トロフィーメダル（虹色クリスタルと黄金龍装飾）、(5)居飛車の双剣紋章、(6)振り飛車の疾風扇子紋章、(7)囲いの黄金城郭紋章、(8)手筋の雷光勾玉紋章。NO TEXT |

※`vfx-ui-artist` は、`portraits_sheet.png` および `medals_sheet.png` を CSS `background-size: 400% 200%`＋`background-position` で1枠ずつ精密に切り出して表示すること。

### 5.2 PS1クラス擬似3D盤面＆立体駒仕様（`css/style.css` & `js/main.js`）
- **擬似3Dステージ**：
  - `.board-3d-viewport` に `perspective: 1150px;` を設定。
  - `.board-wrapper` に `transform: rotateX(13deg); transform-style: preserve-3d;` を適用（モバイル幅 `<=760px` や大盤面モード時は `rotateX(7deg)` へ自動調整して視認性とタップ精度を両立）。
  - 盤面表面には `assets/images/tex_kaya_board.png` を敷き、その上から斜め光沢のスペキュラ層（`linear-gradient(125deg, rgba(255,250,220,0.22) 0%, transparent 42%, rgba(0,0,0,0.16) 100%)`）を重ねる。
  - 盤面手前側（下辺）に高さ `22px` の木口厚み（`::after` 等による3D側面）と、畳に落ちる深いソフトシャドウ（`box-shadow: 0 32px 55px rgba(0,0,0,0.88)`）を配置。
- **御蔵島黄楊の盛上駒**：
  - 駒表面には `assets/images/tex_tsuge_piece.png` を適用し、階級別3段階サイズ（大：玉王飛角龍馬、中：金銀桂香成金類、小：歩と金）を維持。
  - 漢字1文字をJIS標準明朝体（`"Noto Serif JP", "Yu Mincho", "Hiragino Mincho ProN", serif`）で中央配置し、漆の盛り上げ立体陰影を付与。成り駒は朱漆の赤。
  - **駒モーション（PS1級の手触り）**：
    - 選択中の駒：`transform: translateY(-9px) scale(1.07);`＋影を濃く広く離す。
    - 移動アニメーション：直前の着手（`lastMoveTransition`）を記録し、描画直後に移動元座標から移動先座標へ滑らかに飛来・着地するWeb Animations API / CSSアニメーションを適用（約 `180ms`）。着地と同時に `SHOGI_VFX.emitKomaImpact()` を発火。
    - 成り演出：成った瞬間の駒に `3Dフリップアニメーション（rotateY 0→360deg + スケール脈動）` を適用し、`SHOGI_VFX.emitPromoteBurst()` を発火。
- **対戦相手ポートレート枠**：
  - 左カラム上部に、漆塗りと金装飾の額縁に入った対戦相手ポートレート（`portraits_sheet.png` 切り出し＋階層オーラ発光＋レベル/段位バッジ）と、SFC/PS1風の吹き出しセリフ枠を一体配置。

### 5.3 新デザイン・大コレクション図鑑＆メダル獲得システムUI
- **ヘッダー＆図鑑トップのメダルバー**：
  - 獲得メダル内訳（`🥉 銅 / 🥈 銀 / 🥇 金 / 👑 極` の獲得数と総合メダルポイント）を常時確認可能。
- **漆塗りショーケース図鑑（全320種）**：
  - 各スロットに `medals_sheet.png` の立体メダル＆トロフィーを表示。
  - 獲得済みスロットはレアリティ別に金属フレームが輝き、`gold` / `legend` には斜めに光が走るホログラムシマーアニメーションを付与。
  - 未獲得スロットはダークシルエット＋錠前表示だが、タップすると詳細モーダルで「お手本ナビ開始！」や獲得条件を確認可能。
- **新規メダル獲得演出**：
  - 対局中に新戦法・囲い・手筋を達成した際は、カットイン上部に立体メダル＋`✨ NEW MEDAL GET! ✨` バッジが輝き、`SHOGI_VFX.emitMedalBurst()` と `SHOGI_AUDIO.playMedalSound()` を同時再生。
  - 勝利モーダルでは「メダル授与式」セクションを設け、今回の対局で獲得した新メダル一覧を順番に光りながら表示する。

---

## 6. サウンド刷新仕様（SFC / SPC700 レベル）

### 6.1 `bgm-composer`（Lyria 3.5）生成BGM一覧（全4曲・`assets/audio/`）
| ファイル名 | 再生シーン | 楽曲ディレクション（SFC / SPC700風） |
| :--- | :--- | :--- |
| `bgm_normal.mp3` | 通常対局（Lv.1〜15 序盤・中盤）、詰将棋 | 温かみがあり親しみやすいSFC和風道場BGM。箏（こと）・柔らかな木琴・尺八・軽やかな和太鼓のループ。SPC700風の心地よいリバーブと明るい和声。 |
| `bgm_tense.mp3` | 終盤戦（手数50手以降または大駒成り後・王手発生時） | 緊迫感が高まるSFC和風バトルBGM。疾走する三味線・力強い和太鼓・鋭い笛とストリングスによる白熱のループ。 |
| `bgm_boss.mp3` | 強敵・高段戦（Lv.16〜30 有段・四神・将棋鬼神） | シリアスで荘厳・重厚なSFC名作RPGボス戦風の和風決戦BGM。重低音太鼓・荘厳な尺八と和風オーケストラ・緊張感ある旋律。 |
| `bgm_victory.mp3` | 勝利・昇段モーダル、大コレクション図鑑閲覧時 | 達成感と温かい余韻のあるSFC和風凱旋・道場テーマ。雅な箏と柔らかなブラス・ベルが響く穏やかなループ。 |

※BGM自動切替ルール：
- Lv.16以上の対局開始時は `boss`、Lv.1〜15および詰将棋開始時は `normal`。
- 対局中に王手がかかる、または終盤（`moveCount >= 45` かつ形勢差±500以上）に突入すると `tense` へ滑らかにクロスフェード（Lv.25〜30の鬼神戦は `boss` の荘厳さを維持しつつ、王手時はSEとVFXで盛り上げる）。
- 勝利モーダル表示時または図鑑モーダル閲覧中は `victory` へ切替。
- ブラウザの自動再生ポリシーを遵守し、初回クリック/タップ後にフェードイン再生開始。万が一音声ファイルが未ロード・再生不可でも例外を出さず安全に継続すること。

### 6.2 SPC700風 Web Audio 効果音エンジン（`js/audio.js`）
- **共通SPC700エコーバス**：`masterSeGain` の出力に、温かみのある `BiquadFilter(lowpass, 7200Hz)` とステレオ・ショートディレイ（`78ms` フィードバック `0.28`）を並列ミックスし、和室とSFC音源の空気感を再現。
- **駒音4段階**：`normal`（軽快な黄楊スナップ＋中低音胴鳴り）、`capture`（打撃圧＋高域クリック強化）、`strong`（大駒成り等の重厚な五寸盤胴鳴り）、`check`（強打＋王手緊張和音）。
- **全UI・イベントSE**：クリック、キャンセル、待った、指南ひらめき、警告、成り変身、メダル獲得（レアリティ別アルペジオ）、勝利ファンファーレ、敗北ジングルをすべてWeb Audioで高品位に合成。

---

## 7. QA受け入れ基準（`qa-browser-tester` 向け）

1. **起動・コンソールエラーゼロ**：
   - ローカルHTTPサーバー経由で `index.html` を開き、初回ロードおよび対局操作を通じて `console.error` / `uncaught exception` / 404アセットエラーが **0件** であること。
2. **GAS依存ゼロ＆静的動作**：
   - `<?!= include` や `google.script.run` が本番ファイル内に一切残っていないこと。
3. **既存機能の完全動作確認**：
   - 勝ち抜きモード（Lv.1〜30選択・表示）、フリー対局（平手・ハンデ）、詰将棋パズル（全10問切替・王手ガイド・ヒント表示・クリア）がすべて正常動作すること。
   - 駒の移動・二歩防止・成り選択モーダル・王手警告・待った・大盤面切替・方向印ON/OFF・あぶないマス警告ON/OFFが正常動作すること。
   - 「💡指南」で本命・次善手・予想応手が表示され、盤面ハイライトが機能すること。
   - 「🏆大図鑑」で全320種が表示され、カテゴリフィルタ・検索・獲得済フィルタ・詳細モーダル・「🎯お手本ナビ開始」が正常動作すること。
4. **刷新要素＆追加機能の動作確認**：
   - 擬似3D盤面・本榧/黄楊テクスチャ・和室背景・キャラクターポートレート・新メダル図鑑が崩れず美しく表示されること（PC幅およびモバイル幅）。
   - Canvas VFX（駒着地・王手・カットイン・朱印）が60fpsで動作し、盤面クリックを妨害しないこと（`pointer-events: none`）。
   - BGM/SE音量スライダー＆ミュートが動作し、エラーなく音声再生・切替ができること。
   - 棋譜履歴パネルに指し手が追記され、投了ボタンでカスタム確認モーダルが開き終局できること。
   - ユーザー管理画面でユーザー追加・切替・JSON書き出し/読み込みが動作し、`alert()` / `confirm()` が一切使われていないこと。
   - Web Worker（またはフォールバック）経由でAIが正常に応手し、画面がフリーズしないこと。
