/* =========================================================
   極・木製将棋道場 - メインコントローラ (js/main.js)
   - 全320種コレクション＆新メダルシステム / 30段階AI（Web Worker非同期＋フォールバック）
   - PS1クラス擬似3D駒モーション＆VFX / SFC風4曲BGM自動切替＆音量制御
   - 棋譜履歴・投了・セーブデータJSON書き出し/読み込み・漆塗りカスタムモーダル＆トースト
   - alert() / confirm() 完全撤廃
   ========================================================= */
(function (window, document) {
  'use strict';

  /* =========================================================
     1. 依存モジュール・定数参照
     ========================================================= */
  const DATA = window.SHOGI_DATA || {};
  const ENGINE = window.SHOGI_ENGINE || {};
  const AUDIO = window.SHOGI_AUDIO || null;
  const VFX = window.SHOGI_VFX || null;

  const AI_LEVELS = DATA.AI_LEVELS || window.AI_LEVELS || {};
  const PIECE_DEFS = DATA.PIECE_DEFS || window.PIECE_DEFS || {};
  const TSUME_PUZZLES = DATA.TSUME_PUZZLES || window.TSUME_PUZZLES || [];
  const TROPHY_CATALOG = DATA.TROPHY_CATALOG || window.TROPHY_CATALOG || [];
  const TROPHY_BY_ID = DATA.TROPHY_BY_ID || {};
  const MEDAL_TIERS = DATA.MEDAL_TIERS || {};
  const MEDAL_SPRITES = DATA.MEDAL_SPRITES || [];
  const CATEGORY_EMBLEMS = DATA.CATEGORY_EMBLEMS || {};
  const MEDAL_COLLECTOR_RANKS = DATA.MEDAL_COLLECTOR_RANKS || [];
  const DOJO_STAGES = DATA.DOJO_STAGES || {};
  const PORTRAIT_SPRITES = DATA.PORTRAIT_SPRITES || [];
  const AVATAR_OPTIONS = DATA.AVATAR_OPTIONS || window.AVATAR_OPTIONS || ['🐣', '🐰', '🦊', '🦁', '🐼', '🐯', '🐉', '👑'];
  const BGM_RULES = DATA.BGM_RULES || {
    bossMinLevel: 16,
    bossKeepMinLevel: 25,
    tenseMoveThreshold: 45,
    tenseEvalThreshold: 500,
    crossfadeMs: 900
  };
  const ASSET_PATHS = DATA.ASSET_PATHS || { images: {}, audio: {} };
  const STORAGE_KEYS = DATA.STORAGE_KEYS || {
    SAVE_DATA: 'SHOGI_DOJO_STATE_V2',
    LEGACY_SAVE_DATA: 'SHOGI_DOJO_STATE',
    AUDIO_SETTINGS: 'SHOGI_DOJO_AUDIO_V1'
  };

  /* =========================================================
     2. アプリケーション状態変数
     ========================================================= */
  let appData = {
    currentUserId: 'u_default',
    users: [createDefaultUser('u_default', 'たろう', '🐣')]
  };

  let board = [];
  let hands = { SENTE: {}, GOTE: {} };
  let turn = 'SENTE';
  let selected = null;
  let validMoves = [];
  let lastMove = null;
  let historyStack = [];
  let kifuEntries = [];
  let highlightedKifuCell = null;
  let kifuHighlightTimer = null;

  let moveCount = 0;
  let gameOver = false;
  let isAiThinking = false;
  let isHintComputing = false;
  let gameSessionId = 0;

  // 対局統計・勲章判定用フラグ
  let usedUndoInGame = false;
  let usedPromoteInGame = false;
  let usedDropInGame = false;
  let lostPlayerPieceCount = 0;
  let lostMajorPiece = false;
  let playerOuteCount = 0;
  let lastPlayerMoveObj = null;
  let naviCompletedInMatch = false;

  // コレクション・演出・指南・セーフティ状態
  let matchTriggeredIds = new Set();
  let aiTriggeredIds = new Set();
  let newlyUnlockedInMatch = [];
  let cutinQueue = [];
  let cutinPlaying = false;

  let currentHintMove = null;
  let currentSecondHintMove = null;
  let currentExpectedReply = null;
  let currentBlunderRisks = [];
  let lastEvalAdvantageState = 'EVEN';
  let latestSenteAdv = 0;

  let pendingPromotionMove = null;
  let pendingMoveAnim = null;
  let pendingHandPop = null;

  // UI状態
  let selectedNewAvatar = '🦁';
  let currentCollectionFilter = 'ALL';
  let activeFormationNaviId = null;
  let audioUnlocked = false;
  let confirmCallback = null;

  // Web Worker 管理
  let aiWorker = null;
  let workerAvailable = false;
  let workerReqSeq = 1;
  const pendingWorkerRequests = new Map();

  /* =========================================================
     3. 安全ヘルパー＆Moveオブジェクト互換関数
     ========================================================= */
  function isDropMove(move) {
    return Boolean(move && (move.isDrop === true || move.from === 'hand'));
  }

  function getDropPieceType(move) {
    if (!move) return null;
    return move.dropType || move.type || null;
  }

  function getMaxAiLevel() {
    const keys = Object.keys(AI_LEVELS).map(k => parseInt(k, 10)).filter(n => !isNaN(n));
    return keys.length > 0 ? Math.max.apply(null, keys) : 30;
  }

  function getTrophyById(id) {
    if (TROPHY_BY_ID && TROPHY_BY_ID[id]) return TROPHY_BY_ID[id];
    return TROPHY_CATALOG.find(t => t.id === id) || null;
  }

  function escapeHtml(str) {
    return String(str == null ? '' : str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function getRarityLabel(rarity) {
    const map = {
      bronze: 'BRONZE',
      silver: 'SILVER',
      gold: 'GOLD',
      legend: 'LEGEND'
    };
    return map[rarity] || 'BRONZE';
  }

  function getMedalSpriteBgPos(spriteIdx) {
    const sp = MEDAL_SPRITES[spriteIdx];
    if (sp && sp.bgPos) return sp.bgPos;
    const col = spriteIdx % 4;
    const row = Math.floor(spriteIdx / 4);
    const xPct = (col / 3) * 100;
    const yPct = row * 100;
    return `${xPct.toFixed(4)}% ${yPct}%`;
  }

  function getPortraitSpriteInfo(idx) {
    if (PORTRAIT_SPRITES[idx]) return PORTRAIT_SPRITES[idx];
    return PORTRAIT_SPRITES[0] || {
      idx: 0,
      bgPos: '0% 0%',
      sheet: ASSET_PATHS.images.portraitsSheet || 'assets/images/portraits_sheet.png',
      auraColor: '#88e070',
      frameStyle: 'wood'
    };
  }

  function formatMoveLabelSafe(b, move, side) {
    const s = side || 'SENTE';
    if (!move) return 'なし';
    if (typeof ENGINE.formatMoveNotation === 'function') {
      return ENGINE.formatMoveNotation(b, move, s);
    }
    const zenkakuSuji = ['', '１', '２', '３', '４', '５', '６', '７', '８', '９'];
    const kanjiDan = ['', '一', '二', '三', '四', '五', '六', '七', '八', '九'];
    const mark = s === 'SENTE' ? '▲' : '△';
    const suji = 9 - move.toX;
    const dan = move.toY + 1;
    if (isDropMove(move)) {
      const dt = getDropPieceType(move);
      const pName = PIECE_DEFS[dt] ? PIECE_DEFS[dt].kanji : dt;
      return `${mark}${zenkakuSuji[suji]}${kanjiDan[dan]}${pName}打`;
    }
    const srcPiece = b && b[move.fromY] ? b[move.fromY][move.fromX] : null;
    const pName = srcPiece
      ? (srcPiece.type === 'OU' ? (s === 'SENTE' ? '玉' : '王') : (PIECE_DEFS[srcPiece.type] ? PIECE_DEFS[srcPiece.type].kanji : srcPiece.type))
      : '駒';
    const fromSuji = 9 - move.fromX;
    const fromDan = move.fromY + 1;
    const promStr = move.promote ? '成' : '';
    return `${mark}${zenkakuSuji[suji]}${kanjiDan[dan]}${pName}${promStr}(${fromSuji}${kanjiDan[fromDan]})`;
  }

  function computeMedalSummarySafe(unlockedIds) {
    if (typeof ENGINE.computeMedalSummary === 'function') {
      return ENGINE.computeMedalSummary(unlockedIds || []);
    }
    const ids = Array.isArray(unlockedIds) ? unlockedIds : [];
    const counts = { bronze: 0, silver: 0, gold: 0, legend: 0 };
    let totalPoints = 0;
    ids.forEach(id => {
      const item = getTrophyById(id);
      if (!item) return;
      const r = item.rarity || 'bronze';
      if (counts[r] !== undefined) counts[r]++;
      const tier = MEDAL_TIERS[r];
      totalPoints += tier ? tier.points : (item.medalPoints || 1);
    });
    let collectorRank = MEDAL_COLLECTOR_RANKS[0] || { minPoints: 0, title: '入門コレクター', icon: '🥉' };
    for (let i = 0; i < MEDAL_COLLECTOR_RANKS.length; i++) {
      if (totalPoints >= MEDAL_COLLECTOR_RANKS[i].minPoints) {
        collectorRank = MEDAL_COLLECTOR_RANKS[i];
      }
    }
    return {
      totalUnlocked: ids.length,
      totalCatalog: TROPHY_CATALOG.length,
      counts,
      totalPoints,
      collectorRank
    };
  }

  function computeRankTitleSafe(user) {
    if (typeof ENGINE.computeRankTitle === 'function') {
      return ENGINE.computeRankTitle(user);
    }
    const lv = user.LadderCleared || 0;
    const w = user.totalWins || 0;
    if (lv >= 30) return '五段（将棋鬼神）';
    if (lv >= 28) return '五段';
    if (lv >= 26) return '四段上位';
    if (lv >= 24) return '四段';
    if (lv >= 22) return '三段上位';
    if (lv >= 20) return '三段';
    if (lv >= 18) return '二段上位';
    if (lv >= 16) return '二段';
    if (lv >= 14) return '初段';
    if (lv >= 12 || w >= 25) return '1級';
    if (lv >= 10 || w >= 18) return '2級';
    if (lv >= 8 || w >= 12) return '3級';
    if (lv >= 6 || w >= 8) return '5級';
    if (lv >= 4 || w >= 4) return '7級';
    if (lv >= 2 || w >= 2) return '10級';
    if (lv >= 1 || w >= 1) return '12級';
    return 'みならい';
  }

  function safeAudio(methodName) {
    if (!AUDIO || typeof AUDIO[methodName] !== 'function') return undefined;
    try {
      const args = Array.prototype.slice.call(arguments, 1);
      return AUDIO[methodName].apply(AUDIO, args);
    } catch (e) {
      return undefined;
    }
  }

  function safeVfx(methodName) {
    if (!VFX || typeof VFX[methodName] !== 'function') return undefined;
    try {
      const args = Array.prototype.slice.call(arguments, 1);
      return VFX[methodName].apply(VFX, args);
    } catch (e) {
      return undefined;
    }
  }

  function getCellCenterScreenCoords(x, y) {
    const boardEl = document.getElementById('shogiBoard');
    if (!boardEl) return { x: window.innerWidth / 2, y: window.innerHeight / 2 };
    const idx = y * 9 + x;
    const cellEl = boardEl.children[idx];
    if (!cellEl) {
      const rect = boardEl.getBoundingClientRect();
      return {
        x: rect.left + ((x + 0.5) / 9) * rect.width,
        y: rect.top + ((y + 0.5) / 9) * rect.height
      };
    }
    const r = cellEl.getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
  }

  /* =========================================================
     4. 漆塗りトースト通知＆カスタム確認モーダル（alert/confirm完全撤廃）
     ========================================================= */
  function showToast(message, type) {
    const kind = type || 'info';
    let container = document.getElementById('toastContainer');
    if (!container) {
      container = document.createElement('div');
      container.id = 'toastContainer';
      container.className = 'toast-container';
      document.body.appendChild(container);
    }

    const icons = {
      info: '🏮',
      success: '✨',
      warn: '⚠️',
      error: '❌',
      medal: '🏅'
    };

    const toast = document.createElement('div');
    toast.className = `dojo-toast toast-${kind}`;
    toast.innerHTML = `<span class="toast-icon">${icons[kind] || '🏮'}</span><span class="toast-msg">${escapeHtml(message)}</span>`;
    container.appendChild(toast);

    requestAnimationFrame(() => {
      toast.classList.add('show');
    });

    setTimeout(() => {
      toast.classList.remove('show');
      toast.classList.add('hide');
      setTimeout(() => {
        if (toast.parentNode) toast.parentNode.removeChild(toast);
      }, 360);
    }, 3400);
  }

  function showConfirmModal(title, message, onConfirm, okLabel, cancelLabel) {
    const modal = document.getElementById('confirmModal');
    const titleEl = document.getElementById('confirmModalTitle');
    const msgEl = document.getElementById('confirmModalMessage');
    const okBtn = document.getElementById('confirmModalOk');
    const cancelBtn = document.getElementById('confirmModalCancel');

    if (!modal || !okBtn || !cancelBtn) {
      if (typeof onConfirm === 'function') onConfirm();
      return;
    }

    if (titleEl) titleEl.textContent = title || '確認';
    if (msgEl) msgEl.textContent = message || '';
    okBtn.textContent = okLabel || '実行する';
    cancelBtn.textContent = cancelLabel || 'キャンセル';

    confirmCallback = typeof onConfirm === 'function' ? onConfirm : null;
    modal.classList.add('active');
    safeAudio('playUiSound', 'warn');
  }

  function bindConfirmModalEvents() {
    const okBtn = document.getElementById('confirmModalOk');
    const cancelBtn = document.getElementById('confirmModalCancel');
    if (okBtn) {
      okBtn.onclick = function () {
        const cb = confirmCallback;
        confirmCallback = null;
        closeModal('confirmModal');
        safeAudio('playUiSound', 'click');
        if (typeof cb === 'function') cb();
      };
    }
    if (cancelBtn) {
      cancelBtn.onclick = function () {
        confirmCallback = null;
        closeModal('confirmModal');
        safeAudio('playUiSound', 'cancel');
      };
    }
  }

  /* =========================================================
     5. Web Worker 初期化＆非同期AI・指南呼び出し（自動フォールバック付）
     ========================================================= */
  function initAiWorker() {
    if (typeof window.Worker !== 'function') {
      workerAvailable = false;
      return;
    }
    try {
      const worker = new Worker('js/ai-worker.js');
      worker.onmessage = function (ev) {
        const msg = ev.data;
        if (!msg || msg.reqId == null) return;
        const entry = pendingWorkerRequests.get(msg.reqId);
        if (!entry) return;
        pendingWorkerRequests.delete(msg.reqId);
        if (msg.type === 'ERROR') {
          entry.reject(new Error(msg.message || 'Worker error'));
        } else {
          entry.resolve(msg);
        }
      };
      worker.onerror = function () {
        // file:// 制約等でWorkerスクリプト読込に失敗した場合は自動でメインスレッドへ切替
        workerAvailable = false;
        aiWorker = null;
        pendingWorkerRequests.forEach(entry => {
          entry.reject(new Error('WORKER_FALLBACK'));
        });
        pendingWorkerRequests.clear();
      };
      aiWorker = worker;
      workerAvailable = true;
    } catch (e) {
      workerAvailable = false;
      aiWorker = null;
    }
  }

  function postWorkerRequest(payload) {
    return new Promise((resolve, reject) => {
      if (!workerAvailable || !aiWorker) {
        reject(new Error('WORKER_UNAVAILABLE'));
        return;
      }
      const reqId = workerReqSeq++;
      pendingWorkerRequests.set(reqId, { resolve, reject });
      try {
        aiWorker.postMessage(Object.assign({ reqId }, payload));
      } catch (err) {
        pendingWorkerRequests.delete(reqId);
        workerAvailable = false;
        reject(err);
      }
    });
  }

  function requestAiMoveAsync(b, h, level, mCount) {
    const cloned = ENGINE.cloneState(b, h);
    if (workerAvailable && aiWorker) {
      return postWorkerRequest({
        type: 'CHOOSE_MOVE',
        board: cloned.b,
        hands: cloned.h,
        level: level,
        moveCount: mCount
      }).then(res => res.move || null).catch(() => {
        return runMainThreadAiMove(cloned.b, cloned.h, level, mCount);
      });
    }
    return runMainThreadAiMove(cloned.b, cloned.h, level, mCount);
  }

  function runMainThreadAiMove(b, h, level, mCount) {
    return new Promise(resolve => {
      requestAnimationFrame(() => {
        setTimeout(() => {
          try {
            const mv = ENGINE.chooseAIMove(b, h, level, mCount);
            resolve(mv || null);
          } catch (e) {
            resolve(null);
          }
        }, 50);
      });
    });
  }

  function requestHintAsync(b, h, mCount, isPuzzle) {
    const cloned = ENGINE.cloneState(b, h);
    if (workerAvailable && aiWorker) {
      return postWorkerRequest({
        type: 'COMPUTE_HINT',
        board: cloned.b,
        hands: cloned.h,
        moveCount: mCount,
        isPuzzle: Boolean(isPuzzle)
      }).then(res => res.hintBundle || null).catch(() => {
        return runMainThreadHint(cloned.b, cloned.h, mCount, isPuzzle);
      });
    }
    return runMainThreadHint(cloned.b, cloned.h, mCount, isPuzzle);
  }

  function runMainThreadHint(b, h, mCount, isPuzzle) {
    return new Promise(resolve => {
      requestAnimationFrame(() => {
        setTimeout(() => {
          try {
            const bundle = ENGINE.getBestHintMoveForPlayer(b, h, mCount, Boolean(isPuzzle));
            resolve(bundle || null);
          } catch (e) {
            resolve(null);
          }
        }, 50);
      });
    });
  }

  /* =========================================================
     6. SFC風 BGM 自動切替＆音量UI連動
     ========================================================= */
  function unlockAudioOnce() {
    if (audioUnlocked) return;
    audioUnlocked = true;
    safeAudio('init');
    safeAudio('unlock');
    syncAudioControlsUI();
    updateBgmForCurrentState();
  }

  function bindAudioUnlockListeners() {
    const handler = function () {
      unlockAudioOnce();
      window.removeEventListener('pointerdown', handler);
      window.removeEventListener('keydown', handler);
      window.removeEventListener('click', handler);
    };
    window.addEventListener('pointerdown', handler, { passive: true });
    window.addEventListener('keydown', handler, { passive: true });
    window.addEventListener('click', handler, { passive: true });
  }

  function syncAudioControlsUI() {
    const settings = safeAudio('getSettings') || {
      bgmVolume: 0.72,
      seVolume: 0.85,
      muted: false
    };
    const bgmSlider = document.getElementById('bgmVolumeSlider');
    const seSlider = document.getElementById('seVolumeSlider');
    const muteBtn = document.getElementById('btnMuteToggle');

    if (bgmSlider) {
      bgmSlider.value = String(Math.round((settings.bgmVolume != null ? settings.bgmVolume : 0.72) * 100));
    }
    if (seSlider) {
      seSlider.value = String(Math.round((settings.seVolume != null ? settings.seVolume : 0.85) * 100));
    }
    if (muteBtn) {
      muteBtn.textContent = settings.muted ? '🔇 消音中' : '🔊 音あり';
      muteBtn.classList.toggle('is-muted', Boolean(settings.muted));
    }
  }

  function bindAudioControlEvents() {
    const bgmSlider = document.getElementById('bgmVolumeSlider');
    const seSlider = document.getElementById('seVolumeSlider');
    const muteBtn = document.getElementById('btnMuteToggle');

    if (bgmSlider) {
      bgmSlider.addEventListener('input', function () {
        onBgmVolumeChange(this.value);
      });
    }
    if (seSlider) {
      seSlider.addEventListener('input', function () {
        onSeVolumeChange(this.value);
      });
    }
    if (muteBtn) {
      muteBtn.addEventListener('click', function () {
        toggleAudioMute();
      });
    }
  }

  function onBgmVolumeChange(rawVal) {
    unlockAudioOnce();
    const num = parseFloat(rawVal);
    const vol = isNaN(num) ? 0.72 : (num > 1 ? num / 100 : num);
    safeAudio('setBgmVolume', Math.max(0, Math.min(1, vol)));
  }

  function onSeVolumeChange(rawVal) {
    unlockAudioOnce();
    const num = parseFloat(rawVal);
    const vol = isNaN(num) ? 0.85 : (num > 1 ? num / 100 : num);
    safeAudio('setSeVolume', Math.max(0, Math.min(1, vol)));
  }

  function toggleAudioMute() {
    unlockAudioOnce();
    const muted = safeAudio('toggleMute');
    syncAudioControlsUI();
    showToast(muted ? 'サウンドを消音にしました' : 'サウンドをオンにしました', 'info');
  }

  function determineDesiredBgmTrack(overrideScene) {
    if (overrideScene === 'victory' || overrideScene === 'trophy') return 'victory';
    const trophyModal = document.getElementById('trophyModal');
    if (trophyModal && trophyModal.classList.contains('active')) return 'victory';

    const mode = document.getElementById('gameModeSelect') ? document.getElementById('gameModeSelect').value : 'ladder';
    if (mode === 'puzzle') return 'normal';

    const lv = parseInt(document.getElementById('aiLevelSelect') ? document.getElementById('aiLevelSelect').value : '1', 10) || 1;
    if (lv >= (BGM_RULES.bossKeepMinLevel || 25)) {
      return 'boss';
    }

    const inCheck = (board.length === 9) && (
      ENGINE.isKingInCheck(board, hands, 'SENTE') ||
      ENGINE.isKingInCheck(board, hands, 'GOTE')
    );
    const isTenseEndgame = moveCount >= (BGM_RULES.tenseMoveThreshold || 45) &&
      Math.abs(latestSenteAdv) >= (BGM_RULES.tenseEvalThreshold || 500);

    if (inCheck || isTenseEndgame) {
      return 'tense';
    }
    if (lv >= (BGM_RULES.bossMinLevel || 16)) {
      return 'boss';
    }
    return 'normal';
  }

  function updateBgmForCurrentState(overrideScene) {
    if (!audioUnlocked) return;
    const track = determineDesiredBgmTrack(overrideScene);
    safeAudio('playBgm', track);
  }

  /* =========================================================
     7. ユーザー管理・セーブデータ（localStorage + JSON入出力）
     ========================================================= */
  function createDefaultUser(id, name, avatar) {
    const lvStats = {};
    const maxLv = getMaxAiLevel();
    for (let i = 1; i <= maxLv; i++) lvStats[i] = { w: 0, l: 0 };
    return {
      id: id,
      name: name,
      avatar: avatar,
      totalWins: 0,
      totalLosses: 0,
      winStreak: 0,
      LadderCleared: 0,
      rankTitle: 'みならい',
      levelStats: lvStats,
      clearedPuzzles: [],
      trophies: []
    };
  }

  function ensureUser30LevelStats(user) {
    const maxLv = getMaxAiLevel();
    if (!user.levelStats || typeof user.levelStats !== 'object') user.levelStats = {};
    for (let i = 1; i <= maxLv; i++) {
      if (!user.levelStats[i]) user.levelStats[i] = { w: 0, l: 0 };
    }
    if (!Array.isArray(user.trophies)) user.trophies = [];
    if (!Array.isArray(user.clearedPuzzles)) user.clearedPuzzles = [];
    if (typeof user.LadderCleared !== 'number') user.LadderCleared = 0;
    if (typeof user.totalWins !== 'number') user.totalWins = 0;
    if (typeof user.totalLosses !== 'number') user.totalLosses = 0;
    if (typeof user.winStreak !== 'number') user.winStreak = 0;
  }

  function getCurrentUser() {
    if (!appData || !Array.isArray(appData.users) || appData.users.length === 0) {
      appData = {
        currentUserId: 'u_default',
        users: [createDefaultUser('u_default', 'たろう', '🐣')]
      };
    }
    let u = appData.users.find(x => x.id === appData.currentUserId);
    if (!u) {
      u = appData.users[0];
      appData.currentUserId = u.id;
    }
    ensureUser30LevelStats(u);
    return u;
  }

  function migrateAllUsersData() {
    if (!appData || !Array.isArray(appData.users)) return;
    appData.users.forEach(u => {
      ensureUser30LevelStats(u);
      u.rankTitle = computeRankTitleSafe(u);
    });
  }

  function setSyncBadge(text, color) {
    const el = document.getElementById('syncStatus');
    if (el) {
      el.textContent = text;
      if (color) el.style.color = color;
    }
  }

  function loadAppState() {
    try {
      const localStr = localStorage.getItem(STORAGE_KEYS.SAVE_DATA) || localStorage.getItem(STORAGE_KEYS.LEGACY_SAVE_DATA);
      if (localStr) {
        const parsed = JSON.parse(localStr);
        if (typeof ENGINE.validateAndMigrateSaveData === 'function') {
          const res = ENGINE.validateAndMigrateSaveData(parsed);
          if (res && res.ok && res.data) {
            appData = res.data;
          }
        } else if (parsed && Array.isArray(parsed.users) && parsed.users.length > 0) {
          appData = parsed;
        }
        migrateAllUsersData();
      }
    } catch (e) {
      // 読み込み失敗時はデフォルト状態で安全に起動
    }
    updateHeaderProfile();
    setSyncBadge('💾 端末保存OK', '#98f5a9');
  }

  function saveAppState() {
    migrateAllUsersData();
    try {
      localStorage.setItem(STORAGE_KEYS.SAVE_DATA, JSON.stringify(appData));
      setSyncBadge('💾 保存完了', '#98f5a9');
    } catch (e) {
      setSyncBadge('⚠️ 保存制限', '#ffd280');
    }
  }

  function exportSaveDataJson() {
    migrateAllUsersData();
    const now = new Date();
    const yyyy = now.getFullYear();
    const mm = String(now.getMonth() + 1).padStart(2, '0');
    const dd = String(now.getDate()).padStart(2, '0');
    const filename = `shogi_dojo_backup_${yyyy}${mm}${dd}.json`;

    const payload = {
      schemaVersion: '2.0.0',
      exportedAt: now.toISOString(),
      currentUserId: appData.currentUserId,
      users: appData.users
    };

    try {
      const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      safeAudio('playUiSound', 'click');
      showToast(`セーブデータを書き出しました（${filename}）`, 'success');
    } catch (e) {
      showToast('セーブデータの書き出しに失敗しました', 'error');
    }
  }

  function triggerImportSaveData() {
    const input = document.getElementById('importSaveInput');
    if (!input) return;
    input.value = '';
    input.click();
  }

  function handleImportSaveFile(file) {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = function (ev) {
      try {
        const raw = JSON.parse(String(ev.target.result || ''));
        let validatedData = null;

        if (typeof ENGINE.validateAndMigrateSaveData === 'function') {
          const res = ENGINE.validateAndMigrateSaveData(raw);
          if (!res || !res.ok || !res.data) {
            showToast(res && res.error ? `読み込みエラー：${res.error}` : '無効なセーブデータ形式です', 'error');
            return;
          }
          validatedData = res.data;
        } else {
          if (!raw || !Array.isArray(raw.users) || raw.users.length === 0) {
            showToast('セーブデータにプレイヤー情報が含まれていません', 'error');
            return;
          }
          validatedData = {
            currentUserId: raw.currentUserId || raw.users[0].id,
            users: raw.users
          };
        }

        showConfirmModal(
          '📥 セーブデータの読み込み確認',
          `バックアップファイル（プレイヤー ${validatedData.users.length}名）で現在のセーブデータを上書き復元しますか？`,
          function () {
            appData = validatedData;
            migrateAllUsersData();
            saveAppState();
            updateHeaderProfile();
            renderProfileList();
            closeModal('profileModal');
            startNewGame();
            showToast(`セーブデータを復元しました（${appData.users.length}名）`, 'success');
          },
          '復元する',
          'やめる'
        );
      } catch (err) {
        showToast('JSONファイルの解析に失敗しました。正しいバックアップファイルを選んでください。', 'error');
      }
    };
    reader.onerror = function () {
      showToast('ファイルの読み込みに失敗しました', 'error');
    };
    reader.readAsText(file, 'utf-8');
  }

  function bindSaveIoEvents() {
    const btnExport = document.getElementById('btnExportSave');
    const btnImport = document.getElementById('btnImportSave');
    const fileInput = document.getElementById('importSaveInput');

    if (btnExport) btnExport.addEventListener('click', exportSaveDataJson);
    if (btnImport) btnImport.addEventListener('click', triggerImportSaveData);
    if (fileInput) {
      fileInput.addEventListener('change', function () {
        if (this.files && this.files[0]) {
          handleImportSaveFile(this.files[0]);
        }
      });
    }
  }

  function updateHeaderProfile() {
    const u = getCurrentUser();
    u.rankTitle = computeRankTitleSafe(u);
    const medalSummary = computeMedalSummarySafe(u.trophies);

    const avatarEl = document.getElementById('headerAvatar');
    const nameEl = document.getElementById('headerName');
    const rankEl = document.getElementById('headerRank');
    const medalEl = document.getElementById('headerMedalSummary');
    const playerLabelEl = document.getElementById('playerNameLabel');

    if (avatarEl) avatarEl.textContent = u.avatar;
    if (nameEl) nameEl.textContent = u.name;
    if (rankEl) {
      rankEl.textContent = `${u.rankTitle}（🏆 ${u.trophies.length}/${TROPHY_CATALOG.length}）`;
    }
    if (medalEl) {
      const c = medalSummary.counts;
      medalEl.innerHTML =
        `<span class="medal-chip chip-bronze" title="銅メダル">🥉${c.bronze}</span>` +
        `<span class="medal-chip chip-silver" title="銀メダル">🥈${c.silver}</span>` +
        `<span class="medal-chip chip-gold" title="金メダル">🥇${c.gold}</span>` +
        `<span class="medal-chip chip-legend" title="極・王冠メダル">👑${c.legend}</span>` +
        `<span class="medal-pts-chip" title="${escapeHtml(medalSummary.collectorRank.title)}">${medalSummary.collectorRank.icon} ${medalSummary.totalPoints}pt</span>`;
    }
    if (playerLabelEl) playerLabelEl.textContent = `▲ ${u.name}の持駒`;
  }

  /* =========================================================
     8. 道場背景ステージ＆対戦相手ポートレート・オーラ表示
     ========================================================= */
  function applyStageAndPortrait(lv, isPuzzle) {
    const info = AI_LEVELS[lv] || AI_LEVELS[1] || {
      name: 'ひよこ',
      icon: '🐣',
      rank: 'ようちえん',
      stageId: 'normal',
      portraitIdx: 0,
      auraColor: '#88e070',
      frameStyle: 'wood'
    };

    const stageId = isPuzzle ? 'normal' : (info.stageId || (lv >= 25 ? 'boss' : (lv >= 16 ? 'dan' : 'normal')));
    const stageDef = DOJO_STAGES[stageId] || DOJO_STAGES.normal || {
      id: stageId,
      bgImage: ASSET_PATHS.images.bgDojoNormal || 'assets/images/bg_dojo_normal.png',
      ambientTheme: stageId,
      accentColor: '#ffd27d'
    };

    document.body.setAttribute('data-stage', stageId);
    document.body.classList.remove('stage-normal', 'stage-dan', 'stage-boss');
    document.body.classList.add(`stage-${stageId}`);

    if (stageDef.bgImage) {
      document.documentElement.style.setProperty('--stage-bg-image', `url('${stageDef.bgImage}')`);
    }
    if (stageDef.overlayGradient) {
      document.documentElement.style.setProperty('--stage-overlay', stageDef.overlayGradient);
    }

    safeVfx('setAmbientTheme', stageDef.ambientTheme || stageId);

    // 対戦相手ポートレート枠更新
    const portraitIdx = isPuzzle ? 7 : (typeof info.portraitIdx === 'number' ? info.portraitIdx : 0);
    const sp = getPortraitSpriteInfo(portraitIdx);
    const auraColor = isPuzzle ? '#ffd700' : (info.auraColor || sp.auraColor || '#88e070');
    const frameStyle = isPuzzle ? 'gold' : (info.frameStyle || sp.frameStyle || 'wood');

    const frameEl = document.getElementById('cpuPortraitFrame');
    const imgEl = document.getElementById('cpuPortraitImg');
    const badgeEl = document.getElementById('cpuPortraitBadge');

    if (frameEl) {
      frameEl.setAttribute('data-frame', frameStyle);
      frameEl.style.setProperty('--aura-color', auraColor);
    }
    if (imgEl) {
      imgEl.style.backgroundImage = `url('${sp.sheet || ASSET_PATHS.images.portraitsSheet || 'assets/images/portraits_sheet.png'}')`;
      imgEl.style.backgroundSize = '400% 200%';
      imgEl.style.backgroundPosition = sp.bgPos;
    }
    if (badgeEl) {
      badgeEl.textContent = isPuzzle ? '道場師範' : `Lv.${lv} ${info.rank}`;
      badgeEl.style.borderColor = auraColor;
    }
  }

  /* =========================================================
     9. セレクタ初期化＆モード切替
     ========================================================= */
  function populateSelectors() {
    const aiSel = document.getElementById('aiLevelSelect');
    if (aiSel) {
      const sortedLvs = Object.keys(AI_LEVELS).map(Number).sort((a, b) => a - b);
      aiSel.innerHTML = sortedLvs.map(lv => {
        const info = AI_LEVELS[lv];
        return `<option value="${lv}">${info.icon} Lv.${lv} ${escapeHtml(info.name)}（${escapeHtml(info.rank)}）</option>`;
      }).join('');
    }

    const pzSel = document.getElementById('puzzleSelect');
    if (pzSel) {
      pzSel.innerHTML = TSUME_PUZZLES.map((pz, idx) =>
        `<option value="${idx}">${escapeHtml(pz.title)}</option>`
      ).join('');
    }

    updateCategoryTabCounts();
  }

  function updateCategoryTabCounts() {
    const total = TROPHY_CATALOG.length;
    const countByCat = (cat) => TROPHY_CATALOG.filter(t => t.cat === cat).length;
    const tabs = document.querySelectorAll('#catTabs .cat-tab');
    if (tabs && tabs.length >= 6) {
      tabs[0].textContent = `すべて(${total})`;
      tabs[1].textContent = `⚔️ 居飛車(${countByCat('IBISHA')})`;
      tabs[2].textContent = `🌪️ 振飛車・奇襲(${countByCat('FURIBISHA')})`;
      tabs[3].textContent = `🏯 囲い・陣形(${countByCat('KAKOI')})`;
      tabs[4].textContent = `⚡ 手筋・妙手(${countByCat('TESUJI')})`;
      tabs[5].textContent = `🏆 道場勲章(${countByCat('RECORD')})`;
    }
  }

  function syncModeUIWithUser() {
    const modeEl = document.getElementById('gameModeSelect');
    if (!modeEl) return;
    const mode = modeEl.value;
    const u = getCurrentUser();
    ensureUser30LevelStats(u);

    const maxLv = getMaxAiLevel();
    const aiSelect = document.getElementById('aiLevelSelect');
    const aiWrap = document.getElementById('aiLevelWrap');
    const handiWrap = document.getElementById('handicapWrap');
    const pzWrap = document.getElementById('puzzleSelectWrap');
    const pzBanner = document.getElementById('puzzleBanner');
    const resignBtn = document.getElementById('btnResign');

    if (mode === 'ladder') {
      const targetLv = Math.min(maxLv, (u.LadderCleared || 0) + 1);
      if (aiSelect) {
        aiSelect.value = String(targetLv);
        aiSelect.disabled = true;
      }
      if (aiWrap) aiWrap.style.display = 'inline-flex';
      if (handiWrap) handiWrap.style.display = 'none';
      if (pzWrap) pzWrap.style.display = 'none';
      if (pzBanner) pzBanner.classList.remove('active');
      if (resignBtn) resignBtn.disabled = false;
      const handiSel = document.getElementById('handicapSelect');
      if (handiSel) handiSel.value = 'none';
    } else if (mode === 'free') {
      if (aiSelect) aiSelect.disabled = false;
      if (aiWrap) aiWrap.style.display = 'inline-flex';
      if (handiWrap) handiWrap.style.display = 'inline-flex';
      if (pzWrap) pzWrap.style.display = 'none';
      if (pzBanner) pzBanner.classList.remove('active');
      if (resignBtn) resignBtn.disabled = false;
    } else if (mode === 'puzzle') {
      if (aiWrap) aiWrap.style.display = 'none';
      if (handiWrap) handiWrap.style.display = 'none';
      if (pzWrap) pzWrap.style.display = 'inline-flex';
      if (pzBanner) pzBanner.classList.add('active');
      if (resignBtn) resignBtn.disabled = true;
    }
  }

  function switchToPuzzleMode() {
    safeAudio('playUiSound', 'page');
    const modeEl = document.getElementById('gameModeSelect');
    if (modeEl) modeEl.value = 'puzzle';
    onModeOrSettingChange();
  }

  function onModeOrSettingChange() {
    safeAudio('playUiSound', 'click');
    syncModeUIWithUser();
    startNewGame();
  }

  /* =========================================================
     10. 形勢判断ゲージ・AIセリフ・盤面シェイク
     ========================================================= */
  function updateEvalBar() {
    const barSente = document.getElementById('evalBarSente');
    const barGote = document.getElementById('evalBarGote');
    const sentePctEl = document.getElementById('evalSentePct');
    const gotePctEl = document.getElementById('evalGotePct');
    const evalText = document.getElementById('evalText');
    const mode = document.getElementById('gameModeSelect') ? document.getElementById('gameModeSelect').value : 'ladder';

    if (mode === 'puzzle') {
      if (barSente) barSente.style.width = '50%';
      if (barGote) barGote.style.width = '50%';
      if (sentePctEl) sentePctEl.textContent = '50%';
      if (gotePctEl) gotePctEl.textContent = '50%';
      if (evalText) evalText.textContent = '🧩 詰将棋モード（毎手王手で詰ませよう！）';
      latestSenteAdv = 0;
      return 0;
    }

    const lv = parseInt(document.getElementById('aiLevelSelect') ? document.getElementById('aiLevelSelect').value : '1', 10) || 1;
    const rawGoteScore = ENGINE.evaluatePosition(board, hands, moveCount, AI_LEVELS[lv] || null);
    const senteAdv = Math.round(-rawGoteScore);
    latestSenteAdv = senteAdv;

    let pct = 50 + Math.tanh(senteAdv / 1200) * 45;
    pct = Math.max(4, Math.min(96, Math.round(pct)));

    if (gameOver) {
      const sLegal = ENGINE.generateLegalMoves(board, hands, 'SENTE');
      const gLegal = ENGINE.generateLegalMoves(board, hands, 'GOTE');
      if (gLegal.length === 0) pct = 100;
      else if (sLegal.length === 0) pct = 0;
    }

    const gotePct = 100 - pct;
    if (barSente) barSente.style.width = `${pct}%`;
    if (barGote) barGote.style.width = `${gotePct}%`;
    if (sentePctEl) sentePctEl.textContent = `${pct}%`;
    if (gotePctEl) gotePctEl.textContent = `${gotePct}%`;

    const signStr = senteAdv > 0 ? `+${senteAdv}` : `${senteAdv}`;
    let label = `⚖️ 形勢：互角 (${signStr})`;
    if (senteAdv >= 1600) label = `🌟 形勢：あなた勝勢！ (${signStr})`;
    else if (senteAdv >= 600) label = `🔥 形勢：あなた有利 (${signStr})`;
    else if (senteAdv >= 220) label = `✨ 形勢：あなたペース (${signStr})`;
    else if (senteAdv <= -1600) label = `💀 形勢：あいて勝勢 (${signStr})`;
    else if (senteAdv <= -600) label = `⚠️ 形勢：あいて有利 (${signStr})`;
    else if (senteAdv <= -220) label = `⚡ 形勢：あいてペース (${signStr})`;

    if (evalText) evalText.textContent = label;
    return senteAdv;
  }

  function updateCpuSpeech(situation, customText) {
    const bubble = document.getElementById('cpuSpeechBubble');
    if (!bubble) return;

    const mode = document.getElementById('gameModeSelect') ? document.getElementById('gameModeSelect').value : 'ladder';
    const lv = parseInt(document.getElementById('aiLevelSelect') ? document.getElementById('aiLevelSelect').value : '1', 10) || 1;
    const info = AI_LEVELS[lv] || AI_LEVELS[1] || { icon: '🐣', name: 'ひよこ', rank: 'ようちえん' };

    const iconEl = document.getElementById('cpuSpeechIcon');
    if (iconEl) iconEl.textContent = mode === 'puzzle' ? '🧩' : info.icon;

    const speakerEl = document.getElementById('cpuSpeechSpeaker');
    if (speakerEl) {
      speakerEl.textContent = mode === 'puzzle'
        ? '詰将棋師範のひとこと'
        : `Lv.${lv} ${info.name}（${info.rank}）`;
    }

    if (customText) {
      bubble.textContent = customText;
      return;
    }

    if (mode === 'puzzle') {
      const pzLines = {
        puzzle_start: '「王様の逃げ道をよく見て、急所に王手をかけるのじゃ！」',
        puzzle_clear: '「お見事！鮮やかな詰め手筋じゃったぞ！」',
        puzzle_fail: '「おしい！王様に逃げ道があるぞ。『待った』で別の一手を探してみよう！」',
        thinking: '「むむっ、どこへ逃げようかのう…」'
      };
      bubble.textContent = pzLines[situation] || pzLines.puzzle_start;
      return;
    }

    if (info.lines) {
      if (situation === 'start' && info.lines.start) {
        bubble.textContent = `「${info.lines.start}」`;
        return;
      }
      if (situation === 'cpu_check' && info.lines.check) {
        bubble.textContent = `「${info.lines.check}」`;
        return;
      }
      if ((situation === 'cpu_advantage' || situation === 'cpu_promote') && info.lines.good) {
        bubble.textContent = `「${info.lines.good}」`;
        return;
      }
      if ((situation === 'player_check' || situation === 'player_advantage') && info.lines.pinch) {
        bubble.textContent = `「${info.lines.pinch}」`;
        return;
      }
    }

    const tier = lv <= 6 ? 'BEGINNER' : (lv <= 15 ? 'KYU' : (lv <= 24 ? 'DAN' : 'MASTER'));
    const speechBank = {
      BEGINNER: {
        start: `「わーい！${info.name}と楽しく将棋を指そうね！」`,
        thinking: '「うーん、どの駒を動かそうかな…？」',
        player_check: '「わわっ！王手だ！王様を逃がさなきゃ〜！」',
        cpu_check: '「えへへ、王手だよ！気をつけてね！」',
        player_promote: '「すごーい！駒がパワーアップして強くなったね！」',
        cpu_promote: '「やったぁ！こっちの駒も成ってパワーアップ！」',
        player_advantage: '「うわぁ、どんどん攻められてピンチかも〜！」',
        cpu_advantage: '「いい感じ！このままがんばるぞ〜！」',
        even: '「いい勝負だね！つぎはどう指すのかな？」',
        player_win: '「まいりました〜！あなたの指し回し、とっても強かったよ！」',
        cpu_win: '「やったー！勝てたよ！もう1回対局しようね！」'
      },
      KYU: {
        start: `「${info.rank}の${info.name}です！いざ、尋常に勝負！」`,
        thinking: '「なるほど…ここは慎重に読みを入れよう…」',
        player_check: '「くっ、鋭い王手！しかし簡単には詰まされんぞ！」',
        cpu_check: '「王手！この攻め、受け切れるかな！？」',
        player_promote: '「むむっ、大駒を成られたか…守りを固め直さねば！」',
        cpu_promote: '「よしっ、敵陣突破！成駒の威力を見せてやろう！」',
        player_advantage: '「むむ…あなたの陣形が厚い！逆転の手を探さなければ…」',
        cpu_advantage: '「よし、形勢はこちらに傾いた！一気に押し切るぞ！」',
        even: '「互いに一歩も譲らぬ好局！ここからが腕の見せ所だ！」',
        player_win: '「完敗だ…！見事な寄せ、あっぱれでした！」',
        cpu_win: '「ふぅ、ギリギリの勝負だった！またいつでも挑んでくれ！」'
      },
      DAN: {
        start: `「有段者・${info.name}（${info.rank}）、全力でお相手いたそう。」`,
        thinking: '「……（数手先の変化と寄せの筋を深く読んでいる）」',
        player_check: '「ほう、厳しい王手を放つな。だがしのぎの手はある！」',
        cpu_check: '「王手だ！懐へ飛び込むこの一撃、どう凌ぐ？」',
        player_promote: '「竜・馬を作られたか…一瞬の隙も許されぬな。」',
        cpu_promote: '「大駒が成ったぞ！ここから終盤の寄せに入る！」',
        player_advantage: '「見事な大局観だ…ここまで押し込まれるとはな。」',
        cpu_advantage: '「盤面の主導権は握った。このまま寄せ切ってみせよう。」',
        even: '「見事な応酬だ。一手の緩みが命取りになるぞ。」',
        player_win: '「負けました。あなたの読みの深さ、まさに名手と呼ぶにふさわしい。」',
        cpu_win: '「紙一重の勝負だった。囲いと攻めの連携をさらに磨いて再戦しよう。」'
      },
      MASTER: {
        start: `「最高峰・${info.name}（${info.rank}）が相手だ。神域の将棋を見せよう。」`,
        thinking: '「……（最善の応手と終盤の必至筋を完全解析中）」',
        player_check: '「ほう…我が玉に王手をかけるとは、見事な踏み込みだ！」',
        cpu_check: '「王手！！天衣無縫の寄せ、逃れる術はあるか！」',
        player_promote: '「見事な突破だ。ここからが本当の死闘となるぞ。」',
        cpu_promote: '「龍馬覚醒！盤上すべてを制圧する！」',
        player_advantage: `「信じられん…この${info.name}が劣勢に立たされるとは…！」`,
        cpu_advantage: '「大勢は決した。最善の寄せで幕を引こう。」',
        even: '「互角のまま中終盤へ突入か…歴史に残る名局になりそうだ。」',
        player_win: '「投了だ。我が全力を見事に打ち破るとは…あなたこそ真の将棋神だ！」',
        cpu_win: '「良い対局であった。さらなる高みでまた相まみえようぞ。」'
      }
    };

    const dict = speechBank[tier];
    bubble.textContent = dict[situation] || dict.even;
  }

  function triggerBoardShake() {
    const wrapper = document.querySelector('.board-wrapper') || document.getElementById('shogiBoard');
    if (!wrapper) return;
    wrapper.classList.remove('shake-effect');
    void wrapper.offsetWidth;
    wrapper.classList.add('shake-effect');
    setTimeout(() => {
      wrapper.classList.remove('shake-effect');
    }, 550);
  }

  function setAlertBanner(msg, isOute) {
    const el = document.getElementById('alertBanner');
    if (!el) return;
    el.textContent = msg;
    if (isOute) el.classList.add('oute');
    else el.classList.remove('oute');
  }

  /* =========================================================
     11. 見落としセーフティ＆棋譜履歴パネル
     ========================================================= */
  function refreshBlunderRiskWarnings(allowBannerUpdate) {
    const chk = document.getElementById('chkDangerAssist');
    const showDanger = chk ? chk.checked : true;
    const mode = document.getElementById('gameModeSelect') ? document.getElementById('gameModeSelect').value : 'ladder';

    if (!showDanger || gameOver || mode === 'puzzle' || typeof ENGINE.checkPlayerBlunderRisk !== 'function') {
      currentBlunderRisks = [];
      return null;
    }

    const rawRisks = ENGINE.checkPlayerBlunderRisk(board, hands) || [];
    const zenkakuSuji = ['', '１', '２', '３', '４', '５', '６', '７', '８', '９'];
    const kanjiDan = ['', '一', '二', '三', '四', '五', '六', '七', '八', '九'];
    const majorTypes = ['HI', 'RY', 'KA', 'UM'];

    currentBlunderRisks = rawRisks.map(r => {
      const suji = 9 - r.x;
      const dan = r.y + 1;
      return Object.assign({}, r, {
        coordText: r.coordText || `${zenkakuSuji[suji]}${kanjiDan[dan]}`,
        isMajor: r.isMajor != null ? r.isMajor : majorTypes.includes(r.type)
      });
    });

    const majorRisks = currentBlunderRisks.filter(r => r.isMajor);
    const targetList = majorRisks.length > 0 ? majorRisks : currentBlunderRisks;
    if (targetList.length === 0) return null;

    const namesStr = targetList.slice(0, 2).map(r => `${r.coordText}の${r.kanji}`).join('・');
    const warnMsg = `⚠️注意！あなたの【${namesStr}】が相手の駒に狙われています！（うっかりなら『↩️待った』も使えます）`;
    if (allowBannerUpdate && !ENGINE.isKingInCheck(board, hands, 'SENTE')) {
      setAlertBanner(warnMsg, false);
    }
    return warnMsg;
  }

  function appendKifuEntry(moveNo, side, notation, toX, toY) {
    kifuEntries.push({ moveNo, side, notation, toX, toY });
    renderKifuList();
  }

  function renderKifuList() {
    const listEl = document.getElementById('kifuList');
    if (!listEl) return;
    if (kifuEntries.length === 0) {
      listEl.innerHTML = '<div class="kifu-empty">まだ指し手がありません</div>';
      return;
    }

    listEl.innerHTML = kifuEntries.map((entry, idx) => {
      const isLatest = idx === kifuEntries.length - 1;
      const sideCls = entry.side === 'SENTE' ? 'kifu-sente' : 'kifu-gote';
      return `<button type="button" class="kifu-row ${sideCls}${isLatest ? ' latest' : ''}" data-kifu-idx="${idx}">` +
        `<span class="kifu-no">${entry.moveNo}.</span>` +
        `<span class="kifu-text">${escapeHtml(entry.notation)}</span>` +
        `</button>`;
    }).join('');

    listEl.querySelectorAll('.kifu-row').forEach(btn => {
      btn.addEventListener('click', function () {
        const idx = parseInt(this.getAttribute('data-kifu-idx'), 10);
        const entry = kifuEntries[idx];
        if (!entry) return;
        safeAudio('playUiSound', 'click');
        highlightedKifuCell = { x: entry.toX, y: entry.toY };
        if (kifuHighlightTimer) clearTimeout(kifuHighlightTimer);
        renderAll();
        showToast(`${entry.moveNo}手目：${entry.notation}`, 'info');
        kifuHighlightTimer = setTimeout(() => {
          highlightedKifuCell = null;
          renderAll();
        }, 2000);
      });
    });

    listEl.scrollTop = listEl.scrollHeight;
  }

  /* =========================================================
     12. リアルタイム戦法・囲い・手筋検出＆カットイン＆メダル演出
     ========================================================= */
  function renderMatchTriggeredList() {
    const el = document.getElementById('matchTriggeredList');
    if (!el) return;
    if (matchTriggeredIds.size === 0) {
      el.innerHTML = 'まだありません（図鑑からお手本ナビも使えます！）';
      return;
    }
    const items = Array.from(matchTriggeredIds).map(id => getTrophyById(id)).filter(Boolean);
    el.innerHTML = items.map(t =>
      `<span class="triggered-tag rarity-tag-${t.rarity || 'bronze'}">${t.icon} ${escapeHtml(t.name)}</span>`
    ).join('');
  }

  function enqueueCutin(item, isNew, isAI) {
    cutinQueue.push({ item, isNew: Boolean(isNew), isAI: Boolean(isAI) });
    if (!cutinPlaying) processNextCutin();
  }

  function processNextCutin() {
    if (cutinQueue.length === 0) {
      cutinPlaying = false;
      return;
    }
    cutinPlaying = true;
    const current = cutinQueue.shift();
    const { item, isNew, isAI } = current;

    safeAudio('playCutinSound', isNew);
    if (isNew && !isAI) {
      safeAudio('playMedalSound', item.rarity || 'bronze');
    }

    if (VFX && typeof VFX.showCutin === 'function') {
      // showCutin 内部で新規獲得時の emitMedalBurst が発火するため重複呼び出しを避ける
      safeVfx('showCutin', item, isNew, isAI);
    } else {
      if (isNew && !isAI) {
        safeVfx('emitMedalBurst', item.rarity || 'bronze');
      }
      showFallbackCutin(item, isNew, isAI);
    }

    setTimeout(() => {
      processNextCutin();
    }, 2300);
  }

  function showFallbackCutin(item, isNew, isAI) {
    const overlay = document.getElementById('cutinOverlay');
    if (!overlay) return;
    const rarity = item.rarity || 'bronze';
    const badgeText = isAI
      ? '⚡ 対戦相手の戦法発動！'
      : (isNew ? `✨ NEW MEDAL GET! (${getRarityLabel(rarity)}) ✨` : '🔥 戦法・手筋 発動！');
    overlay.innerHTML =
      `<div class="cutin-banner ${isAI ? 'ai-cutin' : 'player-cutin'} rarity-${rarity}">` +
      `<div class="cutin-badge">${badgeText}</div>` +
      `<div class="cutin-title">${item.icon || '🏆'} ${escapeHtml(item.name)}</div>` +
      `<div class="cutin-desc">${escapeHtml(item.desc || '')}</div>` +
      `</div>`;
    overlay.classList.add('active');
    setTimeout(() => {
      overlay.classList.remove('active');
    }, 2100);
  }

  function scanAndTriggerCollections() {
    if (typeof ENGINE.scanCollectionsForSide !== 'function') return;
    const user = getCurrentUser();
    const triggered = ENGINE.scanCollectionsForSide(board, hands, 'SENTE', {
      moveCount,
      lastPlayerMoveObj,
      playerOuteCount,
      alreadyTriggeredSet: matchTriggeredIds
    }) || [];

    let unlockedAny = false;
    triggered.forEach(item => {
      if (matchTriggeredIds.has(item.id)) return;
      matchTriggeredIds.add(item.id);
      const isNew = !user.trophies.includes(item.id);
      if (isNew) {
        user.trophies.push(item.id);
        newlyUnlockedInMatch.push(item);
        unlockedAny = true;
      }
      if (activeFormationNaviId && activeFormationNaviId === item.id) {
        naviCompletedInMatch = true;
        showToast(`🎯 お手本ナビ「${item.name}」が完成しました！`, 'medal');
      }
      enqueueCutin(item, isNew, false);
    });

    if (triggered.length > 0) {
      renderMatchTriggeredList();
    }
    if (unlockedAny) {
      updateHeaderProfile();
      saveAppState();
    }
  }

  function scanAICollections() {
    if (typeof ENGINE.scanCollectionsForSide !== 'function') return;
    const triggered = ENGINE.scanCollectionsForSide(board, hands, 'GOTE', {
      moveCount,
      lastPlayerMoveObj: null,
      playerOuteCount: 0,
      alreadyTriggeredSet: aiTriggeredIds
    }) || [];

    triggered.slice(0, 1).forEach(item => {
      if (aiTriggeredIds.has(item.id)) return;
      aiTriggeredIds.add(item.id);
      enqueueCutin(item, false, true);
    });
  }

  /* =========================================================
     13. 師範の二択指南＆予想応手（Worker非同期対応）＆大盤面
     ========================================================= */
  function requestAiHint() {
    unlockAudioOnce();
    if (gameOver || turn !== 'SENTE' || isAiThinking) {
      setAlertBanner('💡 あなたの番のときに「指南」ボタンを押すと最善手をアドバイスします！', false);
      return;
    }
    if (isHintComputing) return;

    const mode = document.getElementById('gameModeSelect') ? document.getElementById('gameModeSelect').value : 'ladder';
    if (mode === 'puzzle') {
      showPuzzleHint();
      return;
    }

    isHintComputing = true;
    const sessionAtStart = gameSessionId;
    safeAudio('playUiSound', 'hint');
    setAlertBanner('💡 師範が最善手と予想応手を深く読んでいます...', false);

    requestHintAsync(board, hands, moveCount, false).then(hintBundle => {
      isHintComputing = false;
      if (sessionAtStart !== gameSessionId || gameOver || turn !== 'SENTE') return;

      if (!hintBundle || !hintBundle.move) {
        setAlertBanner('💡 現在指せる合法手がありません。', false);
        return;
      }

      currentHintMove = hintBundle.move;
      currentSecondHintMove = hintBundle.secondaryMove || null;
      currentExpectedReply = hintBundle.expectedReply || null;

      const bestLabel = hintBundle.notation || formatMoveLabelSafe(board, currentHintMove, 'SENTE');
      const replyLabel = hintBundle.expectedReplyNotation || (hintBundle.isMate ? '投了（詰み！）' : 'なし');
      const secondLabel = currentSecondHintMove
        ? (hintBundle.secondaryNotation || formatMoveLabelSafe(board, currentSecondHintMove, 'SENTE'))
        : null;

      let hintMsg = secondLabel
        ? `💡指南：本命は【${bestLabel}】（予想応手：${replyLabel}）／ 次善は【${secondLabel}】です！`
        : `💡指南：本命は【${bestLabel}】（予想応手：${replyLabel}）です！`;

      if (hintBundle.reason) {
        hintMsg += ` — ${hintBundle.reason}`;
      }
      if (hintBundle.dangerWarning) {
        showToast(hintBundle.dangerWarning, 'warn');
      }

      if (isDropMove(currentHintMove)) {
        selected = { from: 'hand', type: getDropPieceType(currentHintMove) };
      } else {
        selected = { from: 'board', x: currentHintMove.fromX, y: currentHintMove.fromY };
      }

      computeValidMovesForSelection();
      safeAudio('playKomaPickup');
      setAlertBanner(hintMsg, false);
      updateCpuSpeech('even', `「${hintMsg}」`);
      renderAll();
    });
  }

  function toggleLargeBoard() {
    safeAudio('playUiSound', 'click');
    const chk = document.getElementById('chkLargeBoard');
    const isLarge = chk ? chk.checked : !document.body.classList.contains('large-board-mode');
    document.body.classList.toggle('large-board-mode', isLarge);
    setAlertBanner(
      isLarge
        ? '⛶ 大盤面モードに切り替えました！迫力の将棋盤で対局を楽しめます。'
        : '⛶ 通常サイズの盤面表示に戻しました。',
      false
    );
  }

  /* =========================================================
     14. 対局開始・詰将棋セットアップ・投了・待った
     ========================================================= */
  function startNewGame() {
    gameSessionId++;
    isAiThinking = false;
    isHintComputing = false;
    syncModeUIWithUser();

    const mode = document.getElementById('gameModeSelect') ? document.getElementById('gameModeSelect').value : 'ladder';
    currentHintMove = null;
    currentSecondHintMove = null;
    currentExpectedReply = null;
    currentBlunderRisks = [];
    lastEvalAdvantageState = 'EVEN';
    latestSenteAdv = 0;
    pendingPromotionMove = null;
    pendingMoveAnim = null;
    pendingHandPop = null;
    highlightedKifuCell = null;

    if (mode === 'puzzle') {
      startSelectedPuzzle();
      return;
    }

    const handicap = mode === 'free'
      ? (document.getElementById('handicapSelect') ? document.getElementById('handicapSelect').value : 'none')
      : 'none';
    const lv = parseInt(document.getElementById('aiLevelSelect') ? document.getElementById('aiLevelSelect').value : '1', 10) || 1;

    board = ENGINE.createInitialBoard(handicap);
    hands = { SENTE: {}, GOTE: {} };
    turn = 'SENTE';
    selected = null;
    validMoves = [];
    lastMove = null;
    historyStack = [];
    kifuEntries = [];
    moveCount = 0;
    usedUndoInGame = false;
    usedPromoteInGame = false;
    usedDropInGame = false;
    lostPlayerPieceCount = 0;
    lostMajorPiece = false;
    playerOuteCount = 0;
    lastPlayerMoveObj = null;
    naviCompletedInMatch = false;
    matchTriggeredIds.clear();
    aiTriggeredIds.clear();
    newlyUnlockedInMatch = [];
    gameOver = false;

    const lvInfo = AI_LEVELS[lv] || AI_LEVELS[1] || { icon: '🐣', name: 'ひよこ', rank: 'ようちえん' };
    const cpuLabel = document.getElementById('cpuNameLabel') || document.getElementById('aiHandTitle');
    if (cpuLabel) cpuLabel.textContent = `${lvInfo.icon} ${lvInfo.name}`;

    applyStageAndPortrait(lv, false);
    setAlertBanner(`${lvInfo.icon} Lv.${lv} ${lvInfo.name}（${lvInfo.rank}）との対局スタート！`, false);
    updateCpuSpeech('start');
    renderMatchTriggeredList();
    renderKifuList();
    updateEvalBar();
    updateBgmForCurrentState();
    renderAll();
  }

  function startSelectedPuzzle() {
    gameSessionId++;
    isAiThinking = false;
    isHintComputing = false;
    const pzSel = document.getElementById('puzzleSelect');
    const idx = parseInt(pzSel ? pzSel.value : '0', 10) || 0;
    const pz = TSUME_PUZZLES[idx] || TSUME_PUZZLES[0];
    if (!pz) return;

    board = Array.from({ length: 9 }, () => Array(9).fill(null));
    pz.b.forEach(([suji, dan, type, owner]) => {
      board[dan - 1][9 - suji] = { type, owner };
    });
    hands = { SENTE: Object.assign({}, pz.h), GOTE: { FU: 5, KI: 2, GI: 2 } };
    turn = 'SENTE';
    selected = null;
    validMoves = [];
    lastMove = null;
    historyStack = [];
    kifuEntries = [];
    moveCount = 0;
    currentHintMove = null;
    currentSecondHintMove = null;
    currentExpectedReply = null;
    currentBlunderRisks = [];
    newlyUnlockedInMatch = [];
    pendingPromotionMove = null;
    pendingMoveAnim = null;
    pendingHandPop = null;
    gameOver = false;

    const pzTitle = document.getElementById('puzzleTitleText');
    if (pzTitle) pzTitle.textContent = pz.title;
    const pzRule = document.getElementById('puzzleRuleText');
    if (pzRule) pzRule.textContent = `毎手「王手」をかけて ${pz.steps}手で詰ませよう！`;
    const cpuLabel = document.getElementById('cpuNameLabel') || document.getElementById('aiHandTitle');
    if (cpuLabel) cpuLabel.textContent = `🧩 詰将棋(${pz.steps}手)`;

    applyStageAndPortrait(1, true);
    setAlertBanner(`🧩 ${pz.title}：王手をかけて${pz.steps}手で詰ませよう！`, false);
    updateCpuSpeech('puzzle_start');
    renderKifuList();
    updateEvalBar();
    updateBgmForCurrentState();
    renderAll();
  }

  function showPuzzleHint() {
    unlockAudioOnce();
    const idx = parseInt(document.getElementById('puzzleSelect') ? document.getElementById('puzzleSelect').value : '0', 10) || 0;
    const pz = TSUME_PUZZLES[idx];
    if (!pz) return;
    safeAudio('playUiSound', 'hint');
    setAlertBanner(`💡 ヒント：${pz.hint}`, false);
    updateCpuSpeech('puzzle_start', `「💡 ヒント：${pz.hint}」`);
    showToast(`【${pz.title} のヒント】${pz.hint}`, 'info');
  }

  function nextPuzzle() {
    safeAudio('playUiSound', 'page');
    const sel = document.getElementById('puzzleSelect');
    if (!sel || TSUME_PUZZLES.length === 0) return;
    const nextIdx = (parseInt(sel.value, 10) + 1) % TSUME_PUZZLES.length;
    sel.value = String(nextIdx);
    startSelectedPuzzle();
  }

  function requestResign() {
    unlockAudioOnce();
    const mode = document.getElementById('gameModeSelect') ? document.getElementById('gameModeSelect').value : 'ladder';
    if (mode === 'puzzle') {
      showToast('詰将棋モードでは投了できません。別の問題を選ぶか最初からやり直してください。', 'info');
      return;
    }
    if (gameOver) {
      showToast('この対局はすでに終了しています。', 'info');
      return;
    }
    showConfirmModal(
      '🏳️ 投了の確認',
      'この対局を投了（負けを認めて終了）しますか？',
      function () {
        gameSessionId++;
        isAiThinking = false;
        handleGameFinish('GOTE', true);
      },
      '投了する',
      '対局を続ける'
    );
  }

  function undoMove() {
    unlockAudioOnce();
    if (gameOver || turn !== 'SENTE' || isAiThinking || historyStack.length === 0) return;
    const prev = historyStack.pop();
    board = prev.state.b;
    hands = prev.state.h;
    lastMove = prev.lastMove;
    moveCount = prev.moveCount;
    kifuEntries = prev.kifuSnapshot ? prev.kifuSnapshot.slice() : kifuEntries.slice(0, moveCount);
    selected = null;
    validMoves = [];
    currentHintMove = null;
    currentSecondHintMove = null;
    currentExpectedReply = null;
    pendingMoveAnim = null;
    usedUndoInGame = true;

    safeAudio('playUiSound', 'undo');
    refreshBlunderRiskWarnings(false);
    setAlertBanner('↩️ 「待った！」で1手前に戻しました。', false);
    renderKifuList();
    updateEvalBar();
    updateBgmForCurrentState();
    renderAll();
  }

  /* =========================================================
     15. 盤面操作・着手実行・AI非同期応答
     ========================================================= */
  function onCellClick(x, y) {
    unlockAudioOnce();
    if (gameOver || turn !== 'SENTE' || isAiThinking || pendingPromotionMove) return;

    const candidates = validMoves.filter(m => m.toX === x && m.toY === y);
    if (candidates.length > 0) {
      if (candidates.length === 2) {
        pendingPromotionMove = {
          promoteMove: candidates.find(m => m.promote),
          unpromoteMove: candidates.find(m => !m.promote)
        };
        const modal = document.getElementById('promoteModal');
        if (modal) modal.classList.add('active');
        safeAudio('playUiSound', 'click');
        return;
      }
      executePlayerMove(candidates[0]);
      return;
    }

    const p = board[y][x];
    if (p && p.owner === 'SENTE') {
      if (selected && selected.from === 'board' && selected.x === x && selected.y === y) {
        selected = null;
        validMoves = [];
        safeAudio('playUiSound', 'cancel');
      } else {
        selected = { from: 'board', x, y };
        computeValidMovesForSelection();
        safeAudio('playKomaPickup');
      }
      renderAll();
    } else {
      if (selected && selected.from === 'hand' && selected.type === 'FU' && !board[y][x]) {
        if (ENGINE.hasUnpromotedPawnInColumn(board, 'SENTE', x)) {
          safeAudio('playUiSound', 'warn');
          setAlertBanner('💡 同じたての列に「歩」が2つになっちゃうよ（二歩の反則）！別の列に打とう。', false);
          return;
        }
      }
      selected = null;
      validMoves = [];
      renderAll();
    }
  }

  function onHandPieceClick(type) {
    unlockAudioOnce();
    if (gameOver || turn !== 'SENTE' || isAiThinking || pendingPromotionMove) return;
    if (selected && selected.from === 'hand' && selected.type === type) {
      selected = null;
      validMoves = [];
      safeAudio('playUiSound', 'cancel');
    } else {
      selected = { from: 'hand', type };
      computeValidMovesForSelection();
      safeAudio('playKomaPickup');
    }
    renderAll();
  }

  function computeValidMovesForSelection() {
    validMoves = [];
    if (!selected) return;
    const allLegal = ENGINE.generateLegalMoves(board, hands, 'SENTE');
    const chkDanger = document.getElementById('chkDangerAssist');
    const showDanger = chkDanger ? chkDanger.checked : true;

    if (selected.from === 'board') {
      allLegal
        .filter(m => !isDropMove(m) && m.fromX === selected.x && m.fromY === selected.y)
        .forEach(m => {
          m.danger = showDanger ? ENGINE.isSquareDangerousAfterMove(board, hands, 'SENTE', m) : false;
          validMoves.push(m);
        });
    } else if (selected.from === 'hand') {
      allLegal
        .filter(m => isDropMove(m) && getDropPieceType(m) === selected.type)
        .forEach(m => {
          m.danger = showDanger ? ENGINE.isSquareDangerousAfterMove(board, hands, 'SENTE', m) : false;
          validMoves.push(m);
        });
    }
  }

  function resolvePromotion(doPromote) {
    closeModal('promoteModal');
    if (!pendingPromotionMove) return;
    const chosen = doPromote ? pendingPromotionMove.promoteMove : pendingPromotionMove.unpromoteMove;
    pendingPromotionMove = null;
    if (chosen) executePlayerMove(chosen);
  }

  function executePlayerMove(move) {
    const mode = document.getElementById('gameModeSelect') ? document.getElementById('gameModeSelect').value : 'ladder';

    // 詰将棋モードでは王手以外の手を禁止
    if (mode === 'puzzle') {
      const testSt = ENGINE.cloneState(board, hands);
      ENGINE.applyMoveOnClone(testSt, move, 'SENTE');
      if (!ENGINE.isKingInCheck(testSt.b, testSt.h, 'GOTE')) {
        safeAudio('playUiSound', 'warn');
        setAlertBanner('💡 詰将棋では、かならず相手の王様に「王手」になる手を指そう！', true);
        return;
      }
    }

    const notation = formatMoveLabelSafe(board, move, 'SENTE');
    const capturedPiece = board[move.toY][move.toX];
    const isCapture = Boolean(capturedPiece && capturedPiece.owner === 'GOTE');
    const dropFlag = isDropMove(move);

    historyStack.push({
      state: ENGINE.cloneState(board, hands),
      lastMove: lastMove ? { x: lastMove.x, y: lastMove.y } : null,
      moveCount: moveCount,
      kifuSnapshot: kifuEntries.slice()
    });

    if (move.promote) usedPromoteInGame = true;
    if (dropFlag) usedDropInGame = true;
    lastPlayerMoveObj = move;
    currentHintMove = null;
    currentSecondHintMove = null;
    currentExpectedReply = null;

    const st = ENGINE.cloneState(board, hands);
    ENGINE.applyMoveOnClone(st, move, 'SENTE');
    board = st.b;
    hands = st.h;
    lastMove = { x: move.toX, y: move.toY };
    selected = null;
    validMoves = [];
    moveCount++;

    appendKifuEntry(moveCount, 'SENTE', notation, move.toX, move.toY);

    const movedPiece = board[move.toY][move.toX];
    const isMajorPromo = Boolean(move.promote && movedPiece && (movedPiece.type === 'RY' || movedPiece.type === 'UM'));
    const isCheckOnGote = ENGINE.isKingInCheck(board, hands, 'GOTE');

    pendingMoveAnim = {
      side: 'SENTE',
      isDrop: dropFlag,
      fromX: move.fromX,
      fromY: move.fromY,
      toX: move.toX,
      toY: move.toY,
      promote: Boolean(move.promote),
      isMajorPromo: isMajorPromo,
      isCapture: isCapture,
      isCheck: isCheckOnGote
    };

    if (isCapture && capturedPiece) {
      pendingHandPop = { side: 'SENTE', type: ENGINE.getBaseType(capturedPiece.type) };
    }

    // 効果音・シェイク・セリフ
    const intensity = isCheckOnGote ? 'check' : (isMajorPromo || move.promote ? 'strong' : (isCapture ? 'capture' : 'normal'));
    safeAudio('playKomaSound', intensity);
    if (move.promote) safeAudio('playPromoteSound');

    if (isCheckOnGote) {
      playerOuteCount++;
      safeAudio('playCheckSound');
      triggerBoardShake();
      updateCpuSpeech('player_check');
    } else if (isMajorPromo) {
      triggerBoardShake();
      updateCpuSpeech('player_promote');
    }

    updateEvalBar();
    scanAndTriggerCollections();
    refreshBlunderRiskWarnings(!isCheckOnGote);
    updateBgmForCurrentState();

    const aiLegal = ENGINE.generateLegalMoves(board, hands, 'GOTE');
    if (aiLegal.length === 0) {
      renderAll();
      if (mode === 'puzzle') handlePuzzleClear();
      else handleGameFinish('SENTE', false);
      return;
    }

    if (mode === 'puzzle') {
      const idx = parseInt(document.getElementById('puzzleSelect') ? document.getElementById('puzzleSelect').value : '0', 10) || 0;
      const pz = TSUME_PUZZLES[idx];
      if (pz && moveCount >= pz.steps) {
        renderAll();
        safeAudio('playUiSound', 'warn');
        setAlertBanner('😢 おしい！まだ王様が逃げられます。「↩️ 待った」で別の手を試してみよう！', false);
        updateCpuSpeech('puzzle_fail');
        return;
      }
    }

    // AIターン開始（Web Worker で非同期思考）
    turn = 'GOTE';
    isAiThinking = true;
    renderAll();

    const turnTextEl = document.getElementById('turnText');
    if (turnTextEl) turnTextEl.textContent = '⏳ あいてが真剣に読んでいます...';
    if (!isCheckOnGote && !isMajorPromo) {
      updateCpuSpeech('thinking');
    }

    const sessionAtCall = gameSessionId;
    const maxLv = getMaxAiLevel();
    const lv = mode === 'puzzle'
      ? Math.min(25, maxLv)
      : (parseInt(document.getElementById('aiLevelSelect') ? document.getElementById('aiLevelSelect').value : '1', 10) || 1);

    requestAiMoveAsync(board, hands, lv, moveCount).then(aiMove => {
      if (sessionAtCall !== gameSessionId || gameOver || turn !== 'GOTE') return;
      isAiThinking = false;

      if (!aiMove) {
        if (mode === 'puzzle') handlePuzzleClear();
        else handleGameFinish('SENTE', false);
        return;
      }

      const aiNotation = formatMoveLabelSafe(board, aiMove, 'GOTE');
      const capturedByAi = board[aiMove.toY][aiMove.toX];
      const aiIsCapture = Boolean(capturedByAi && capturedByAi.owner === 'SENTE');
      const aiDropFlag = isDropMove(aiMove);

      if (aiIsCapture) {
        lostPlayerPieceCount++;
        const base = ENGINE.getBaseType(capturedByAi.type);
        if (base === 'HI' || base === 'KA') lostMajorPiece = true;
        pendingHandPop = { side: 'GOTE', type: base };
      }

      const st2 = ENGINE.cloneState(board, hands);
      ENGINE.applyMoveOnClone(st2, aiMove, 'GOTE');
      board = st2.b;
      hands = st2.h;
      lastMove = { x: aiMove.toX, y: aiMove.toY };
      moveCount++;

      appendKifuEntry(moveCount, 'GOTE', aiNotation, aiMove.toX, aiMove.toY);

      const aiMovedPiece = board[aiMove.toY][aiMove.toX];
      const isAiMajorPromo = Boolean(aiMove.promote && aiMovedPiece && (aiMovedPiece.type === 'RY' || aiMovedPiece.type === 'UM'));
      const isCheckOnSente = ENGINE.isKingInCheck(board, hands, 'SENTE');

      pendingMoveAnim = {
        side: 'GOTE',
        isDrop: aiDropFlag,
        fromX: aiMove.fromX,
        fromY: aiMove.fromY,
        toX: aiMove.toX,
        toY: aiMove.toY,
        promote: Boolean(aiMove.promote),
        isMajorPromo: isAiMajorPromo,
        isCapture: aiIsCapture,
        isCheck: isCheckOnSente
      };

      const aiIntensity = isCheckOnSente ? 'check' : (isAiMajorPromo || aiMove.promote ? 'strong' : (aiIsCapture ? 'capture' : 'normal'));
      safeAudio('playKomaSound', aiIntensity);
      if (aiMove.promote) safeAudio('playPromoteSound');

      if (isCheckOnSente) {
        safeAudio('playCheckSound');
        triggerBoardShake();
      } else if (isAiMajorPromo) {
        triggerBoardShake();
      }

      scanAICollections();
      const senteAdv = updateEvalBar();
      updateBgmForCurrentState();

      const playerLegal = ENGINE.generateLegalMoves(board, hands, 'SENTE');
      if (playerLegal.length === 0) {
        turn = 'SENTE';
        currentBlunderRisks = [];
        renderAll();
        handleGameFinish('GOTE', false);
        return;
      }

      turn = 'SENTE';
      const blunderWarnMsg = refreshBlunderRiskWarnings(false);

      if (isCheckOnSente) {
        setAlertBanner('⚠️ 王手（おうて）です！玉を逃がすか、合駒・駒取りで守ろう！', true);
        updateCpuSpeech('cpu_check');
      } else if (blunderWarnMsg) {
        setAlertBanner(blunderWarnMsg, false);
        updateCpuSpeech(isAiMajorPromo ? 'cpu_promote' : 'even');
      } else if (isAiMajorPromo) {
        setAlertBanner('⚡ あいての大駒が成りました！守りを固めて反撃しよう！', false);
        updateCpuSpeech('cpu_promote');
      } else {
        setAlertBanner(
          mode === 'puzzle'
            ? '🧩 次の王手で王様を追い詰めよう！'
            : '▲ あなたの番です。戦法や囲いを作って攻めよう！（迷ったら「💡指南」！）',
          false
        );
        if (senteAdv >= 500 && lastEvalAdvantageState !== 'PLAYER') {
          lastEvalAdvantageState = 'PLAYER';
          updateCpuSpeech('player_advantage');
        } else if (senteAdv <= -500 && lastEvalAdvantageState !== 'CPU') {
          lastEvalAdvantageState = 'CPU';
          updateCpuSpeech('cpu_advantage');
        } else {
          updateCpuSpeech('even');
        }
      }

      renderAll();
    });
  }

  /* =========================================================
     16. 詰将棋クリア＆対局終了・メダル授与式処理
     ========================================================= */
  function grantRecordTrophy(user, id) {
    const item = getTrophyById(id);
    if (!item) return;
    if (!user.trophies.includes(id)) {
      user.trophies.push(id);
      newlyUnlockedInMatch.push(item);
    }
  }

  function handlePuzzleClear() {
    gameOver = true;
    isAiThinking = false;
    currentBlunderRisks = [];

    const user = getCurrentUser();
    ensureUser30LevelStats(user);
    const idx = parseInt(document.getElementById('puzzleSelect') ? document.getElementById('puzzleSelect').value : '0', 10) || 0;
    const pz = TSUME_PUZZLES[idx];

    if (pz && !user.clearedPuzzles.includes(pz.id)) {
      user.clearedPuzzles.push(pz.id);
    }

    if (typeof ENGINE.evaluateMatchEndRecords === 'function') {
      const newIds = ENGINE.evaluateMatchEndRecords(user, {
        winner: 'SENTE',
        isPuzzle: true,
        puzzleId: pz ? pz.id : '',
        moveCount: moveCount,
        usedUndo: usedUndoInGame,
        usedPromote: usedPromoteInGame,
        usedDrop: usedDropInGame,
        lostPlayerPieceCount: lostPlayerPieceCount,
        lostMajorPiece: lostMajorPiece,
        naviCompleted: naviCompletedInMatch
      }) || [];
      newIds.forEach(id => grantRecordTrophy(user, id));
    }

    grantRecordTrophy(user, `rc_pz_${idx + 1}`);
    if (user.clearedPuzzles.length >= 10) grantRecordTrophy(user, 'rc_ex_27');

    updateHeaderProfile();
    saveAppState();
    safeAudio('playFanfareSound');
    safeVfx('showStamp', '詰み', 'mate');
    if (newlyUnlockedInMatch.length > 0) {
      safeVfx('emitMedalBurst', newlyUnlockedInMatch[0].rarity || 'gold');
    }
    updateBgmForCurrentState('victory');
    updateCpuSpeech('puzzle_clear');
    setAlertBanner(`🎉 正解！「${pz ? pz.title : '詰将棋'}」を見事に詰ませました！`, false);
    showToast(`🎉 「${pz ? pz.title : '詰将棋'}」クリア！`, 'medal');
  }

  function checkLevelRangeCleared(user, startLv, endLv) {
    for (let k = startLv; k <= endLv; k++) {
      if (!user.levelStats[k] || user.levelStats[k].w <= 0) return false;
    }
    return true;
  }

  function renderNewlyUnlockedMedalsHtml(items) {
    if (!items || items.length === 0) {
      return '<div class="victory-hint-text">大図鑑から「🎯お手本ナビ」を設定して新しい戦法・囲いにも挑戦してみよう！</div>';
    }
    const header = `<div class="medal-ceremony-title">🏅 メダル授与式：新しく獲得したコレクション（${items.length}個）</div>`;
    const cards = items.map((t, idx) => {
      const rarity = t.rarity || 'bronze';
      const tier = MEDAL_TIERS[rarity] || { name: '銅メダル', points: 1, spriteIdx: 0 };
      const bgPos = getMedalSpriteBgPos(typeof t.medalSpriteIdx === 'number' ? t.medalSpriteIdx : tier.spriteIdx);
      const sheetUrl = ASSET_PATHS.images.medalsSheet || 'assets/images/medals_sheet.png';
      return (
        `<div class="ceremony-medal-card rarity-${rarity}" style="animation-delay:${idx * 110}ms;">` +
        `<div class="ceremony-medal-sprite" style="background-image:url('${sheetUrl}');background-size:400% 200%;background-position:${bgPos};"></div>` +
        `<div class="ceremony-medal-body">` +
        `<div class="ceremony-medal-meta"><span class="rarity-badge r-${rarity}">${getRarityLabel(rarity)}</span><span class="ceremony-pts">+${tier.points}pt</span></div>` +
        `<div class="ceremony-medal-name">${t.icon || '🏆'} ${escapeHtml(t.name)}</div>` +
        `<div class="ceremony-medal-desc">${escapeHtml(t.desc || '')}</div>` +
        `</div></div>`
      );
    }).join('');
    return header + `<div class="medal-ceremony-list">${cards}</div>`;
  }

  function handleGameFinish(winner, isResign) {
    gameOver = true;
    isAiThinking = false;
    currentHintMove = null;
    currentSecondHintMove = null;
    currentExpectedReply = null;
    currentBlunderRisks = [];

    const user = getCurrentUser();
    ensureUser30LevelStats(user);

    const maxLv = getMaxAiLevel();
    const lv = parseInt(document.getElementById('aiLevelSelect') ? document.getElementById('aiLevelSelect').value : '1', 10) || 1;
    const mode = document.getElementById('gameModeSelect') ? document.getElementById('gameModeSelect').value : 'ladder';
    const handicap = mode === 'free'
      ? (document.getElementById('handicapSelect') ? document.getElementById('handicapSelect').value : 'none')
      : 'none';
    if (!user.levelStats[lv]) user.levelStats[lv] = { w: 0, l: 0 };

    if (winner === 'SENTE') {
      user.totalWins = (user.totalWins || 0) + 1;
      user.winStreak = (user.winStreak || 0) + 1;
      user.levelStats[lv].w++;
      if (mode === 'ladder' && lv > (user.LadderCleared || 0)) {
        user.LadderCleared = Math.min(maxLv, lv);
      }

      if (typeof ENGINE.evaluateMatchEndRecords === 'function') {
        const newIds = ENGINE.evaluateMatchEndRecords(user, {
          winner: 'SENTE',
          isResign: Boolean(isResign),
          isPuzzle: false,
          level: lv,
          handicap: handicap,
          moveCount: moveCount,
          usedUndo: usedUndoInGame,
          usedPromote: usedPromoteInGame,
          usedDrop: usedDropInGame,
          lostPlayerPieceCount: lostPlayerPieceCount,
          lostMajorPiece: lostMajorPiece,
          naviCompleted: naviCompletedInMatch
        }) || [];
        newIds.forEach(id => grantRecordTrophy(user, id));
      } else {
        // フォールバック勲章判定
        grantRecordTrophy(user, 'rc_ex_01');
        grantRecordTrophy(user, `rc_lv_${lv}`);
        if (user.levelStats[lv].w >= 3) grantRecordTrophy(user, `rc_lv3w_${lv}`);
        if (!usedUndoInGame) grantRecordTrophy(user, 'rc_ex_02');
        if (moveCount <= 40) grantRecordTrophy(user, 'rc_ex_03');
        if (moveCount <= 25) grantRecordTrophy(user, 'rc_ex_04');
        if (moveCount >= 80) grantRecordTrophy(user, 'rc_ex_05');
        if (lostPlayerPieceCount === 0) grantRecordTrophy(user, 'rc_ex_06');
        if (!lostMajorPiece) grantRecordTrophy(user, 'rc_ex_07');
        if (usedPromoteInGame) grantRecordTrophy(user, 'rc_ex_08');
        if (usedDropInGame) grantRecordTrophy(user, 'rc_ex_09');
        if (user.winStreak >= 3) grantRecordTrophy(user, 'rc_ex_10');
        if (user.winStreak >= 5) grantRecordTrophy(user, 'rc_ex_11');
        if (user.winStreak >= 10) grantRecordTrophy(user, 'rc_ex_12');
        if (user.totalWins >= 3) grantRecordTrophy(user, 'rc_ex_13');
        if (user.totalWins >= 5) grantRecordTrophy(user, 'rc_ex_14');
        if (user.totalWins >= 10) grantRecordTrophy(user, 'rc_ex_15');
        if (user.totalWins >= 20) grantRecordTrophy(user, 'rc_ex_16');
        if (user.totalWins >= 30) grantRecordTrophy(user, 'rc_ex_17');
        if (user.totalWins >= 50) grantRecordTrophy(user, 'rc_ex_18');
        if (user.totalWins >= 100) grantRecordTrophy(user, 'rc_ex_19');
        if (handicap === 'none') grantRecordTrophy(user, 'rc_ex_20');
        if (checkLevelRangeCleared(user, 1, Math.min(10, maxLv))) grantRecordTrophy(user, 'rc_ex_28');
        if (checkLevelRangeCleared(user, 11, Math.min(20, maxLv))) grantRecordTrophy(user, 'rc_ex_29');
        if (checkLevelRangeCleared(user, 1, maxLv)) grantRecordTrophy(user, 'rc_ex_30');
        if (user.trophies.length >= 10) grantRecordTrophy(user, 'rc_ex_21');
        if (user.trophies.length >= 30) grantRecordTrophy(user, 'rc_ex_22');
        if (user.trophies.length >= 50) grantRecordTrophy(user, 'rc_ex_23');
        if (user.trophies.length >= 100) grantRecordTrophy(user, 'rc_ex_24');
        if (user.trophies.length >= 200) grantRecordTrophy(user, 'rc_ex_25');
      }

      user.rankTitle = computeRankTitleSafe(user);
      updateHeaderProfile();
      updateEvalBar();
      updateCpuSpeech('player_win');
      saveAppState();

      safeAudio('playFanfareSound');
      safeVfx('showStamp', '勝利', 'win');
      if (newlyUnlockedInMatch.length > 0) {
        const bestRarity = newlyUnlockedInMatch.some(x => x.rarity === 'legend') ? 'legend'
          : (newlyUnlockedInMatch.some(x => x.rarity === 'gold') ? 'gold' : 'silver');
        safeVfx('emitMedalBurst', bestRarity);
        safeAudio('playMedalSound', bestRarity);
      }
      updateBgmForCurrentState('victory');

      const medalSummary = computeMedalSummarySafe(user.trophies);
      const titleEl = document.getElementById('victoryTitle');
      const subEl = document.getElementById('victorySub');
      const boxEl = document.getElementById('newlyUnlockedBox');
      if (titleEl) titleEl.textContent = '🎉 あっぱれ！あなたの勝ち！';
      if (subEl) {
        subEl.innerHTML =
          `現在の段級位：<strong style="color:#ffd700;">${escapeHtml(user.rankTitle)}</strong>` +
          `（図鑑 ${user.trophies.length}/${TROPHY_CATALOG.length} ／ ${medalSummary.collectorRank.icon} ${medalSummary.totalPoints}pt）`;
      }
      if (boxEl) boxEl.innerHTML = renderNewlyUnlockedMedalsHtml(newlyUnlockedInMatch);

      setTimeout(() => {
        const modal = document.getElementById('victoryModal');
        if (modal) modal.classList.add('active');
      }, 650);
    } else {
      user.totalLosses = (user.totalLosses || 0) + 1;
      user.winStreak = 0;
      user.levelStats[lv].l++;
      updateHeaderProfile();
      updateEvalBar();
      updateCpuSpeech('cpu_win');
      saveAppState();

      safeAudio('playDefeatSound');
      safeVfx('showStamp', isResign ? '投了' : '敗北', isResign ? 'resign' : 'lose');

      const titleEl = document.getElementById('victoryTitle');
      const subEl = document.getElementById('victorySub');
      const boxEl = document.getElementById('newlyUnlockedBox');
      if (titleEl) titleEl.textContent = isResign ? '🏳️ 投了しました' : '😢 おしい！あいての勝ち';
      if (subEl) {
        subEl.textContent = newlyUnlockedInMatch.length > 0
          ? `敗れてしまいましたが、対局中に ${newlyUnlockedInMatch.length} 個の新しい戦法・囲いを解放しました！`
          : 'つぎは「囲い」を作って玉をしっかり守ってから攻めてみよう！';
      }
      if (boxEl) {
        boxEl.innerHTML = newlyUnlockedInMatch.length > 0
          ? renderNewlyUnlockedMedalsHtml(newlyUnlockedInMatch)
          : '';
      }

      setTimeout(() => {
        const modal = document.getElementById('victoryModal');
        if (modal) modal.classList.add('active');
      }, 650);
    }
  }

  /* =========================================================
     17. 擬似3D盤面レンダリング＆駒モーション＆お手本ナビ
     ========================================================= */
  function startFormationNavi(id) {
    const item = getTrophyById(id);
    if (!item || !item.rule || !item.rule.req) return;
    activeFormationNaviId = id;
    const titleEl = document.getElementById('naviTargetTitle');
    if (titleEl) titleEl.textContent = `${item.icon} ${item.name}`;
    const bannerEl = document.getElementById('naviBanner');
    if (bannerEl) bannerEl.classList.add('active');

    safeAudio('playUiSound', 'hint');
    closeModal('guideDetailModal');
    closeModal('trophyModal');
    showToast(`🎯 お手本ナビ「${item.name}」を開始しました！`, 'info');

    const modeEl = document.getElementById('gameModeSelect');
    if (modeEl && modeEl.value === 'puzzle') {
      modeEl.value = 'free';
      onModeOrSettingChange();
    } else {
      updateBgmForCurrentState();
      renderAll();
    }
  }

  function clearFormationNavi() {
    activeFormationNaviId = null;
    const bannerEl = document.getElementById('naviBanner');
    if (bannerEl) bannerEl.classList.remove('active');
    safeAudio('playUiSound', 'cancel');
    renderAll();
  }

  function getPieceSizeClass(type) {
    const def = PIECE_DEFS[type];
    if (def && def.size) {
      return def.size.startsWith('piece-') ? def.size : `piece-${def.size}`;
    }
    if (['OU', 'HI', 'RY', 'KA', 'UM'].includes(type)) return 'piece-lg';
    if (['KI', 'GI', 'NG', 'KE', 'NK', 'KY', 'NY'].includes(type)) return 'piece-md';
    return 'piece-sm';
  }

  function hasSidePieceAtLocal(side, suji, dan, expectedType) {
    const s = side === 'SENTE' ? suji : (10 - suji);
    const d = side === 'SENTE' ? dan : (10 - dan);
    const x = 9 - s;
    const y = d - 1;
    if (x < 0 || x > 8 || y < 0 || y > 8) return false;
    const p = board[y][x];
    if (!p || p.owner !== side) return false;
    if (Array.isArray(expectedType)) return expectedType.includes(p.type);
    return p.type === expectedType;
  }

  function renderAll() {
    const boardEl = document.getElementById('shogiBoard');
    if (!boardEl) return;
    boardEl.innerHTML = '';

    const dirDotsEl = document.getElementById('chkDirDots') || document.getElementById('toggleDirDots');
    const showDots = dirDotsEl ? Boolean(dirDotsEl.checked) : false;
    const showDanger = document.getElementById('chkDangerAssist') ? document.getElementById('chkDangerAssist').checked : true;
    const mode = document.getElementById('gameModeSelect') ? document.getElementById('gameModeSelect').value : 'ladder';

    if (showDanger && !gameOver && mode !== 'puzzle' && typeof ENGINE.checkPlayerBlunderRisk === 'function') {
      const rawRisks = ENGINE.checkPlayerBlunderRisk(board, hands) || [];
      currentBlunderRisks = rawRisks;
    } else {
      currentBlunderRisks = [];
    }

    const blunderMap = {};
    currentBlunderRisks.forEach(r => {
      blunderMap[`${r.x},${r.y}`] = r;
    });

    const moveMap = {};
    validMoves.forEach(m => {
      const key = `${m.toX},${m.toY}`;
      if (!moveMap[key]) moveMap[key] = m;
    });

    const naviMap = {};
    if (activeFormationNaviId) {
      const navItem = getTrophyById(activeFormationNaviId);
      if (navItem && navItem.rule && navItem.rule.req) {
        navItem.rule.req.forEach(([suji, dan, pType]) => {
          const nx = 9 - suji;
          const ny = dan - 1;
          const done = hasSidePieceAtLocal('SENTE', suji, dan, pType);
          naviMap[`${nx},${ny}`] = { pType, done };
        });
      }
    }

    let animatedPieceEl = null;

    for (let y = 0; y < 9; y++) {
      for (let x = 0; x < 9; x++) {
        const cell = document.createElement('div');
        cell.className = 'cell';
        if ((x === 3 || x === 6) && (y === 3 || y === 6)) cell.classList.add('star-dot');
        if (lastMove && lastMove.x === x && lastMove.y === y) cell.classList.add('last-move');
        if (highlightedKifuCell && highlightedKifuCell.x === x && highlightedKifuCell.y === y) {
          cell.classList.add('kifu-highlight');
        }
        if (selected && selected.from === 'board' && selected.x === x && selected.y === y) {
          cell.classList.add('selected-cell');
        }

        // 二択指南ハイライト（第1候補：本命 / 第2候補：次善）
        if (currentHintMove) {
          if (!isDropMove(currentHintMove) && currentHintMove.fromX === x && currentHintMove.fromY === y) {
            cell.classList.add('hint-move', 'advice-from');
          }
          if (currentHintMove.toX === x && currentHintMove.toY === y) {
            cell.classList.add('hint-move', 'advice-to');
            const hintBadge = document.createElement('div');
            hintBadge.className = 'cell-badge badge-hint-best';
            hintBadge.textContent = '💡好手';
            cell.appendChild(hintBadge);
          }
        }

        if (currentSecondHintMove) {
          if (!isDropMove(currentSecondHintMove) && currentSecondHintMove.fromX === x && currentSecondHintMove.fromY === y) {
            cell.classList.add('hint-second-from');
          }
          if (currentSecondHintMove.toX === x && currentSecondHintMove.toY === y) {
            cell.classList.add('hint-second-to');
            const subBadge = document.createElement('div');
            const isSameDest = currentHintMove && currentHintMove.toX === x && currentHintMove.toY === y;
            subBadge.className = 'cell-badge badge-hint-second' + (isSameDest ? ' pos-bottom' : '');
            subBadge.textContent = '🥈次善';
            cell.appendChild(subBadge);
          }
        }

        // 見落としセーフティ警告バッジ
        if (blunderMap[`${x},${y}`]) {
          cell.classList.add('blunder-risk-cell');
          const warnBadge = document.createElement('div');
          warnBadge.className = 'cell-badge badge-blunder';
          warnBadge.textContent = '⚠️狙われ中';
          cell.appendChild(warnBadge);
        }

        // 移動可能マス
        const vm = moveMap[`${x},${y}`];
        if (vm) {
          cell.classList.add('valid-move');
          if (vm.danger) cell.classList.add('danger-move');
        }

        // お手本ナビ枠
        const navTarget = naviMap[`${x},${y}`];
        if (navTarget) {
          const ghost = document.createElement('div');
          ghost.className = 'navi-ghost' + (navTarget.done ? ' done' : '');
          const pKanji = navTarget.pType === 'OU' ? '玉' : (PIECE_DEFS[navTarget.pType] ? PIECE_DEFS[navTarget.pType].kanji : navTarget.pType);
          ghost.innerHTML = `<span class="navi-ghost-label">${navTarget.done ? '✓' + pKanji : '目標:' + pKanji}</span>`;
          cell.appendChild(ghost);
        }

        // 御蔵島黄楊の盛上駒レンダリング
        const p = board[y][x];
        if (p) {
          const def = PIECE_DEFS[p.type] || { kanji: p.type, steps: [], slides: [] };
          const sizeClass = getPieceSizeClass(p.type);
          const sideClass = p.owner === 'GOTE' ? 'gote' : 'sente';
          const promClass = def.base ? ' promoted' : '';
          const dispKanji = (p.type === 'OU') ? (p.owner === 'SENTE' ? '玉' : '王') : def.kanji;

          const pEl = document.createElement('div');
          pEl.className = `piece ${sideClass} ${sizeClass}${promClass}`;

          const thicknessEl = document.createElement('span');
          thicknessEl.className = 'piece-thickness';
          thicknessEl.setAttribute('aria-hidden', 'true');
          pEl.appendChild(thicknessEl);

          const faceEl = document.createElement('span');
          faceEl.className = 'piece-face';
          faceEl.setAttribute('aria-hidden', 'true');
          pEl.appendChild(faceEl);

          const labelWrap = document.createElement('span');
          labelWrap.className = 'piece-inner piece-label-wrap';
          labelWrap.innerHTML = `<span class="piece-kanji">${dispKanji}</span>`;
          pEl.appendChild(labelWrap);

          if (showDots) {
            pEl.appendChild(buildDirectionDots(p.type));
          }
          cell.appendChild(pEl);

          if (pendingMoveAnim && pendingMoveAnim.toX === x && pendingMoveAnim.toY === y) {
            animatedPieceEl = pEl;
          }
        }

        cell.onclick = (function (cx, cy) {
          return function () { onCellClick(cx, cy); };
        })(x, y);
        boardEl.appendChild(cell);
      }
    }

    renderHand('SENTE', 'playerHand', true);
    renderHand('GOTE', 'cpuHand', false);

    // 擬似3D駒飛来・成りフリップ・VFX連動の実行
    if (pendingMoveAnim && animatedPieceEl) {
      const anim = pendingMoveAnim;
      pendingMoveAnim = null;
      runPieceMoveAnimationAndVfx(animatedPieceEl, anim);
    } else {
      pendingMoveAnim = null;
    }

    const turnTextEl = document.getElementById('turnText');
    if (turnTextEl) {
      turnTextEl.textContent = gameOver
        ? '🏁 対局終了'
        : (turn === 'SENTE' ? '▲ あなたの番です' : '⏳ あいてが真剣に読んでいます...');
    }
  }

  function runPieceMoveAnimationAndVfx(pieceEl, anim) {
    const dest = getCellCenterScreenCoords(anim.toX, anim.toY);
    let dx = 0;
    let dy = anim.side === 'SENTE' ? 42 : -42;

    if (!anim.isDrop && typeof anim.fromX === 'number' && typeof anim.fromY === 'number') {
      const src = getCellCenterScreenCoords(anim.fromX, anim.fromY);
      dx = src.x - dest.x;
      dy = src.y - dest.y;
    }

    if (typeof pieceEl.animate === 'function') {
      try {
        const keyframes = anim.promote
          ? [
            { transform: `translate(${dx}px, ${dy}px) translateY(-14px) scale(1.14) rotateY(0deg)`, opacity: 0.9 },
            { transform: `translate(0px, 0px) translateY(-10px) scale(1.18) rotateY(180deg)`, offset: 0.65 },
            { transform: `translate(0px, 0px) translateY(0px) scale(1) rotateY(360deg)`, opacity: 1 }
          ]
          : [
            { transform: `translate(${dx}px, ${dy}px) translateY(-12px) scale(1.12)`, opacity: 0.92 },
            { transform: `translate(0px, 0px) translateY(-2px) scale(1.03)`, offset: 0.8 },
            { transform: `translate(0px, 0px) translateY(0px) scale(1)`, opacity: 1 }
          ];
        pieceEl.animate(keyframes, {
          duration: anim.promote ? 340 : 185,
          easing: 'cubic-bezier(0.22, 1, 0.36, 1)'
        });
      } catch (e) {
        // アニメーション非対応ブラウザは無視
      }
    }

    // 着地タイミングでVFX発火
    setTimeout(() => {
      const impactIntensity = anim.isCheck ? 'check' : (anim.isMajorPromo || anim.promote ? 'strong' : (anim.isCapture ? 'capture' : 'normal'));
      safeVfx('emitKomaImpact', dest.x, dest.y, impactIntensity);
      if (anim.promote) {
        safeVfx('emitPromoteBurst', dest.x, dest.y, anim.isMajorPromo);
      }
      if (anim.isCheck) {
        const oppSide = anim.side === 'SENTE' ? 'GOTE' : 'SENTE';
        const oppKing = ENGINE.findKing(board, oppSide);
        if (oppKing) {
          const kingPos = getCellCenterScreenCoords(oppKing.x, oppKing.y);
          safeVfx('emitCheckFlash', kingPos.x, kingPos.y);
        }
      }
    }, 110);
  }

  function buildDirectionDots(type) {
    const def = PIECE_DEFS[type] || { steps: [], slides: [] };
    const wrap = document.createElement('div');
    wrap.className = 'dir-dots';
    const dirKey = (dx, dy) => {
      if (dx === 0 && dy < 0) return 'd-u';
      if (dx < 0 && dy < 0) return 'd-ul';
      if (dx > 0 && dy < 0) return 'd-ur';
      if (dx < 0 && dy === 0) return 'd-l';
      if (dx > 0 && dy === 0) return 'd-r';
      if (dx === 0 && dy > 0) return 'd-d';
      if (dx < 0 && dy > 0) return 'd-dl';
      if (dx > 0 && dy > 0) return 'd-dr';
      return null;
    };
    (def.steps || []).forEach(([dx, dy]) => {
      const k = dirKey(dx, dy);
      if (k) {
        const d = document.createElement('span');
        d.className = `dir-dot ${k}`;
        wrap.appendChild(d);
      }
    });
    (def.slides || []).forEach(([dx, dy]) => {
      const k = dirKey(dx, dy);
      if (k) {
        const d = document.createElement('span');
        d.className = `dir-dot slide ${k}`;
        wrap.appendChild(d);
      }
    });
    return wrap;
  }

  function renderHand(side, containerId, clickable) {
    const el = document.getElementById(containerId);
    if (!el) return;
    el.innerHTML = '';

    ['HI', 'KA', 'KI', 'GI', 'KE', 'KY', 'FU'].forEach(t => {
      const count = (hands[side] && hands[side][t]) || 0;
      if (count <= 0) return;
      const isSelected = clickable && selected && selected.from === 'hand' && selected.type === t;
      const isBestHintHand = clickable && currentHintMove && isDropMove(currentHintMove) && getDropPieceType(currentHintMove) === t;
      const isSecondHintHand = clickable && currentSecondHintMove && isDropMove(currentSecondHintMove) && getDropPieceType(currentSecondHintMove) === t;

      const kanji = PIECE_DEFS[t] ? PIECE_DEFS[t].kanji : t;
      const item = document.createElement('div');
      item.className = 'hand-piece' +
        (isSelected ? ' selected' : '') +
        (isBestHintHand ? ' hint-hand hint-hand-best' : '') +
        (isSecondHintHand ? ' hint-hand hint-hand-second' : '');
      item.innerHTML =
        `<span class="piece-thickness" aria-hidden="true"></span>` +
        `<span class="piece-face" aria-hidden="true"></span>` +
        `<span class="piece-label-wrap hand-label-wrap"><span class="hand-kanji">${kanji}</span></span>` +
        `<span class="hand-count">×${count}</span>`;

      if (clickable) {
        item.onclick = function () { onHandPieceClick(t); };
      }

      if (pendingHandPop && pendingHandPop.side === side && pendingHandPop.type === t) {
        item.classList.add('hand-piece-pop');
        pendingHandPop = null;
      }

      el.appendChild(item);
    });
  }

  /* =========================================================
     18. 全320種 大コレクション図鑑＆新メダルショーケースUI
     ========================================================= */
  function openTrophyModal() {
    unlockAudioOnce();
    safeAudio('playUiSound', 'page');

    const u = getCurrentUser();
    ensureUser30LevelStats(u);
    u.rankTitle = computeRankTitleSafe(u);

    const maxLv = getMaxAiLevel();
    const totalCatalog = TROPHY_CATALOG.length;
    const medalSummary = computeMedalSummarySafe(u.trophies);

    const cabNameEl = document.getElementById('cabinetUserName');
    if (cabNameEl) cabNameEl.textContent = `${u.avatar} ${u.name}`;

    const totalGames = (u.totalWins || 0) + (u.totalLosses || 0);
    const winRate = totalGames > 0 ? Math.round((u.totalWins / totalGames) * 100) : 0;

    const statsEl = document.getElementById('statsOverview');
    if (statsEl) {
      statsEl.innerHTML =
        `<div class="stat-tile"><div class="stat-tile-label">現在の段級位</div><div class="stat-tile-value">${escapeHtml(u.rankTitle)}</div></div>` +
        `<div class="stat-tile"><div class="stat-tile-label">勝ち抜き到達</div><div class="stat-tile-value">Lv.${Math.min(maxLv, (u.LadderCleared || 0) + 1)} / ${maxLv}</div></div>` +
        `<div class="stat-tile"><div class="stat-tile-label">通算成績</div><div class="stat-tile-value">${u.totalWins}勝 ${u.totalLosses}敗 (${winRate}%)</div></div>` +
        `<div class="stat-tile"><div class="stat-tile-label">詰将棋クリア</div><div class="stat-tile-value">${(u.clearedPuzzles || []).length} / ${TSUME_PUZZLES.length}問</div></div>`;
    }

    const medalBarEl = document.getElementById('medalCounterBar');
    if (medalBarEl) {
      const c = medalSummary.counts;
      const sheetUrl = ASSET_PATHS.images.medalsSheet || 'assets/images/medals_sheet.png';
      medalBarEl.innerHTML =
        `<div class="medal-rank-pill"><span class="medal-rank-icon">${medalSummary.collectorRank.icon}</span>` +
        `<div><div class="medal-rank-label">コレクター称号</div><div class="medal-rank-name">${escapeHtml(medalSummary.collectorRank.title)}（${medalSummary.totalPoints}pt）</div></div></div>` +
        `<div class="medal-tier-counters">` +
        `<div class="medal-tier-item tier-bronze"><span class="medal-mini-sprite" style="background-image:url('${sheetUrl}');background-size:400% 200%;background-position:0% 0%;"></span>銅 <strong>${c.bronze}</strong></div>` +
        `<div class="medal-tier-item tier-silver"><span class="medal-mini-sprite" style="background-image:url('${sheetUrl}');background-size:400% 200%;background-position:33.3333% 0%;"></span>銀 <strong>${c.silver}</strong></div>` +
        `<div class="medal-tier-item tier-gold"><span class="medal-mini-sprite" style="background-image:url('${sheetUrl}');background-size:400% 200%;background-position:66.6667% 0%;"></span>金 <strong>${c.gold}</strong></div>` +
        `<div class="medal-tier-item tier-legend"><span class="medal-mini-sprite" style="background-image:url('${sheetUrl}');background-size:400% 200%;background-position:100% 0%;"></span>極 <strong>${c.legend}</strong></div>` +
        `</div>`;
    }

    const unlockedCount = u.trophies.length;
    const pct = totalCatalog > 0 ? Math.round((unlockedCount / totalCatalog) * 100) : 0;
    const barEl = document.getElementById('trophyProgressBar');
    if (barEl) barEl.style.width = `${pct}%`;
    const txtEl = document.getElementById('trophyProgressText');
    if (txtEl) {
      txtEl.textContent = `全${totalCatalog}種 コレクション達成率：${unlockedCount} / ${totalCatalog} 獲得 (${pct}%)`;
    }

    updateCategoryTabCounts();
    renderTrophyCabinet();
    const modal = document.getElementById('trophyModal');
    if (modal) modal.classList.add('active');
    updateBgmForCurrentState('trophy');
  }

  function setCollectionFilter(cat) {
    safeAudio('playUiSound', 'click');
    currentCollectionFilter = cat;
    const buttons = document.querySelectorAll('#catTabs .cat-tab');
    const order = ['ALL', 'IBISHA', 'FURIBISHA', 'KAKOI', 'TESUJI', 'RECORD'];
    buttons.forEach((btn, idx) => {
      if (order[idx] === cat) btn.classList.add('active');
      else btn.classList.remove('active');
    });
    renderTrophyCabinet();
  }

  function renderTrophyCabinet() {
    const u = getCurrentUser();
    const searchEl = document.getElementById('collectionSearch');
    const query = searchEl ? searchEl.value.trim() : '';
    const onlyUnlockedEl = document.getElementById('chkOnlyUnlocked');
    const onlyUnlocked = onlyUnlockedEl ? onlyUnlockedEl.checked : false;

    const filtered = TROPHY_CATALOG.filter(t => {
      if (currentCollectionFilter !== 'ALL' && t.cat !== currentCollectionFilter) return false;
      if (onlyUnlocked && !u.trophies.includes(t.id)) return false;
      if (query && !t.name.includes(query) && !(t.desc || '').includes(query)) return false;
      return true;
    });

    const cab = document.getElementById('trophyCabinet');
    if (!cab) return;

    if (filtered.length === 0) {
      cab.innerHTML = '<div class="cabinet-empty">条件に一致するコレクションがありません</div>';
      return;
    }

    const sheetUrl = ASSET_PATHS.images.medalsSheet || 'assets/images/medals_sheet.png';
    cab.innerHTML = filtered.map(t => {
      const isUnlocked = u.trophies.includes(t.id);
      const rarity = t.rarity || 'bronze';
      const tier = MEDAL_TIERS[rarity] || { spriteIdx: 0, points: 1 };
      const medalIdx = typeof t.medalSpriteIdx === 'number' ? t.medalSpriteIdx : tier.spriteIdx;
      const emblemIdx = typeof t.emblemSpriteIdx === 'number' ? t.emblemSpriteIdx : medalIdx;
      const medalBgPos = getMedalSpriteBgPos(medalIdx);
      const emblemBgPos = getMedalSpriteBgPos(emblemIdx);
      const shimmerCls = (isUnlocked && (rarity === 'gold' || rarity === 'legend')) ? ' has-shimmer' : '';

      return (
        `<div class="trophy-slot ${isUnlocked ? 'unlocked rarity-' + rarity : 'locked'}${shimmerCls}" onclick="showCollectionGuide('${t.id}')">` +
        `<div class="trophy-slot-top">` +
        `<span class="rarity-badge r-${rarity}">${escapeHtml(t.rarityLabel || getRarityLabel(rarity))}</span>` +
        `<span class="trophy-pt-tag">+${t.medalPoints || tier.points}pt</span>` +
        `</div>` +
        `<div class="trophy-medal-visual">` +
        `<div class="trophy-medal-sprite" style="background-image:url('${sheetUrl}');background-size:400% 200%;background-position:${medalBgPos};"></div>` +
        (emblemIdx !== medalIdx
          ? `<div class="trophy-emblem-mini" style="background-image:url('${sheetUrl}');background-size:400% 200%;background-position:${emblemBgPos};"></div>`
          : '') +
        (!isUnlocked ? '<span class="trophy-lock-mark">🔒</span>' : '') +
        `</div>` +
        `<div class="trophy-name">${t.icon || ''} ${escapeHtml(t.name)}</div>` +
        `<div class="trophy-desc">${escapeHtml(t.desc || '')}</div>` +
        `</div>`
      );
    }).join('');
  }

  function showCollectionGuide(id) {
    const t = getTrophyById(id);
    if (!t) return;
    safeAudio('playUiSound', 'click');

    const u = getCurrentUser();
    const isUnlocked = u.trophies.includes(t.id);
    const rarity = t.rarity || 'bronze';
    const tier = MEDAL_TIERS[rarity] || { name: '銅メダル', points: 1, spriteIdx: 0 };
    const emblem = CATEGORY_EMBLEMS[t.cat] || { name: '道場勲章', icon: '🏆' };
    const sheetUrl = ASSET_PATHS.images.medalsSheet || 'assets/images/medals_sheet.png';
    const medalBgPos = getMedalSpriteBgPos(typeof t.medalSpriteIdx === 'number' ? t.medalSpriteIdx : tier.spriteIdx);

    let howToHtml = '<div class="guide-howto-text">対局中または勝利時に条件を満たすと解放されます！</div>';
    let naviBtnHtml = '';

    if (t.rule && t.rule.req) {
      const kanjiDan = ['', '一', '二', '三', '四', '五', '六', '七', '八', '九'];
      const coords = t.rule.req.map(([suji, dan, pType]) => {
        const pName = pType === 'OU' ? '玉' : (PIECE_DEFS[pType] ? PIECE_DEFS[pType].kanji : pType);
        return `<span class="guide-coord-chip">📍 <strong>${suji}${kanjiDan[dan]}</strong> に <strong>【${escapeHtml(pName)}】</strong></span>`;
      }).join(' ');
      howToHtml =
        `<div class="guide-coords-box">` +
        `<div class="guide-coords-title">🎯 発動する駒の配置（お手本座標）</div>` +
        `<div class="guide-coords-list">${coords}</div>` +
        `</div>`;
      naviBtnHtml = `<button class="btn btn-trophy" onclick="startFormationNavi('${t.id}')">🎯 盤面でお手本ナビ開始！</button>`;
    }

    const contentEl = document.getElementById('guideDetailContent');
    if (contentEl) {
      contentEl.innerHTML =
        `<div class="guide-status-tag ${isUnlocked ? 'unlocked' : 'locked'}">${isUnlocked ? '🎉 獲得済みメダル' : '🔒 未獲得メダル'}</div>` +
        `<div class="guide-medal-hero ${isUnlocked ? 'unlocked rarity-' + rarity : 'locked'}">` +
        `<div class="guide-medal-sprite" style="background-image:url('${sheetUrl}');background-size:400% 200%;background-position:${medalBgPos};"></div>` +
        `</div>` +
        `<div class="guide-badges-row">` +
        `<span class="rarity-badge r-${rarity}">${escapeHtml(t.rarityLabel || getRarityLabel(rarity))}</span>` +
        `<span class="guide-cat-pill">${emblem.icon} ${escapeHtml(emblem.name)}</span>` +
        `<span class="guide-pt-pill">+${t.medalPoints || tier.points}pt</span>` +
        `</div>` +
        `<div class="guide-title">${t.icon || ''} ${escapeHtml(t.name)}</div>` +
        `<div class="guide-desc">${escapeHtml(t.desc || '')}</div>` +
        howToHtml +
        `<div class="guide-actions">${naviBtnHtml}<button class="btn btn-secondary" onclick="closeModal('guideDetailModal')">閉じる</button></div>`;
    }

    const modal = document.getElementById('guideDetailModal');
    if (modal) modal.classList.add('active');
  }

  /* =========================================================
     19. ユーザープロファイル管理モーダル
     ========================================================= */
  function openProfileModal() {
    unlockAudioOnce();
    safeAudio('playUiSound', 'page');
    renderProfileList();
    renderAvatarPicker();
    const modal = document.getElementById('profileModal');
    if (modal) modal.classList.add('active');
  }

  function renderProfileList() {
    const container = document.getElementById('userListContainer');
    if (!container) return;
    const totalCatalog = TROPHY_CATALOG.length;

    container.innerHTML = appData.users.map(u => {
      ensureUser30LevelStats(u);
      const isCurrent = u.id === appData.currentUserId;
      const rank = computeRankTitleSafe(u);
      const ms = computeMedalSummarySafe(u.trophies);
      return (
        `<div class="user-card ${isCurrent ? 'active-user' : ''}" onclick="switchUser('${u.id}')">` +
        `<div class="user-card-left">` +
        `<span class="user-card-avatar">${u.avatar}</span>` +
        `<div>` +
        `<div class="user-card-name">${escapeHtml(u.name)} ${isCurrent ? '✓' : ''}</div>` +
        `<div class="user-card-meta">${escapeHtml(rank)} / 🏆${u.trophies.length}/${totalCatalog} / ${ms.collectorRank.icon}${ms.totalPoints}pt</div>` +
        `</div></div>` +
        (appData.users.length > 1
          ? `<button class="btn btn-secondary btn-xs" onclick="event.stopPropagation(); deleteUser('${u.id}')">削除</button>`
          : '') +
        `</div>`
      );
    }).join('');
  }

  function renderAvatarPicker() {
    const picker = document.getElementById('avatarPicker');
    if (!picker) return;
    picker.innerHTML = AVATAR_OPTIONS.map(av =>
      `<span class="avatar-opt ${av === selectedNewAvatar ? 'selected' : ''}" onclick="selectNewAvatar('${av}')">${av}</span>`
    ).join('');
  }

  function selectNewAvatar(av) {
    selectedNewAvatar = av;
    safeAudio('playUiSound', 'click');
    renderAvatarPicker();
  }

  function switchUser(id) {
    safeAudio('playUiSound', 'click');
    appData.currentUserId = id;
    updateHeaderProfile();
    saveAppState();
    closeModal('profileModal');
    startNewGame();
    const u = getCurrentUser();
    showToast(`${u.avatar} ${u.name} に切り替えました`, 'info');
  }

  function createNewUser() {
    const input = document.getElementById('newUserNameInput');
    const name = input ? input.value.trim() : '';
    if (!name) {
      safeAudio('playUiSound', 'warn');
      showToast('プレイヤーのなまえを入力してください！', 'warn');
      if (input) input.focus();
      return;
    }
    const newId = 'u_' + Date.now();
    const newUser = createDefaultUser(newId, name, selectedNewAvatar);
    ensureUser30LevelStats(newUser);
    appData.users.push(newUser);
    appData.currentUserId = newId;
    if (input) input.value = '';
    updateHeaderProfile();
    saveAppState();
    renderProfileList();
    closeModal('profileModal');
    startNewGame();
    safeAudio('playUiSound', 'click');
    showToast(`${newUser.avatar} ${newUser.name} を作成しました！`, 'success');
  }

  function deleteUser(id) {
    if (appData.users.length <= 1) return;
    const target = appData.users.find(u => u.id === id);
    if (!target) return;

    showConfirmModal(
      '🗑️ プレイヤーデータの削除',
      `「${target.name}」の対局記録とコレクションを完全に削除しますか？`,
      function () {
        appData.users = appData.users.filter(u => u.id !== id);
        if (appData.currentUserId === id) {
          appData.currentUserId = appData.users[0].id;
        }
        updateHeaderProfile();
        saveAppState();
        renderProfileList();
        startNewGame();
        showToast(`「${target.name}」のデータを削除しました`, 'info');
      },
      '削除する',
      'キャンセル'
    );
  }

  function closeModal(id) {
    const el = document.getElementById(id);
    if (el) el.classList.remove('active');
    if (id === 'trophyModal' || id === 'victoryModal') {
      updateBgmForCurrentState();
    }
  }

  /* =========================================================
     20. 起動初期化＆グローバルAPI公開
     ========================================================= */
  function bootstrapApp() {
    initAiWorker();
    bindAudioUnlockListeners();
    bindAudioControlEvents();
    bindConfirmModalEvents();
    bindSaveIoEvents();

    const vfxCanvas = document.getElementById('vfxCanvas');
    if (vfxCanvas) {
      safeVfx('init', vfxCanvas);
    }

    const resignBtn = document.getElementById('btnResign');
    if (resignBtn) {
      resignBtn.addEventListener('click', requestResign);
    }

    syncAudioControlsUI();
    populateSelectors();
    loadAppState();
    startNewGame();
  }

  // index.html のインラインハンドラ互換エクスポート
  window.openProfileModal = openProfileModal;
  window.openTrophyModal = openTrophyModal;
  window.closeModal = closeModal;
  window.switchToPuzzleMode = switchToPuzzleMode;
  window.onModeOrSettingChange = onModeOrSettingChange;
  window.startNewGame = startNewGame;
  window.startSelectedPuzzle = startSelectedPuzzle;
  window.showPuzzleHint = showPuzzleHint;
  window.nextPuzzle = nextPuzzle;
  window.renderAll = renderAll;
  window.toggleLargeBoard = toggleLargeBoard;
  window.requestAiHint = requestAiHint;
  window.undoMove = undoMove;
  window.requestResign = requestResign;
  window.clearFormationNavi = clearFormationNavi;
  window.setCollectionFilter = setCollectionFilter;
  window.renderTrophyCabinet = renderTrophyCabinet;
  window.showCollectionGuide = showCollectionGuide;
  window.startFormationNavi = startFormationNavi;
  window.switchUser = switchUser;
  window.createNewUser = createNewUser;
  window.deleteUser = deleteUser;
  window.selectNewAvatar = selectNewAvatar;
  window.resolvePromotion = resolvePromotion;
  window.exportSaveDataJson = exportSaveDataJson;
  window.triggerImportSaveData = triggerImportSaveData;
  window.showToast = showToast;
  window.showConfirmModal = showConfirmModal;
  window.toggleAudioMute = toggleAudioMute;
  window.onBgmVolumeChange = onBgmVolumeChange;
  window.onSeVolumeChange = onSeVolumeChange;

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', bootstrapApp);
  } else {
    bootstrapApp();
  }
})(window, document);
