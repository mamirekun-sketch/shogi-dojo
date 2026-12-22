/* =========================================================
   極・木製将棋道場 - コアロジック＆30段階ハイブリッドAIエンジン (js/engine.js)
   - DOM非依存の純粋ロジック（ブラウザ window / Web Worker self 両対応）
   - 将棋ルール（二歩・打ち歩詰め除外・成り・ハンデ初期盤面）
   - 利きマップ・SEE（静的交換評価）・3要素評価関数・Zobrist置換表・1〜5手即詰みソルバー
   - タイムアウト汚染完全防止 反復深化探索・静止探索・危機察知型10戦型定跡
   - 二択指南＆予想応手・うっかり見落としセーフティ・日本語棋譜生成・投了処理
   - 全320種コレクション判定・メダル集計・コレクター称号・セーブデータ検証＆マイグレーション
   ========================================================= */
(function (root) {
  'use strict';

  const DATA = root.SHOGI_DATA || {};
  const PIECE_DEFS = DATA.PIECE_DEFS || root.PIECE_DEFS || {};
  const PIECE_PST = DATA.PIECE_PST || root.PIECE_PST || {};
  const AI_LEVELS = DATA.AI_LEVELS || root.AI_LEVELS || {};
  const AI_OPENING_BOOKS = DATA.AI_OPENING_BOOKS || root.AI_OPENING_BOOKS || {};
  const TROPHY_CATALOG = DATA.TROPHY_CATALOG || root.TROPHY_CATALOG || [];
  const TROPHY_BY_ID = DATA.TROPHY_BY_ID || TROPHY_CATALOG.reduce(function (acc, item) {
    acc[item.id] = item;
    return acc;
  }, {});
  const MEDAL_TIERS = DATA.MEDAL_TIERS || {
    bronze: { id: 'bronze', points: 1 },
    silver: { id: 'silver', points: 3 },
    gold: { id: 'gold', points: 5 },
    legend: { id: 'legend', points: 10 }
  };
  const MEDAL_COLLECTOR_RANKS = DATA.MEDAL_COLLECTOR_RANKS || [
    { minPoints: 0, title: '入門コレクター', icon: '🥉' }
  ];
  const TSUME_PUZZLES = DATA.TSUME_PUZZLES || root.TSUME_PUZZLES || [];
  const AVATAR_OPTIONS = DATA.AVATAR_OPTIONS || root.AVATAR_OPTIONS || ['🐣'];

  const ZENKAKU_SUJI = ['', '１', '２', '３', '４', '５', '６', '７', '８', '９'];
  const KANJI_DAN = ['', '一', '二', '三', '四', '五', '六', '七', '八', '九'];

  function nowMs() {
    if (typeof performance !== 'undefined' && typeof performance.now === 'function') {
      return performance.now();
    }
    return Date.now();
  }

  function isDropMove(move) {
    return Boolean(move && (move.isDrop === true || move.from === 'hand'));
  }

  function getMoveDropType(move) {
    if (!move) return 'FU';
    return move.dropType || move.type || 'FU';
  }

  /* =========================================================
     1. 位置評価テーブル（フォールバック内蔵）＆ 定跡フォールバック
     ========================================================= */
  const FALLBACK_PROMOTED_GOLD_PST = [
    [34, 42, 48, 56, 60, 56, 48, 42, 34],
    [36, 46, 54, 62, 66, 62, 54, 46, 36],
    [30, 40, 48, 56, 60, 56, 48, 40, 30],
    [22, 30, 38, 44, 48, 44, 38, 30, 22],
    [14, 20, 26, 32, 36, 32, 26, 20, 14],
    [10, 16, 20, 24, 26, 24, 20, 16, 10],
    [ 8, 14, 18, 20, 22, 20, 18, 14,  8],
    [ 6, 12, 16, 18, 18, 18, 16, 12,  6],
    [ 4,  8, 12, 14, 14, 14, 12,  8,  4]
  ];

  const AI_FALLBACK_OPENINGS = {
    IBISHA:     [[8,3,8,4,'FU'],[8,4,8,5,'FU'],[3,3,3,4,'FU'],[4,1,4,2,'GI'],[6,1,6,2,'KI'],[3,1,3,2,'KI'],[5,1,4,1,'OU'],[4,1,3,1,'OU'],[7,1,7,2,'GI']],
    FURIBISHA:  [[3,3,3,4,'FU'],[4,3,4,4,'FU'],[8,2,4,2,'HI'],[7,1,7,2,'GI'],[5,1,6,2,'OU'],[6,2,7,2,'OU'],[7,2,8,2,'OU'],[6,1,7,2,'KI'],[4,1,3,2,'KI']],
    SHIKEN:     [[3,3,3,4,'FU'],[4,3,4,4,'FU'],[8,2,4,2,'HI'],[7,1,7,2,'GI'],[5,1,6,2,'OU'],[6,2,7,2,'OU'],[7,2,8,2,'OU'],[6,1,7,2,'KI'],[4,1,5,2,'KI']],
    SANGEN:     [[3,3,3,4,'FU'],[3,4,3,5,'FU'],[8,2,3,2,'HI'],[7,1,7,2,'GI'],[5,1,6,2,'OU'],[6,2,7,2,'OU'],[7,2,8,2,'OU'],[6,1,7,2,'KI'],[3,2,3,4,'HI']],
    SANKEN:     [[3,3,3,4,'FU'],[3,4,3,5,'FU'],[8,2,3,2,'HI'],[7,1,7,2,'GI'],[5,1,6,2,'OU'],[6,2,7,2,'OU'],[7,2,8,2,'OU'],[6,1,7,2,'KI'],[3,2,3,4,'HI']],
    MUKAIBISHA: [[3,3,3,4,'FU'],[8,2,2,2,'HI'],[7,1,7,2,'GI'],[5,1,6,2,'OU'],[6,2,7,2,'OU'],[7,2,8,2,'OU'],[6,1,7,2,'KI']],
    NAKABISHA:  [[3,3,3,4,'FU'],[5,3,5,4,'FU'],[8,2,5,2,'HI'],[5,4,5,5,'FU'],[7,1,7,2,'GI'],[5,1,6,2,'OU'],[6,2,7,2,'OU'],[7,2,8,2,'OU'],[6,1,7,2,'KI']],
    YAGURA:     [[8,3,8,4,'FU'],[3,3,3,4,'FU'],[3,1,3,2,'GI'],[4,1,4,2,'KI'],[3,2,3,3,'GI'],[4,2,4,3,'KI'],[5,1,4,1,'OU'],[4,1,3,1,'OU'],[3,1,2,2,'OU'],[7,1,7,2,'GI']],
    ANAGUMA:    [[3,3,3,4,'FU'],[4,3,4,4,'FU'],[8,2,4,2,'HI'],[5,1,6,2,'OU'],[6,2,7,2,'OU'],[7,2,8,2,'OU'],[9,1,9,2,'KY'],[8,2,9,1,'OU'],[7,1,8,2,'GI'],[6,1,7,1,'KI']],
    KAKUGAWARI: [[8,3,8,4,'FU'],[8,4,8,5,'FU'],[3,3,3,4,'FU'],[4,1,3,2,'KI'],[3,1,4,2,'GI'],[7,1,7,2,'GI'],[7,2,6,3,'GI'],[5,3,5,4,'FU'],[6,3,5,3,'GI']],
    MIGIGYOKU:  [[8,3,8,4,'FU'],[3,3,3,4,'FU'],[7,1,7,2,'GI'],[6,1,6,2,'KI'],[7,3,7,4,'FU'],[7,2,6,3,'GI'],[5,1,6,1,'OU'],[6,1,7,2,'OU'],[4,1,3,2,'KI']],
    MASTER:     [[8,3,8,4,'FU'],[8,4,8,5,'FU'],[3,3,3,4,'FU'],[4,1,3,2,'KI'],[3,1,4,2,'GI'],[7,1,7,2,'GI'],[4,2,3,3,'GI'],[6,1,5,2,'KI'],[5,1,4,1,'OU'],[4,1,3,1,'OU']]
  };

  function getPstBonus(type, x, y, owner) {
    const py = owner === 'SENTE' ? y : (8 - y);
    const px = owner === 'SENTE' ? x : (8 - x);
    if (PIECE_PST && PIECE_PST[type] && PIECE_PST[type][py]) {
      return PIECE_PST[type][py][px] || 0;
    }
    if (type === 'TO' || type === 'NY' || type === 'NK' || type === 'NG') {
      return FALLBACK_PROMOTED_GOLD_PST[py][px] || 0;
    }
    return 0;
  }

  /* =========================================================
     2. 基本盤面操作・合法手生成エンジン
     ========================================================= */
  function createInitialBoard(handicap) {
    const hMode = handicap || 'none';
    const b = Array.from({ length: 9 }, function () {
      return Array(9).fill(null);
    });
    const placeRow = function (y, owner, types) {
      for (let x = 0; x < types.length; x++) {
        if (types[x]) b[y][x] = { type: types[x], owner: owner };
      }
    };

    placeRow(0, 'GOTE', ['KY', 'KE', 'GI', 'KI', 'OU', 'KI', 'GI', 'KE', 'KY']);
    b[1][1] = { type: 'HI', owner: 'GOTE' };
    b[1][7] = { type: 'KA', owner: 'GOTE' };
    placeRow(2, 'GOTE', ['FU', 'FU', 'FU', 'FU', 'FU', 'FU', 'FU', 'FU', 'FU']);

    if (hMode === 'rook' || hMode === 'rook_bishop' || hMode === 'two_piece' || hMode === 'four_piece') {
      b[1][1] = null;
    }
    if (hMode === 'bishop' || hMode === 'rook_bishop' || hMode === 'two_piece' || hMode === 'four_piece') {
      b[1][7] = null;
    }
    if (hMode === 'four_piece') {
      b[0][0] = null;
      b[0][8] = null;
    }

    placeRow(6, 'SENTE', ['FU', 'FU', 'FU', 'FU', 'FU', 'FU', 'FU', 'FU', 'FU']);
    b[7][7] = { type: 'HI', owner: 'SENTE' };
    b[7][1] = { type: 'KA', owner: 'SENTE' };
    placeRow(8, 'SENTE', ['KY', 'KE', 'GI', 'KI', 'OU', 'KI', 'GI', 'KE', 'KY']);
    return b;
  }

  function cloneState(b, h) {
    const safeHands = h || { SENTE: {}, GOTE: {} };
    return {
      b: b.map(function (row) {
        return row.map(function (cell) {
          return cell ? { type: cell.type, owner: cell.owner } : null;
        });
      }),
      h: {
        SENTE: Object.assign({}, safeHands.SENTE || {}),
        GOTE: Object.assign({}, safeHands.GOTE || {})
      }
    };
  }

  function getBaseType(type) {
    const def = PIECE_DEFS[type];
    return (def && def.base) ? def.base : type;
  }

  function hasUnpromotedPawnInColumn(b, side, x) {
    for (let y = 0; y < 9; y++) {
      const p = b[y][x];
      if (p && p.owner === side && p.type === 'FU') return true;
    }
    return false;
  }

  function addBoardMoveWithPromoFlags(moves, side, type, fromX, fromY, toX, toY) {
    const def = PIECE_DEFS[type];
    const inZone = side === 'SENTE' ? (fromY <= 2 || toY <= 2) : (fromY >= 6 || toY >= 6);
    const canPromote = Boolean(def && def.prom) && inZone;
    let mustPromote = false;
    if (type === 'FU' || type === 'KY') {
      if ((side === 'SENTE' && toY === 0) || (side === 'GOTE' && toY === 8)) mustPromote = true;
    } else if (type === 'KE') {
      if ((side === 'SENTE' && toY <= 1) || (side === 'GOTE' && toY >= 7)) mustPromote = true;
    }

    if (mustPromote) {
      moves.push({
        from: 'board',
        isDrop: false,
        type: type,
        fromX: fromX,
        fromY: fromY,
        toX: toX,
        toY: toY,
        promote: true,
        canPromote: true,
        mustPromote: true
      });
    } else if (canPromote) {
      moves.push({
        from: 'board',
        isDrop: false,
        type: type,
        fromX: fromX,
        fromY: fromY,
        toX: toX,
        toY: toY,
        promote: true,
        canPromote: true,
        mustPromote: false
      });
      moves.push({
        from: 'board',
        isDrop: false,
        type: type,
        fromX: fromX,
        fromY: fromY,
        toX: toX,
        toY: toY,
        promote: false,
        canPromote: true,
        mustPromote: false
      });
    } else {
      moves.push({
        from: 'board',
        isDrop: false,
        type: type,
        fromX: fromX,
        fromY: fromY,
        toX: toX,
        toY: toY,
        promote: false,
        canPromote: false,
        mustPromote: false
      });
    }
  }

  function generatePseudoMoves(b, h, side) {
    const moves = [];
    const dir = side === 'SENTE' ? 1 : -1;

    for (let y = 0; y < 9; y++) {
      for (let x = 0; x < 9; x++) {
        const p = b[y][x];
        if (!p || p.owner !== side) continue;
        const def = PIECE_DEFS[p.type];
        if (!def) continue;

        for (let i = 0; i < def.steps.length; i++) {
          const dx = def.steps[i][0];
          const dy = def.steps[i][1];
          const nx = x + dx * dir;
          const ny = y + dy * dir;
          if (nx >= 0 && nx < 9 && ny >= 0 && ny < 9) {
            const target = b[ny][nx];
            if (!target || target.owner !== side) {
              addBoardMoveWithPromoFlags(moves, side, p.type, x, y, nx, ny);
            }
          }
        }

        for (let i = 0; i < def.slides.length; i++) {
          const dx = def.slides[i][0];
          const dy = def.slides[i][1];
          let nx = x + dx * dir;
          let ny = y + dy * dir;
          while (nx >= 0 && nx < 9 && ny >= 0 && ny < 9) {
            const target = b[ny][nx];
            if (!target) {
              addBoardMoveWithPromoFlags(moves, side, p.type, x, y, nx, ny);
            } else {
              if (target.owner !== side) {
                addBoardMoveWithPromoFlags(moves, side, p.type, x, y, nx, ny);
              }
              break;
            }
            nx += dx * dir;
            ny += dy * dir;
          }
        }
      }
    }

    const handObj = h && h[side];
    if (handObj) {
      const handTypes = Object.keys(handObj);
      for (let i = 0; i < handTypes.length; i++) {
        const type = handTypes[i];
        if (!handObj[type] || handObj[type] <= 0) continue;
        for (let x = 0; x < 9; x++) {
          if (type === 'FU' && hasUnpromotedPawnInColumn(b, side, x)) continue;
          for (let y = 0; y < 9; y++) {
            if (b[y][x]) continue;
            if ((type === 'FU' || type === 'KY') && ((side === 'SENTE' && y === 0) || (side === 'GOTE' && y === 8))) continue;
            if (type === 'KE' && ((side === 'SENTE' && y <= 1) || (side === 'GOTE' && y >= 7))) continue;
            moves.push({
              from: 'hand',
              isDrop: true,
              type: type,
              dropType: type,
              toX: x,
              toY: y,
              promote: false,
              canPromote: false,
              mustPromote: false
            });
          }
        }
      }
    }
    return moves;
  }

  function generateTacticalMoves(b, h, side) {
    const tactical = [];
    const dir = side === 'SENTE' ? 1 : -1;

    for (let y = 0; y < 9; y++) {
      for (let x = 0; x < 9; x++) {
        const p = b[y][x];
        if (!p || p.owner !== side) continue;
        const def = PIECE_DEFS[p.type];
        if (!def) continue;
        const canPromPiece = Boolean(def.prom);

        for (let i = 0; i < def.steps.length; i++) {
          const nx = x + def.steps[i][0] * dir;
          const ny = y + def.steps[i][1] * dir;
          if (nx < 0 || nx > 8 || ny < 0 || ny > 8) continue;
          const target = b[ny][nx];
          if (target && target.owner === side) continue;
          const inZone = side === 'SENTE' ? (y <= 2 || ny <= 2) : (y >= 6 || ny >= 6);
          const isPromo = canPromPiece && inZone;
          if (target || isPromo) {
            tactical.push({
              from: 'board',
              isDrop: false,
              type: p.type,
              fromX: x,
              fromY: y,
              toX: nx,
              toY: ny,
              promote: isPromo,
              canPromote: isPromo,
              mustPromote: isPromo
            });
          }
        }

        for (let i = 0; i < def.slides.length; i++) {
          const dx = def.slides[i][0] * dir;
          const dy = def.slides[i][1] * dir;
          let nx = x + dx;
          let ny = y + dy;
          while (nx >= 0 && nx < 9 && ny >= 0 && ny < 9) {
            const target = b[ny][nx];
            const inZone = side === 'SENTE' ? (y <= 2 || ny <= 2) : (y >= 6 || ny >= 6);
            const isPromo = canPromPiece && inZone;
            if (!target) {
              if (isPromo && (p.type === 'HI' || p.type === 'KA' || p.type === 'FU')) {
                tactical.push({
                  from: 'board',
                  isDrop: false,
                  type: p.type,
                  fromX: x,
                  fromY: y,
                  toX: nx,
                  toY: ny,
                  promote: true,
                  canPromote: true,
                  mustPromote: false
                });
              }
            } else {
              if (target.owner !== side) {
                tactical.push({
                  from: 'board',
                  isDrop: false,
                  type: p.type,
                  fromX: x,
                  fromY: y,
                  toX: nx,
                  toY: ny,
                  promote: isPromo,
                  canPromote: isPromo,
                  mustPromote: isPromo
                });
              }
              break;
            }
            nx += dx;
            ny += dy;
          }
        }
      }
    }
    return tactical;
  }

  function applyMoveOnClone(state, move, side) {
    if (!state || !state.b || !move) return;
    const b = state.b;
    const h = state.h;
    if (!isDropMove(move)) {
      const srcPiece = b[move.fromY] && b[move.fromY][move.fromX];
      if (!srcPiece) return;
      const moving = { type: srcPiece.type, owner: srcPiece.owner };
      const captured = b[move.toY][move.toX];
      if (captured) {
        const base = getBaseType(captured.type);
        if (base !== 'OU') {
          if (!h[side]) h[side] = {};
          h[side][base] = (h[side][base] || 0) + 1;
        }
      }
      if (move.promote && PIECE_DEFS[moving.type] && PIECE_DEFS[moving.type].prom) {
        moving.type = PIECE_DEFS[moving.type].prom;
      }
      b[move.fromY][move.fromX] = null;
      b[move.toY][move.toX] = moving;
    } else {
      const dropType = getMoveDropType(move);
      if (h[side] && h[side][dropType] > 0) {
        h[side][dropType] -= 1;
      }
      b[move.toY][move.toX] = { type: dropType, owner: side };
    }
  }

  function findKing(b, side) {
    for (let y = 0; y < 9; y++) {
      for (let x = 0; x < 9; x++) {
        const p = b[y][x];
        if (p && p.owner === side && p.type === 'OU') return { x: x, y: y };
      }
    }
    return null;
  }

  function isKingInCheck(b, h, side) {
    const king = findKing(b, side);
    if (!king) return false;
    const opp = side === 'SENTE' ? 'GOTE' : 'SENTE';
    const dir = opp === 'SENTE' ? 1 : -1;
    const kx = king.x;
    const ky = king.y;

    for (let y = 0; y < 9; y++) {
      for (let x = 0; x < 9; x++) {
        const p = b[y][x];
        if (!p || p.owner !== opp) continue;
        const def = PIECE_DEFS[p.type];
        if (!def) continue;

        for (let i = 0; i < def.steps.length; i++) {
          if (x + def.steps[i][0] * dir === kx && y + def.steps[i][1] * dir === ky) return true;
        }
        for (let i = 0; i < def.slides.length; i++) {
          const dx = def.slides[i][0] * dir;
          const dy = def.slides[i][1] * dir;
          let nx = x + dx;
          let ny = y + dy;
          while (nx >= 0 && nx < 9 && ny >= 0 && ny < 9) {
            if (nx === kx && ny === ky) return true;
            if (b[ny][nx]) break;
            nx += dx;
            ny += dy;
          }
        }
      }
    }
    return false;
  }

  function generateLegalMoves(b, h, side) {
    const pseudo = generatePseudoMoves(b, h, side);
    const legal = [];
    for (let i = 0; i < pseudo.length; i++) {
      const m = pseudo[i];
      const st = cloneState(b, h);
      applyMoveOnClone(st, m, side);
      if (!isKingInCheck(st.b, st.h, side)) {
        // 打ち歩詰め除外
        if (isDropMove(m) && getMoveDropType(m) === 'FU') {
          const opp = side === 'SENTE' ? 'GOTE' : 'SENTE';
          if (isKingInCheck(st.b, st.h, opp)) {
            const oppResponses = generatePseudoMoves(st.b, st.h, opp);
            let hasEscape = false;
            for (let j = 0; j < oppResponses.length; j++) {
              const st2 = cloneState(st.b, st.h);
              applyMoveOnClone(st2, oppResponses[j], opp);
              if (!isKingInCheck(st2.b, st2.h, opp)) {
                hasEscape = true;
                break;
              }
            }
            if (!hasEscape) continue;
          }
        }
        legal.push(m);
      }
    }
    return legal;
  }

  /* =========================================================
     3. 利きマップ（computeAttackMap）＆ 静的交換評価（SEE）
     ========================================================= */
  function computeAttackMap(b, side) {
    const map = Array.from({ length: 9 }, function () {
      return Array.from({ length: 9 }, function () {
        return {
          count: 0,
          minVal: Infinity,
          attackerMinVal: Infinity,
          maxVal: 0,
          attackers: []
        };
      });
    });

    const dir = side === 'SENTE' ? 1 : -1;

    for (let y = 0; y < 9; y++) {
      for (let x = 0; x < 9; x++) {
        const p = b[y][x];
        if (!p || p.owner !== side) continue;
        const def = PIECE_DEFS[p.type];
        if (!def) continue;
        const val = def.val;

        for (let i = 0; i < def.steps.length; i++) {
          const nx = x + def.steps[i][0] * dir;
          const ny = y + def.steps[i][1] * dir;
          if (nx >= 0 && nx < 9 && ny >= 0 && ny < 9) {
            const cell = map[ny][nx];
            cell.count++;
            if (val < cell.attackerMinVal) {
              cell.attackerMinVal = val;
              cell.minVal = val;
            }
            if (val > cell.maxVal) cell.maxVal = val;
            cell.attackers.push({ x: x, y: y, type: p.type, val: val });
          }
        }

        for (let i = 0; i < def.slides.length; i++) {
          const dx = def.slides[i][0] * dir;
          const dy = def.slides[i][1] * dir;
          let nx = x + dx;
          let ny = y + dy;
          while (nx >= 0 && nx < 9 && ny >= 0 && ny < 9) {
            const cell = map[ny][nx];
            cell.count++;
            if (val < cell.attackerMinVal) {
              cell.attackerMinVal = val;
              cell.minVal = val;
            }
            if (val > cell.maxVal) cell.maxVal = val;
            cell.attackers.push({ x: x, y: y, type: p.type, val: val });
            if (b[ny][nx]) break;
            nx += dx;
            ny += dy;
          }
        }
      }
    }
    return map;
  }

  function getAttackersValuesOnSquare(b, tx, ty, side, ignoreX, ignoreY) {
    const igX = typeof ignoreX === 'number' ? ignoreX : -1;
    const igY = typeof ignoreY === 'number' ? ignoreY : -1;
    const vals = [];
    const dir = side === 'SENTE' ? 1 : -1;

    for (let y = 0; y < 9; y++) {
      for (let x = 0; x < 9; x++) {
        if (x === igX && y === igY) continue;
        const p = b[y][x];
        if (!p || p.owner !== side) continue;
        const def = PIECE_DEFS[p.type];
        if (!def) continue;

        let matched = false;
        for (let i = 0; i < def.steps.length; i++) {
          if (x + def.steps[i][0] * dir === tx && y + def.steps[i][1] * dir === ty) {
            matched = true;
            break;
          }
        }
        if (matched) {
          vals.push(def.val);
          continue;
        }

        for (let i = 0; i < def.slides.length; i++) {
          const dx = def.slides[i][0] * dir;
          const dy = def.slides[i][1] * dir;
          let nx = x + dx;
          let ny = y + dy;
          while (nx >= 0 && nx < 9 && ny >= 0 && ny < 9) {
            if (nx === tx && ny === ty) {
              vals.push(def.val);
              break;
            }
            if (nx === igX && ny === igY) {
              nx += dx;
              ny += dy;
              continue;
            }
            if (b[ny][nx]) break;
            nx += dx;
            ny += dy;
          }
        }
      }
    }
    vals.sort(function (a, bVal) { return a - bVal; });
    return vals;
  }

  function evaluateCaptureSEE(b, move, side) {
    if (!move) return 0;
    const opp = side === 'SENTE' ? 'GOTE' : 'SENTE';
    const tx = move.toX;
    const ty = move.toY;
    const target = b[ty] && b[ty][tx];

    let movingBaseType = 'FU';
    let ignoreX = -1;
    let ignoreY = -1;
    if (!isDropMove(move)) {
      const srcPiece = b[move.fromY] && b[move.fromY][move.fromX];
      if (!srcPiece) return 0;
      movingBaseType = srcPiece.type;
      ignoreX = move.fromX;
      ignoreY = move.fromY;
    } else {
      movingBaseType = getMoveDropType(move);
    }

    const baseDef = PIECE_DEFS[movingBaseType];
    const afterType = (move.promote && baseDef && baseDef.prom) ? baseDef.prom : movingBaseType;
    const afterDef = PIECE_DEFS[afterType];
    const myAttackerVal = (afterDef && afterDef.val) ? afterDef.val : 100;
    const promoGain = (move.promote && baseDef && baseDef.prom && afterDef)
      ? (afterDef.val - baseDef.val)
      : 0;
    const capturedVal = (target && PIECE_DEFS[target.type]) ? PIECE_DEFS[target.type].val : 0;

    const oppAttackers = getAttackersValuesOnSquare(b, tx, ty, opp, ignoreX, ignoreY);
    if (oppAttackers.length === 0) {
      return capturedVal + promoGain;
    }

    const myDefenders = getAttackersValuesOnSquare(b, tx, ty, side, ignoreX, ignoreY);
    const gain = [];
    gain[0] = capturedVal + promoGain;

    let currentPieceOnSquareVal = myAttackerVal;
    let oppIdx = 0;
    let myIdx = 0;
    let turnIsOpp = true;
    let depth = 0;

    while (true) {
      depth++;
      if (turnIsOpp) {
        if (oppIdx >= oppAttackers.length) break;
        gain[depth] = currentPieceOnSquareVal - gain[depth - 1];
        currentPieceOnSquareVal = oppAttackers[oppIdx++];
        turnIsOpp = false;
      } else {
        if (myIdx >= myDefenders.length) break;
        gain[depth] = currentPieceOnSquareVal - gain[depth - 1];
        currentPieceOnSquareVal = myDefenders[myIdx++];
        turnIsOpp = true;
      }
      if (currentPieceOnSquareVal >= 15000) {
        const nextHasAttacker = turnIsOpp ? (oppIdx < oppAttackers.length) : (myIdx < myDefenders.length);
        if (nextHasAttacker) {
          depth--;
        }
        break;
      }
    }

    while (depth > 0) {
      gain[depth - 1] = -Math.max(-gain[depth - 1], gain[depth]);
      depth--;
    }

    return gain[0];
  }

  function isSquareDangerousAfterMove(b, h, side, move) {
    const st = cloneState(b, h);
    applyMoveOnClone(st, move, side);
    const opp = side === 'SENTE' ? 'GOTE' : 'SENTE';
    const oppAtk = computeAttackMap(st.b, opp)[move.toY][move.toX];
    if (oppAtk.count === 0) return false;
    const myAtk = computeAttackMap(st.b, side)[move.toY][move.toX];
    const movedPiece = st.b[move.toY][move.toX];
    const myVal = (movedPiece && PIECE_DEFS[movedPiece.type]) ? PIECE_DEFS[movedPiece.type].val : 100;
    if (myAtk.count === 0) return true;
    if (oppAtk.attackerMinVal < myVal - 60) return true;
    if (oppAtk.count > myAtk.count) return true;
    return false;
  }

  /* =========================================================
     4. 3要素評価関数 evaluatePosition(b, h, moveCount, lvConfig)
        （後手 GOTE 有利が正、先手 SENTE 有利が負）
     ========================================================= */
  function evaluatePosition(b, h, moveCount, lvConfig) {
    // 旧シグネチャ (b, h, lvConfig) との後方互換対応
    let mc = moveCount;
    let cfg = lvConfig || null;
    if (mc && typeof mc === 'object') {
      cfg = mc;
      mc = 0;
    }
    const safeMoveCount = (typeof mc === 'number' && Number.isFinite(mc)) ? mc : 0;

    let score = 0;
    const gKing = findKing(b, 'GOTE');
    const sKing = findKing(b, 'SENTE');
    if (!sKing) return 19000;
    if (!gKing) return -19000;

    const usePST = cfg ? (cfg.usePST !== false) : true;
    const endgameWeight = (cfg && typeof cfg.endgameWeight === 'number') ? cfg.endgameWeight : 1.5;

    let handCount = 0;
    let promotedCount = 0;
    const sides = ['SENTE', 'GOTE'];
    for (let sIdx = 0; sIdx < sides.length; sIdx++) {
      const hObj = (h && h[sides[sIdx]]) ? h[sides[sIdx]] : {};
      const keys = Object.keys(hObj);
      for (let kIdx = 0; kIdx < keys.length; kIdx++) {
        handCount += (hObj[keys[kIdx]] || 0);
      }
    }
    for (let y = 0; y < 9; y++) {
      for (let x = 0; x < 9; x++) {
        const p = b[y][x];
        if (p && PIECE_DEFS[p.type] && PIECE_DEFS[p.type].base) promotedCount++;
      }
    }
    const phase = Math.min(1.0, (safeMoveCount / 75) * 0.45 + (handCount / 14) * 0.35 + (promotedCount / 6) * 0.20);

    const goteAtkMap = computeAttackMap(b, 'GOTE');
    const senteAtkMap = computeAttackMap(b, 'SENTE');

    let goteGoldSilverNearKing = 0;
    let senteGoldSilverNearKing = 0;

    for (let y = 0; y < 9; y++) {
      for (let x = 0; x < 9; x++) {
        const p = b[y][x];
        if (!p) continue;
        const isGote = p.owner === 'GOTE';
        const def = PIECE_DEFS[p.type];
        if (!def) continue;
        let v = def.val;

        if (usePST) {
          const pst = getPstBonus(p.type, x, y, p.owner);
          if (p.type === 'OU') {
            v += pst * (1.28 - phase * 0.55);
          } else {
            v += pst;
          }
        }

        if (p.type !== 'OU') {
          const myKing = isGote ? gKing : sKing;
          const oppKing = isGote ? sKing : gKing;
          const myAtkCell = isGote ? goteAtkMap[y][x] : senteAtkMap[y][x];
          const oppAtkCell = isGote ? senteAtkMap[y][x] : goteAtkMap[y][x];

          // 自玉周囲の金銀スクラム
          if (myKing && (p.type === 'KI' || p.type === 'GI' || p.type === 'NG' || p.type === 'TO' || p.type === 'NY' || p.type === 'NK')) {
            const distMyKing = Math.max(Math.abs(x - myKing.x), Math.abs(y - myKing.y));
            if (distMyKing === 1) {
              v += 62;
              if (isGote) goteGoldSilverNearKing += 1.0;
              else senteGoldSilverNearKing += 1.0;
            } else if (distMyKing === 2) {
              v += 28;
              if (isGote) goteGoldSilverNearKing += 0.5;
              else senteGoldSilverNearKing += 0.5;
            }
          }

          // 相手玉への寄せ（King Tropism）
          if (oppKing) {
            const manhattan = Math.abs(x - oppKing.x) + Math.abs(y - oppKing.y);
            const chebyshev = Math.max(Math.abs(x - oppKing.x), Math.abs(y - oppKing.y));
            if (
              p.type === 'RY' || p.type === 'UM' || p.type === 'HI' || p.type === 'KA' ||
              p.type === 'KI' || p.type === 'GI' || p.type === 'TO' || p.type === 'NG' ||
              p.type === 'NK' || p.type === 'NY' || p.type === 'KE'
            ) {
              const tropismScale = (0.32 + phase * 0.85) * (endgameWeight * 0.65);
              const unitWeight = (p.type === 'RY' || p.type === 'UM') ? 18 : 11;
              v += Math.max(0, 10 - manhattan) * unitWeight * tropismScale;
              if (chebyshev <= 2) {
                v += (3 - chebyshev) * (24 + phase * 36) * (endgameWeight * 0.55);
              }
            }
          }

          // 飛車・龍のオープンライン評価
          if (p.type === 'HI' || p.type === 'RY') {
            let blockedByOwnPawn = false;
            for (let ry = 0; ry < 9; ry++) {
              const rp = b[ry][x];
              if (rp && rp.owner === p.owner && rp.type === 'FU') {
                blockedByOwnPawn = true;
                break;
              }
            }
            if (!blockedByOwnPawn) v += 38;
          }

          // 浮き駒・当たりペナルティ
          if (oppAtkCell.count > 0) {
            if (myAtkCell.count === 0) {
              const hangRatio = def.val >= 500 ? 0.62 : 0.45;
              v -= def.val * hangRatio;
            } else if (def.val > oppAtkCell.attackerMinVal + 80) {
              const exchangeLoss = def.val - oppAtkCell.attackerMinVal;
              v -= exchangeLoss * 0.52;
            } else if (oppAtkCell.count > myAtkCell.count) {
              v -= def.val * 0.28;
            }
          } else if (myAtkCell.count > 0 && def.val >= 500) {
            v += 14;
          }
        }

        score += isGote ? v : -v;
      }
    }

    if (goteGoldSilverNearKing >= 2) score += 78;
    if (goteGoldSilverNearKing >= 3) score += 68;
    if (senteGoldSilverNearKing >= 2) score -= 78;
    if (senteGoldSilverNearKing >= 3) score -= 68;

    const evaluateKingZonePressure = function (kingPos, attackerMap, defenderMap) {
      let pressure = 0;
      for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          if (dx === 0 && dy === 0) continue;
          const nx = kingPos.x + dx;
          const ny = kingPos.y + dy;
          if (nx < 0 || nx > 8 || ny < 0 || ny > 8) continue;
          const atk = attackerMap[ny][nx].count;
          const def = defenderMap[ny][nx].count;
          if (atk > 0) {
            pressure += 16 * atk;
            if (atk > def) pressure += 26;
          }
        }
      }
      return pressure * (0.4 + phase * 0.8) * (endgameWeight * 0.55);
    };

    score += evaluateKingZonePressure(sKing, goteAtkMap, senteAtkMap);
    score -= evaluateKingZonePressure(gKing, senteAtkMap, goteAtkMap);

    const handMultiplier = 1.06 + phase * 0.08;
    for (let sIdx = 0; sIdx < sides.length; sIdx++) {
      const side = sides[sIdx];
      const sign = side === 'GOTE' ? 1 : -1;
      const hObj = (h && h[side]) ? h[side] : {};
      const keys = Object.keys(hObj);
      for (let kIdx = 0; kIdx < keys.length; kIdx++) {
        const t = keys[kIdx];
        const cnt = hObj[t] || 0;
        if (cnt > 0 && PIECE_DEFS[t]) {
          const firstPawnBonus = (t === 'FU' && cnt >= 1) ? 35 : 0;
          score += sign * (PIECE_DEFS[t].val * handMultiplier * cnt + firstPawnBonus);
        }
      }
    }

    if (isKingInCheck(b, h, 'SENTE')) score += 60 + phase * 45;
    if (isKingInCheck(b, h, 'GOTE')) score -= 60 + phase * 45;

    return Number.isFinite(score) ? score : 0;
  }

  /* =========================================================
     5. Zobrist Hash 置換表 ＆ 1〜5手即詰みソルバー
     ========================================================= */
  const transpositionTable = new Map();
  const MAX_TT_ENTRIES = 40000;

  const ZOBRIST_KEYS = (function initZobristTable() {
    let seed = 0x9E3779B9;
    const nextRand = function () {
      seed ^= seed << 13;
      seed ^= seed >>> 17;
      seed ^= seed << 5;
      return (seed >>> 0);
    };

    const pieceTypes = ['FU', 'KY', 'KE', 'GI', 'KI', 'KA', 'HI', 'OU', 'TO', 'NY', 'NK', 'NG', 'UM', 'RY'];
    const boardKeys = { SENTE: {}, GOTE: {} };
    ['SENTE', 'GOTE'].forEach(function (side) {
      pieceTypes.forEach(function (t) {
        boardKeys[side][t] = Array.from({ length: 81 }, function () {
          return [nextRand(), nextRand()];
        });
      });
    });

    const handKeys = { SENTE: {}, GOTE: {} };
    ['SENTE', 'GOTE'].forEach(function (side) {
      ['FU', 'KY', 'KE', 'GI', 'KI', 'KA', 'HI'].forEach(function (t) {
        handKeys[side][t] = Array.from({ length: 19 }, function () {
          return [nextRand(), nextRand()];
        });
      });
    });

    const turnKey = [nextRand(), nextRand()];
    return { boardKeys: boardKeys, handKeys: handKeys, turnKey: turnKey };
  })();

  function computeZobristHash(b, h, side) {
    let h1 = 0 >>> 0;
    let h2 = 0 >>> 0;
    if (side === 'GOTE') {
      h1 = (h1 ^ ZOBRIST_KEYS.turnKey[0]) >>> 0;
      h2 = (h2 ^ ZOBRIST_KEYS.turnKey[1]) >>> 0;
    }

    for (let y = 0; y < 9; y++) {
      const rowOff = y * 9;
      for (let x = 0; x < 9; x++) {
        const p = b[y][x];
        if (!p) continue;
        const sideMap = ZOBRIST_KEYS.boardKeys[p.owner];
        const k = sideMap && sideMap[p.type] && sideMap[p.type][rowOff + x];
        if (k) {
          h1 = (h1 ^ k[0]) >>> 0;
          h2 = (h2 ^ k[1]) >>> 0;
        }
      }
    }

    const sides = ['SENTE', 'GOTE'];
    const hTypes = ['FU', 'KY', 'KE', 'GI', 'KI', 'KA', 'HI'];
    for (let sIdx = 0; sIdx < sides.length; sIdx++) {
      const sd = sides[sIdx];
      const hObj = (h && h[sd]) ? h[sd] : {};
      for (let tIdx = 0; tIdx < hTypes.length; tIdx++) {
        const t = hTypes[tIdx];
        const cnt = Math.min(18, hObj[t] || 0);
        if (cnt > 0) {
          const k = ZOBRIST_KEYS.handKeys[sd][t][cnt];
          h1 = (h1 ^ k[0]) >>> 0;
          h2 = (h2 ^ k[1]) >>> 0;
        }
      }
    }

    return h1.toString(36) + '_' + h2.toString(36);
  }

  function storeTTEntry(hashKey, depth, score, flag, bestMove) {
    if (transpositionTable.size >= MAX_TT_ENTRIES) {
      let delCount = 0;
      for (const k of transpositionTable.keys()) {
        transpositionTable.delete(k);
        if (++delCount >= 8000) break;
      }
    }
    const existing = transpositionTable.get(hashKey);
    if (!existing || depth >= existing.depth) {
      transpositionTable.set(hashKey, { depth: depth, score: score, flag: flag, bestMove: bestMove });
    }
  }

  let mateSolverDeadline = 0;

  function findForcedMate(b, h, side, maxPly) {
    const targetPly = typeof maxPly === 'number' ? maxPly : 3;
    if (targetPly <= 0) return null;
    const timeBudget = targetPly >= 5 ? 240 : 120;
    mateSolverDeadline = nowMs() + timeBudget;

    const m1 = solveMateOR(b, h, side, 1);
    if (m1) return m1;
    if (targetPly >= 3 && nowMs() < mateSolverDeadline) {
      const m3 = solveMateOR(b, h, side, 3);
      if (m3) return m3;
    }
    if (targetPly >= 5 && nowMs() < mateSolverDeadline) {
      const m5 = solveMateOR(b, h, side, 5);
      if (m5) return m5;
    }
    return null;
  }

  function solveMateOR(b, h, side, plyLeft) {
    if (nowMs() > mateSolverDeadline) return null;
    const opp = side === 'SENTE' ? 'GOTE' : 'SENTE';
    const oppKing = findKing(b, opp);
    if (!oppKing) return null;

    const legalMoves = generateLegalMoves(b, h, side);
    if (legalMoves.length === 0) return null;

    const checkCandidates = [];
    for (let i = 0; i < legalMoves.length; i++) {
      const m = legalMoves[i];
      const st = cloneState(b, h);
      applyMoveOnClone(st, m, side);
      if (isKingInCheck(st.b, st.h, opp)) {
        const dist = Math.abs(m.toX - oppKing.x) + Math.abs(m.toY - oppKing.y);
        const dropBonus = isDropMove(m) ? 1 : 0;
        const promBonus = m.promote ? 1 : 0;
        checkCandidates.push({
          move: m,
          state: st,
          dist: dist,
          priority: (10 - dist) * 10 + promBonus * 6 + dropBonus * 4
        });
      }
    }
    if (checkCandidates.length === 0) return null;

    checkCandidates.sort(function (a, bItem) { return bItem.priority - a.priority; });

    for (let i = 0; i < checkCandidates.length; i++) {
      const item = checkCandidates[i];
      const oppLegal = generateLegalMoves(item.state.b, item.state.h, opp);
      if (oppLegal.length === 0) {
        return item.move;
      }
      item.oppLegal = oppLegal;
    }

    if (plyLeft <= 1) return null;

    const maxCheckBranch = plyLeft >= 5 ? 10 : 14;
    const limit = Math.min(checkCandidates.length, maxCheckBranch);

    for (let i = 0; i < limit; i++) {
      if (nowMs() > mateSolverDeadline) return null;
      const item = checkCandidates[i];
      if (solveMateAND(item.state.b, item.state.h, opp, side, plyLeft - 1, item.oppLegal)) {
        return item.move;
      }
    }
    return null;
  }

  function solveMateAND(b, h, defenderSide, attackerSide, plyLeft, precomputedEvasions) {
    if (nowMs() > mateSolverDeadline) return false;
    const evasions = precomputedEvasions || generateLegalMoves(b, h, defenderSide);
    if (evasions.length === 0) return true;

    const maxEvasionBranch = plyLeft >= 4 ? 9 : 12;
    if (evasions.length > maxEvasionBranch) return false;

    evasions.sort(function (a, bMove) {
      const aCap = b[a.toY][a.toX] ? 20 : 0;
      const bCap = b[bMove.toY][bMove.toX] ? 20 : 0;
      const aKing = (!isDropMove(a) && b[a.fromY][a.fromX] && b[a.fromY][a.fromX].type === 'OU') ? 10 : 0;
      const bKing = (!isDropMove(bMove) && b[bMove.fromY][bMove.fromX] && b[bMove.fromY][bMove.fromX].type === 'OU') ? 10 : 0;
      return (bCap + bKing) - (aCap + aKing);
    });

    for (let i = 0; i < evasions.length; i++) {
      if (nowMs() > mateSolverDeadline) return false;
      const ev = evasions[i];
      const st2 = cloneState(b, h);
      applyMoveOnClone(st2, ev, defenderSide);
      const nextMateMove = solveMateOR(st2.b, st2.h, attackerSide, plyLeft - 1);
      if (!nextMateMove) {
        return false;
      }
    }
    return true;
  }

  /* =========================================================
     6. 反復深化探索（タイムアウト汚染完全防止）＆ 静止探索
     ========================================================= */
  let searchDeadline = 0;
  let searchAborted = false;
  let searchNodeCount = 0;
  let killerMovesTable = [];
  let activeSearchLvConfig = null;
  let activeSearchMoveCount = 0;

  function isSameMove(a, bMove) {
    if (!a || !bMove) return false;
    const aDrop = isDropMove(a);
    const bDrop = isDropMove(bMove);
    if (aDrop !== bDrop || a.toX !== bMove.toX || a.toY !== bMove.toY) return false;
    if (!aDrop) {
      return a.fromX === bMove.fromX && a.fromY === bMove.fromY && Boolean(a.promote) === Boolean(bMove.promote);
    }
    return getMoveDropType(a) === getMoveDropType(bMove);
  }

  function recordKillerMove(move, ply) {
    if (!killerMovesTable[ply]) killerMovesTable[ply] = [null, null];
    if (!isSameMove(move, killerMovesTable[ply][0])) {
      killerMovesTable[ply][1] = killerMovesTable[ply][0];
      killerMovesTable[ply][0] = move;
    }
  }

  function movePriority(b, m, side, pvMove, ply, oppKing) {
    if (pvMove && isSameMove(m, pvMove)) return 200000;

    let p = 0;
    const target = b[m.toY][m.toX];
    const movingType = !isDropMove(m)
      ? ((b[m.fromY] && b[m.fromY][m.fromX] && b[m.fromY][m.fromX].type) || m.type || 'FU')
      : getMoveDropType(m);

    if (target) {
      if (target.type === 'OU') return 150000;
      const seeVal = evaluateCaptureSEE(b, m, side);
      if (seeVal >= 0) {
        p += 8000 + seeVal * 10 + (PIECE_DEFS[target.type] ? PIECE_DEFS[target.type].val : 100);
      } else {
        p += seeVal * 8;
      }
    } else if (!isDropMove(m)) {
      const seeMove = evaluateCaptureSEE(b, m, side);
      if (seeMove < -100) {
        p += seeMove * 6;
      }
    }

    if (m.promote) {
      const promType = PIECE_DEFS[movingType] ? PIECE_DEFS[movingType].prom : null;
      const gainVal = (promType && PIECE_DEFS[promType] && PIECE_DEFS[movingType])
        ? (PIECE_DEFS[promType].val - PIECE_DEFS[movingType].val)
        : 400;
      p += 3200 + gainVal * 2;
    }

    const killers = killerMovesTable[ply];
    if (killers) {
      if (isSameMove(m, killers[0])) p += 2800;
      else if (isSameMove(m, killers[1])) p += 2400;
    }

    if (oppKing) {
      const dist = Math.abs(m.toX - oppKing.x) + Math.abs(m.toY - oppKing.y);
      if (dist <= 2) p += (3 - dist) * 350;
    }

    if (!isDropMove(m)) {
      const afterType = (m.promote && PIECE_DEFS[movingType] && PIECE_DEFS[movingType].prom)
        ? PIECE_DEFS[movingType].prom
        : movingType;
      const pstDiff = getPstBonus(afterType, m.toX, m.toY, side) - getPstBonus(movingType, m.fromX, m.fromY, side);
      p += pstDiff * 5;
    } else {
      const pstDrop = getPstBonus(movingType, m.toX, m.toY, side);
      p += 100 + pstDrop * 4;
    }

    return p;
  }

  function getAIConfigForLevel(level) {
    const lv = Math.max(1, Math.min(30, parseInt(level, 10) || 1));
    const raw = AI_LEVELS[lv] || null;
    const fallbackDepth = lv >= 26 ? 5 : (lv >= 21 ? 4 : (lv >= 14 ? 3 : (lv >= 6 ? 2 : 1)));
    const fallbackTime = lv >= 26 ? (1250 + (lv - 26) * 140) : (lv >= 21 ? (750 + (lv - 21) * 100) : (lv >= 14 ? 650 : 320));
    if (!raw) {
      return {
        depth: fallbackDepth,
        maxDepth: fallbackDepth,
        timeLimit: fallbackTime,
        noise: Math.max(0, (20 - lv) * 12),
        blunder: lv <= 2 ? 0.5 : 0,
        qSearch: lv >= 6,
        usePST: lv >= 6,
        mateSearch: lv >= 6,
        mateDepth: lv >= 26 ? 5 : (lv >= 16 ? 3 : 1),
        checkExt: lv >= 16,
        endgameWeight: 1.0 + lv * 0.06,
        style: 'MASTER'
      };
    }
    return Object.assign({}, raw, {
      maxDepth: raw.maxDepth || raw.depth || fallbackDepth,
      timeLimit: raw.timeLimit || fallbackTime,
      mateDepth: raw.mateDepth !== undefined
        ? raw.mateDepth
        : (lv >= 26 ? 5 : (lv >= 16 ? 3 : (lv >= 6 ? 1 : 0)))
    });
  }

  function runIterativeDeepeningSearch(b, h, rootSide, maxDepth, timeLimitMs, useQSearch, noiseAmount, lvConfig, moveCount) {
    const legal = generateLegalMoves(b, h, rootSide);
    if (legal.length === 0) return { move: null, score: 0, rankedMoves: [] };
    if (legal.length === 1) return { move: legal[0], score: 0, rankedMoves: [{ move: legal[0], score: 0 }] };

    const isRootMax = (rootSide === 'GOTE');
    const oppSide = isRootMax ? 'SENTE' : 'GOTE';
    const oppKing = findKing(b, oppSide);
    activeSearchLvConfig = lvConfig || null;
    activeSearchMoveCount = (typeof moveCount === 'number' && Number.isFinite(moveCount)) ? moveCount : 0;

    const moveNoiseMap = new Map();
    const safeNoise = typeof noiseAmount === 'number' ? noiseAmount : 0;
    if (safeNoise > 0) {
      for (let i = 0; i < legal.length; i++) {
        moveNoiseMap.set(legal[i], Math.random() * safeNoise * 2 - safeNoise);
      }
    }

    const startTime = nowMs();
    const budgetMs = timeLimitMs || 500;
    searchDeadline = startTime + budgetMs;
    searchAborted = false;
    searchNodeCount = 0;
    killerMovesTable = Array.from({ length: 24 }, function () { return [null, null]; });

    legal.sort(function (a, bMove) {
      return movePriority(b, bMove, rootSide, null, 0, oppKing) - movePriority(b, a, rootSide, null, 0, oppKing);
    });

    let bestMoveOverall = legal[0];
    let bestScoreOverall = isRootMax ? -Infinity : Infinity;
    let lastCompletedRanking = [];

    for (let currentDepth = 1; currentDepth <= maxDepth; currentDepth++) {
      legal.sort(function (a, bMove) {
        return movePriority(b, bMove, rootSide, bestMoveOverall, 0, oppKing) -
               movePriority(b, a, rootSide, bestMoveOverall, 0, oppKing);
      });

      let alpha = -Infinity;
      let beta = Infinity;
      let depthBestMove = legal[0];
      let depthBestScore = isRootMax ? -Infinity : Infinity;
      const currentDepthScores = [];

      for (let i = 0; i < legal.length; i++) {
        const m = legal[i];
        const st = cloneState(b, h);
        applyMoveOnClone(st, m, rootSide);

        const prevDeadline = searchDeadline;
        if (currentDepth === 1) {
          searchDeadline = 0;
          searchAborted = false;
        }

        const rawVal = minimax(st.b, st.h, currentDepth - 1, alpha, beta, !isRootMax, useQSearch, 1, 0);

        if (currentDepth === 1) {
          searchDeadline = prevDeadline;
        }

        if (searchAborted && currentDepth >= 2) {
          break;
        }

        const noiseVal = moveNoiseMap.get(m) || 0;
        const val = rawVal + (isRootMax ? noiseVal : -noiseVal);
        currentDepthScores.push({ move: m, score: val, rawScore: rawVal });

        if (isRootMax) {
          if (val > depthBestScore) {
            depthBestScore = val;
            depthBestMove = m;
          }
          if (val > alpha) alpha = val;
        } else {
          if (val < depthBestScore) {
            depthBestScore = val;
            depthBestMove = m;
          }
          if (val < beta) beta = val;
        }
      }

      if (!searchAborted || currentDepth === 1) {
        bestMoveOverall = depthBestMove;
        bestScoreOverall = depthBestScore;
        currentDepthScores.sort(function (a, bItem) {
          return isRootMax ? (bItem.score - a.score) : (a.score - bItem.score);
        });
        lastCompletedRanking = currentDepthScores;
      } else {
        break;
      }

      if (Math.abs(bestScoreOverall) >= 14500) break;
      if (nowMs() - startTime > budgetMs * 0.72) break;
    }

    return {
      move: bestMoveOverall,
      score: bestScoreOverall,
      rankedMoves: lastCompletedRanking
    };
  }

  function minimax(b, h, depth, alpha, beta, isMax, useQSearch, ply, checkExtCount) {
    searchNodeCount++;
    if ((searchNodeCount & 63) === 0 && searchDeadline > 0 && nowMs() > searchDeadline) {
      searchAborted = true;
      return evaluatePosition(b, h, activeSearchMoveCount, activeSearchLvConfig);
    }
    if (searchAborted) {
      return evaluatePosition(b, h, activeSearchMoveCount, activeSearchLvConfig);
    }

    const side = isMax ? 'GOTE' : 'SENTE';
    const oppSide = isMax ? 'SENTE' : 'GOTE';
    const inCheck = isKingInCheck(b, h, side);

    const allowCheckExt = !activeSearchLvConfig || activeSearchLvConfig.checkExt !== false;
    let effectiveDepth = depth;
    let nextCheckExtCount = checkExtCount;
    if (inCheck && allowCheckExt && checkExtCount < 2) {
      effectiveDepth += 1;
      nextCheckExtCount += 1;
    }

    if (effectiveDepth <= 0) {
      return useQSearch
        ? quiescenceSearch(b, h, alpha, beta, isMax, 3)
        : evaluatePosition(b, h, activeSearchMoveCount, activeSearchLvConfig);
    }

    const origAlpha = alpha;
    const origBeta = beta;
    const hashKey = computeZobristHash(b, h, side);
    const ttEntry = transpositionTable.get(hashKey);
    let ttBestMove = null;

    if (ttEntry) {
      ttBestMove = ttEntry.bestMove;
      if (ttEntry.depth >= effectiveDepth && ply > 1) {
        if (ttEntry.flag === 'EXACT') return ttEntry.score;
        if (ttEntry.flag === 'LOWER' && ttEntry.score > alpha) alpha = ttEntry.score;
        else if (ttEntry.flag === 'UPPER' && ttEntry.score < beta) beta = ttEntry.score;
        if (alpha >= beta) return ttEntry.score;
      }
    }

    const oppKing = findKing(b, oppSide);
    let moves = generatePseudoMoves(b, h, side);
    moves.sort(function (a, bMove) {
      return movePriority(b, bMove, side, ttBestMove, ply, oppKing) -
             movePriority(b, a, side, ttBestMove, ply, oppKing);
    });

    const maxBranch = inCheck ? moves.length : (effectiveDepth >= 3 ? 32 : 26);
    if (moves.length > maxBranch) {
      moves = moves.slice(0, maxBranch);
    }

    let legalSearched = 0;
    let bestLocalMove = null;

    if (isMax) {
      let maxEval = -Infinity;
      for (let i = 0; i < moves.length; i++) {
        const m = moves[i];
        if (b[m.toY][m.toX] && b[m.toY][m.toX].type === 'OU') return 16000 + effectiveDepth * 120;

        const st = cloneState(b, h);
        applyMoveOnClone(st, m, 'GOTE');
        if (isKingInCheck(st.b, st.h, 'GOTE')) continue;
        legalSearched++;

        let ev;
        const isTactical = Boolean(b[m.toY][m.toX] || m.promote);
        if (effectiveDepth >= 3 && legalSearched > 7 && !inCheck && !isTactical) {
          ev = minimax(st.b, st.h, effectiveDepth - 2, alpha, beta, false, useQSearch, ply + 1, nextCheckExtCount);
          if (ev > alpha && !searchAborted) {
            ev = minimax(st.b, st.h, effectiveDepth - 1, alpha, beta, false, useQSearch, ply + 1, nextCheckExtCount);
          }
        } else {
          ev = minimax(st.b, st.h, effectiveDepth - 1, alpha, beta, false, useQSearch, ply + 1, nextCheckExtCount);
        }

        if (searchAborted) {
          return maxEval === -Infinity
            ? evaluatePosition(b, h, activeSearchMoveCount, activeSearchLvConfig)
            : maxEval;
        }

        if (ev > maxEval) {
          maxEval = ev;
          bestLocalMove = m;
        }
        if (ev > alpha) alpha = ev;
        if (beta <= alpha) {
          if (!b[m.toY][m.toX]) recordKillerMove(m, ply);
          break;
        }
      }
      if (legalSearched === 0) {
        return -15500 - effectiveDepth * 100;
      }
      if (!searchAborted) {
        const flag = maxEval <= origAlpha ? 'UPPER' : (maxEval >= origBeta ? 'LOWER' : 'EXACT');
        storeTTEntry(hashKey, effectiveDepth, maxEval, flag, bestLocalMove);
      }
      return maxEval;
    } else {
      let minEval = Infinity;
      for (let i = 0; i < moves.length; i++) {
        const m = moves[i];
        if (b[m.toY][m.toX] && b[m.toY][m.toX].type === 'OU') return -16000 - effectiveDepth * 120;

        const st = cloneState(b, h);
        applyMoveOnClone(st, m, 'SENTE');
        if (isKingInCheck(st.b, st.h, 'SENTE')) continue;
        legalSearched++;

        let ev;
        const isTactical = Boolean(b[m.toY][m.toX] || m.promote);
        if (effectiveDepth >= 3 && legalSearched > 7 && !inCheck && !isTactical) {
          ev = minimax(st.b, st.h, effectiveDepth - 2, alpha, beta, true, useQSearch, ply + 1, nextCheckExtCount);
          if (ev < beta && !searchAborted) {
            ev = minimax(st.b, st.h, effectiveDepth - 1, alpha, beta, true, useQSearch, ply + 1, nextCheckExtCount);
          }
        } else {
          ev = minimax(st.b, st.h, effectiveDepth - 1, alpha, beta, true, useQSearch, ply + 1, nextCheckExtCount);
        }

        if (searchAborted) {
          return minEval === Infinity
            ? evaluatePosition(b, h, activeSearchMoveCount, activeSearchLvConfig)
            : minEval;
        }

        if (ev < minEval) {
          minEval = ev;
          bestLocalMove = m;
        }
        if (ev < beta) beta = ev;
        if (beta <= alpha) {
          if (!b[m.toY][m.toX]) recordKillerMove(m, ply);
          break;
        }
      }
      if (legalSearched === 0) {
        return 15500 + effectiveDepth * 100;
      }
      if (!searchAborted) {
        const flag = minEval <= origAlpha ? 'UPPER' : (minEval >= origBeta ? 'LOWER' : 'EXACT');
        storeTTEntry(hashKey, effectiveDepth, minEval, flag, bestLocalMove);
      }
      return minEval;
    }
  }

  function quiescenceSearch(b, h, alpha, beta, isMax, qDepth) {
    searchNodeCount++;
    if ((searchNodeCount & 63) === 0 && searchDeadline > 0 && nowMs() > searchDeadline) {
      searchAborted = true;
      return evaluatePosition(b, h, activeSearchMoveCount, activeSearchLvConfig);
    }
    const standPat = evaluatePosition(b, h, activeSearchMoveCount, activeSearchLvConfig);
    if (qDepth <= 0 || searchAborted) return standPat;

    const side = isMax ? 'GOTE' : 'SENTE';
    if (isMax) {
      if (standPat >= beta) return beta;
      if (alpha < standPat) alpha = standPat;
    } else {
      if (standPat <= alpha) return alpha;
      if (beta > standPat) beta = standPat;
    }

    const rawTactical = generateTacticalMoves(b, h, side);
    const promising = [];
    for (let i = 0; i < rawTactical.length; i++) {
      const m = rawTactical[i];
      const target = b[m.toY][m.toX];
      if (target && target.type === 'OU') {
        return isMax ? 16000 : -16000;
      }
      const seeVal = evaluateCaptureSEE(b, m, side);
      if (seeVal >= -80) {
        promising.push({ move: m, seeVal: seeVal });
      }
    }

    promising.sort(function (a, bItem) { return bItem.seeVal - a.seeVal; });
    const limit = Math.min(promising.length, 10);

    if (isMax) {
      for (let i = 0; i < limit; i++) {
        const m = promising[i].move;
        const st = cloneState(b, h);
        applyMoveOnClone(st, m, 'GOTE');
        if (isKingInCheck(st.b, st.h, 'GOTE')) continue;
        const score = quiescenceSearch(st.b, st.h, alpha, beta, false, qDepth - 1);
        if (searchAborted) return alpha;
        if (score >= beta) return beta;
        if (score > alpha) alpha = score;
      }
      return alpha;
    } else {
      for (let i = 0; i < limit; i++) {
        const m = promising[i].move;
        const st = cloneState(b, h);
        applyMoveOnClone(st, m, 'SENTE');
        if (isKingInCheck(st.b, st.h, 'SENTE')) continue;
        const score = quiescenceSearch(st.b, st.h, alpha, beta, true, qDepth - 1);
        if (searchAborted) return beta;
        if (score <= alpha) return alpha;
        if (score < beta) beta = score;
      }
      return beta;
    }
  }

  /* =========================================================
     7. 危機察知型定跡選択 ＆ AI着手決定 chooseAIMove(b, h, level, moveCount)
     ========================================================= */
  function hasGotePieceUnderThreat(b) {
    const senteAtk = computeAttackMap(b, 'SENTE');
    const goteAtk = computeAttackMap(b, 'GOTE');
    for (let y = 0; y < 9; y++) {
      for (let x = 0; x < 9; x++) {
        const p = b[y][x];
        if (!p || p.owner !== 'GOTE' || p.type === 'OU') continue;
        const val = PIECE_DEFS[p.type] ? PIECE_DEFS[p.type].val : 0;
        if (val < 300) continue;
        const sCell = senteAtk[y][x];
        const gCell = goteAtk[y][x];
        if (sCell.count > 0) {
          if (gCell.count === 0) return true;
          if (sCell.attackerMinVal < val - 60) return true;
          if (sCell.count > gCell.count) return true;
        }
      }
    }
    return false;
  }

  function hasSenteEarlyAggression(b) {
    for (let y = 0; y <= 4; y++) {
      for (let x = 0; x < 9; x++) {
        const p = b[y][x];
        if (!p || p.owner !== 'SENTE') continue;
        if (y <= 3) return true;
        if (y === 4 && (x === 7 || x === 1 || p.type !== 'FU')) {
          if (x === 7 && b[1][7] && b[1][7].owner === 'GOTE' && b[1][7].type === 'KA') {
            const def32 = b[1][6];
            if (!def32 || def32.owner !== 'GOTE') return true;
          }
          if (p.type !== 'FU') return true;
        }
      }
    }
    return false;
  }

  function chooseAIMove(b, h, level, moveCount) {
    const safeMoveCount = (typeof moveCount === 'number' && Number.isFinite(moveCount)) ? moveCount : 0;
    const legal = generateLegalMoves(b, h, 'GOTE');
    if (legal.length === 0) return null;
    if (legal.length === 1) return legal[0];

    const cfg = getAIConfigForLevel(level);

    // 1. 幼児〜入門帯のうっかりミス率
    if (cfg.blunder > 0 && Math.random() < cfg.blunder) {
      const safeOrMild = legal.filter(function (m) { return !b[m.toY][m.toX]; });
      if (safeOrMild.length > 0) {
        return safeOrMild[Math.floor(Math.random() * safeOrMild.length)];
      }
      return legal[Math.floor(Math.random() * legal.length)];
    }

    // 2. 即詰みソルバー
    if (cfg.mateSearch && cfg.mateDepth > 0) {
      const mateMove = findForcedMate(b, h, 'GOTE', cfg.mateDepth);
      if (mateMove) return mateMove;
    }

    // 3. 序盤定跡ブック参照前の3大危機・好機チェック
    const hasProfitableCapture = legal.some(function (m) {
      const target = b[m.toY][m.toX];
      return Boolean(target && evaluateCaptureSEE(b, m, 'GOTE') >= 100);
    });
    const underPieceThreat = hasGotePieceUnderThreat(b);
    const underEarlyAggression = hasSenteEarlyAggression(b);

    if (
      safeMoveCount <= 20 &&
      !isKingInCheck(b, h, 'GOTE') &&
      !hasProfitableCapture &&
      !underPieceThreat &&
      !underEarlyAggression
    ) {
      const bookList = (AI_OPENING_BOOKS && AI_OPENING_BOOKS[cfg.style])
        ? AI_OPENING_BOOKS[cfg.style]
        : AI_FALLBACK_OPENINGS[cfg.style];

      if (Array.isArray(bookList)) {
        for (let i = 0; i < bookList.length; i++) {
          const entry = bookList[i];
          let cand = null;

          if (entry.length >= 5) {
            let fSuji, fDan, tSuji, tDan, pType;
            if (typeof entry[2] === 'string') {
              tSuji = entry[0]; tDan = entry[1]; pType = entry[2]; fSuji = entry[3]; fDan = entry[4];
            } else {
              fSuji = entry[0]; fDan = entry[1]; tSuji = entry[2]; tDan = entry[3]; pType = entry[4];
            }
            const fx = 9 - fSuji;
            const fy = fDan - 1;
            const tx = 9 - tSuji;
            const ty = tDan - 1;
            if (b[ty] && b[ty][tx] && b[ty][tx].owner === 'GOTE' && b[ty][tx].type === pType) continue;
            cand = legal.find(function (m) {
              return !isDropMove(m) &&
                m.fromX === fx && m.fromY === fy &&
                m.toX === tx && m.toY === ty &&
                b[m.fromY][m.fromX] && b[m.fromY][m.fromX].type === pType &&
                !b[ty][tx];
            });
          } else if (entry.length >= 3) {
            const tSuji = entry[0];
            const tDan = entry[1];
            const pType = entry[2];
            const tx = 9 - tSuji;
            const ty = tDan - 1;
            if (b[ty] && b[ty][tx] && b[ty][tx].owner === 'GOTE' && b[ty][tx].type === pType) continue;
            cand = legal.find(function (m) {
              return !isDropMove(m) &&
                m.toX === tx && m.toY === ty &&
                b[m.fromY][m.fromX] && b[m.fromY][m.fromX].type === pType &&
                !b[ty][tx];
            });
          }

          if (
            cand &&
            evaluateCaptureSEE(b, cand, 'GOTE') >= 0 &&
            !isSquareDangerousAfterMove(b, h, 'GOTE', cand)
          ) {
            return cand;
          }
        }
      }
    }

    // 4. 反復深化実戦探索
    const bestResult = runIterativeDeepeningSearch(
      b,
      h,
      'GOTE',
      cfg.maxDepth,
      cfg.timeLimit,
      cfg.qSearch,
      cfg.noise,
      cfg,
      safeMoveCount
    );
    return bestResult.move || legal[0];
  }

  /* =========================================================
     8. 日本語棋譜表記・棋譜エントリ・投了処理・師範の二択指南・見落とし検出
     ========================================================= */
  function formatMoveNotation(b, move, side) {
    if (!move) return '';
    const s = side || 'SENTE';
    const mark = s === 'SENTE' ? '▲' : '△';
    const suji = 9 - move.toX;
    const dan = move.toY + 1;
    const sujiStr = ZENKAKU_SUJI[suji] || String(suji);
    const danStr = KANJI_DAN[dan] || String(dan);

    if (isDropMove(move)) {
      const dType = getMoveDropType(move);
      const pName = (PIECE_DEFS[dType] && PIECE_DEFS[dType].kanji) ? PIECE_DEFS[dType].kanji : dType;
      return mark + sujiStr + danStr + pName + '打';
    }

    const srcPiece = (b && b[move.fromY]) ? b[move.fromY][move.fromX] : null;
    const srcType = (srcPiece && srcPiece.type) ? srcPiece.type : (move.type || null);
    let pName = '駒';
    if (srcType === 'OU') {
      pName = s === 'SENTE' ? '玉' : '王';
    } else if (srcType && PIECE_DEFS[srcType]) {
      pName = PIECE_DEFS[srcType].kanji;
    } else if (srcType) {
      pName = srcType;
    }
    const fromSuji = 9 - move.fromX;
    const fromDan = move.fromY + 1;
    const fromDanStr = KANJI_DAN[fromDan] || String(fromDan);
    const promStr = move.promote ? '成' : '';
    return mark + sujiStr + danStr + pName + promStr + '(' + fromSuji + fromDanStr + ')';
  }

  function createKifuEntry(moveNumber, boardBefore, move, side) {
    const s = side || 'SENTE';
    const notation = formatMoveNotation(boardBefore, move, s);
    return {
      moveNumber: moveNumber,
      side: s,
      notation: notation,
      isDrop: isDropMove(move),
      fromX: isDropMove(move) ? null : move.fromX,
      fromY: isDropMove(move) ? null : move.fromY,
      toX: move.toX,
      toY: move.toY,
      type: isDropMove(move) ? getMoveDropType(move) : (move.type || (boardBefore[move.fromY] && boardBefore[move.fromY][move.fromX] ? boardBefore[move.fromY][move.fromX].type : null)),
      promote: Boolean(move.promote)
    };
  }

  function resignGame(side) {
    const resignedSide = side === 'GOTE' ? 'GOTE' : 'SENTE';
    const winner = resignedSide === 'SENTE' ? 'GOTE' : 'SENTE';
    return {
      winner: winner,
      isResign: true,
      resignedSide: resignedSide,
      stampText: '投了',
      stampType: 'resign'
    };
  }

  function buildMoveReasonDescription(b, h, move, side) {
    const s = side || 'SENTE';
    const opp = s === 'SENTE' ? 'GOTE' : 'SENTE';
    const stAfter = cloneState(b, h);
    applyMoveOnClone(stAfter, move, s);
    const captured = b[move.toY][move.toX];

    if (isKingInCheck(b, h, s)) {
      return '🛡️ 王手を確実にしのいで自玉の安全を確保する受けの要所です！';
    }
    if (isKingInCheck(stAfter.b, stAfter.h, opp)) {
      if (generateLegalMoves(stAfter.b, stAfter.h, opp).length === 0) {
        return '👑 一撃で相手玉を詰ませる決め手です！';
      }
      return '🔥 相手の王様に鋭く王手をかけて主導権を握る勝負手です！';
    }
    if (captured && PIECE_DEFS[captured.type] && PIECE_DEFS[captured.type].val >= 500) {
      return '💥 相手の重要駒「' + PIECE_DEFS[captured.type].kanji + '」を捕獲して大きく駒得します！';
    }
    if (move.promote) {
      return '✨ 駒を「成る」ことで攻撃力を一気にパワーアップさせます！';
    }
    if (!isDropMove(move) && b[move.fromY][move.fromX] && b[move.fromY][move.fromX].type === 'OU') {
      return '🏯 王様を安全な囲いへ移動して守りを固める好手です！';
    }
    if (isDropMove(move)) {
      const dt = getMoveDropType(move);
      const k = (PIECE_DEFS[dt] && PIECE_DEFS[dt].kanji) ? PIECE_DEFS[dt].kanji : dt;
      return '🎯 持ち駒の「' + k + '」を急所に打ち込んで攻守に効かせます！';
    }
    if (captured && PIECE_DEFS[captured.type]) {
      return '⚔️ 相手の「' + PIECE_DEFS[captured.type].kanji + '」を取りつつ前線を押し上げます！';
    }
    return '⚖️ 陣形のバランスを整えて形勢を良くする着実な一手です！';
  }

  function predictExpectedAiReply(b, h, playerMove, moveCount) {
    const stAfter = cloneState(b, h);
    applyMoveOnClone(stAfter, playerMove, 'SENTE');
    const goteLegal = generateLegalMoves(stAfter.b, stAfter.h, 'GOTE');
    if (goteLegal.length === 0) {
      return { move: null, notation: '（即詰み！）' };
    }

    const replySearch = runIterativeDeepeningSearch(stAfter.b, stAfter.h, 'GOTE', 2, 110, true, 0, null, (moveCount || 0) + 1);
    const replyMove = replySearch.move || goteLegal[0];
    return {
      move: replyMove,
      notation: formatMoveNotation(stAfter.b, replyMove, 'GOTE')
    };
  }

  function checkPlayerBlunderRisk(b, h) {
    const risks = [];
    if (!b || b.length < 9) return risks;
    const goteAtkMap = computeAttackMap(b, 'GOTE');
    const senteAtkMap = computeAttackMap(b, 'SENTE');

    const majorTypes = { RY: true, HI: true, UM: true, KA: true };
    const importantTypes = { RY: true, HI: true, UM: true, KA: true, KI: true, GI: true, NG: true, NK: true, NY: true, TO: true };

    for (let y = 0; y < 9; y++) {
      for (let x = 0; x < 9; x++) {
        const p = b[y][x];
        if (!p || p.owner !== 'SENTE' || !importantTypes[p.type]) continue;

        const gCell = goteAtkMap[y][x];
        if (gCell.count === 0) continue;

        const sCell = senteAtkMap[y][x];
        const myVal = PIECE_DEFS[p.type] ? PIECE_DEFS[p.type].val : 100;
        const minAttackerVal = gCell.attackerMinVal;

        let riskScore = 0;
        let isUnprotected = false;

        if (sCell.count === 0) {
          riskScore = myVal;
          isUnprotected = true;
        } else if (minAttackerVal < myVal - 60) {
          riskScore = myVal - minAttackerVal;
        } else if (gCell.count > sCell.count) {
          riskScore = myVal * 0.75;
        }

        if (riskScore >= 180) {
          const suji = 9 - x;
          const dan = y + 1;
          const pieceKanji = PIECE_DEFS[p.type] ? PIECE_DEFS[p.type].kanji : p.type;
          const coordText = (ZENKAKU_SUJI[suji] || suji) + (KANJI_DAN[dan] || dan);
          let cheapestAttacker = null;
          for (let i = 0; i < gCell.attackers.length; i++) {
            const cur = gCell.attackers[i];
            if (!cheapestAttacker || cur.val < cheapestAttacker.val) cheapestAttacker = cur;
          }
          const attackerKanji = (cheapestAttacker && PIECE_DEFS[cheapestAttacker.type])
            ? PIECE_DEFS[cheapestAttacker.type].kanji
            : '駒';

          const statusDesc = isUnprotected
            ? '守りの紐がなく相手の「' + attackerKanji + '」にタダで取られる危険があります'
            : '相手の「' + attackerKanji + '」に狙われており交換になると駒損します';

          risks.push({
            x: x,
            y: y,
            suji: suji,
            dan: dan,
            coordText: coordText,
            type: p.type,
            kanji: pieceKanji,
            isMajor: Boolean(majorTypes[p.type]),
            val: myVal,
            riskScore: riskScore,
            attackerKanji: attackerKanji,
            isUnprotected: isUnprotected,
            message: '⚠️ 注意：' + coordText + 'の【' + pieceKanji + '】が' + statusDesc + '！'
          });
        }
      }
    }

    risks.sort(function (a, bItem) {
      return (bItem.riskScore - a.riskScore) || (bItem.val - a.val);
    });
    return risks;
  }

  function getBestHintMoveForPlayer(b, h, moveCount, isPuzzle) {
    const safeMoveCount = (typeof moveCount === 'number' && Number.isFinite(moveCount)) ? moveCount : 0;
    const puzzleFlag = Boolean(isPuzzle);
    const legal = generateLegalMoves(b, h, 'SENTE');
    if (legal.length === 0) return null;

    // 1. 先手視点1〜3手即詰みチェック
    const mateMove = findForcedMate(b, h, 'SENTE', 3);
    if (mateMove) {
      const notation = formatMoveNotation(b, mateMove, 'SENTE');
      const reply = predictExpectedAiReply(b, h, mateMove, safeMoveCount);
      const reason = '⚡ 相手玉に即詰みがあります！王手を続けて一気に詰ませましょう！';
      const bestMoveObj = Object.assign({}, mateMove, { notation: notation, reason: reason });
      return Object.assign({}, mateMove, {
        move: mateMove,
        bestMove: bestMoveObj,
        secondMove: null,
        notation: notation,
        reason: reason,
        expectedReply: reply.move,
        expectedReplyNotation: reply.notation,
        secondaryMove: null,
        secondaryNotation: null,
        secondaryReason: null,
        isMate: true,
        dangerWarning: null,
        guideText: '💡 師範の指南：【' + notation + '】（予想応手: ' + reply.notation + '） ' + reason,
        score: 15000,
        candidates: [
          {
            rank: 1,
            label: '本命（詰み筋）',
            move: mateMove,
            notation: notation,
            score: 15000,
            evalDiff: 0,
            reason: reason,
            expectedReply: reply.notation
          }
        ],
        blunderRisk: null,
        blunderRisks: []
      });
    }

    // 2. 詰将棋モードの場合は王手になる手から選択
    if (puzzleFlag) {
      const checkMoves = legal.filter(function (m) {
        const st = cloneState(b, h);
        applyMoveOnClone(st, m, 'SENTE');
        return isKingInCheck(st.b, st.h, 'GOTE');
      });
      if (checkMoves.length > 0) {
        const chosen = checkMoves[0];
        const notation = formatMoveNotation(b, chosen, 'SENTE');
        const reply = predictExpectedAiReply(b, h, chosen, safeMoveCount);
        const reason = '🧩 相手の王様の逃げ道をふさぐ急所の王手です！';
        const bestMoveObj = Object.assign({}, chosen, { notation: notation, reason: reason });
        return Object.assign({}, chosen, {
          move: chosen,
          bestMove: bestMoveObj,
          secondMove: null,
          notation: notation,
          reason: reason,
          expectedReply: reply.move,
          expectedReplyNotation: reply.notation,
          secondaryMove: null,
          secondaryNotation: null,
          secondaryReason: null,
          isMate: false,
          dangerWarning: null,
          guideText: '💡 詰将棋ヒント：【' + notation + '】 ' + reason,
          score: 9999,
          candidates: [
            {
              rank: 1,
              label: '本命',
              move: chosen,
              notation: notation,
              score: 9999,
              evalDiff: 0,
              reason: reason,
              expectedReply: reply.notation
            }
          ],
          blunderRisk: null,
          blunderRisks: []
        });
      }
    }

    // 3. 通常対局：先手視点での反復深化探索
    const advisorCfg = getAIConfigForLevel(26);
    const searchRes = runIterativeDeepeningSearch(b, h, 'SENTE', 4, 420, true, 0, advisorCfg, safeMoveCount);
    const best = searchRes.move || legal[0];
    const notation = formatMoveNotation(b, best, 'SENTE');
    const reply = predictExpectedAiReply(b, h, best, safeMoveCount);
    const reason = buildMoveReasonDescription(b, h, best, 'SENTE');

    const rankedList = (Array.isArray(searchRes.rankedMoves) && searchRes.rankedMoves.length > 0)
      ? searchRes.rankedMoves
      : [{ move: best, score: searchRes.score }];

    const candidates = [];
    const rankLabels = ['本命', '次善手', '有力手'];
    const seenKeys = new Set();
    const topSenteScore = -rankedList[0].score;

    for (let i = 0; i < rankedList.length && candidates.length < 3; i++) {
      const item = rankedList[i];
      const mv = item.move;
      const dedupKey = !isDropMove(mv)
        ? ('B_' + mv.fromX + '_' + mv.fromY + '_' + mv.toX + '_' + mv.toY)
        : ('H_' + getMoveDropType(mv) + '_' + mv.toX + '_' + mv.toY);
      if (seenKeys.has(dedupKey)) continue;
      seenKeys.add(dedupKey);

      const candNotation = formatMoveNotation(b, mv, 'SENTE');
      const candSenteScore = Math.round(-item.score);
      const candReason = candidates.length === 0 ? reason : buildMoveReasonDescription(b, h, mv, 'SENTE');
      const candReplyObj = candidates.length === 0 ? reply : predictExpectedAiReply(b, h, mv, safeMoveCount);

      candidates.push({
        rank: candidates.length + 1,
        label: rankLabels[candidates.length] || ('候補' + (candidates.length + 1)),
        move: mv,
        notation: candNotation,
        score: candSenteScore,
        evalDiff: Math.round(candSenteScore - topSenteScore),
        reason: candReason,
        expectedReply: candReplyObj.notation,
        expectedReplyMove: candReplyObj.move
      });
    }

    const blunderRisks = checkPlayerBlunderRisk(b, h);
    const topRisk = blunderRisks.length > 0 ? blunderRisks[0] : null;
    const dangerWarning = topRisk ? topRisk.message : null;
    const fullReason = dangerWarning ? (reason + '（' + dangerWarning + '）') : reason;

    const bestMoveObj = Object.assign({}, best, { notation: notation, reason: fullReason });
    const secondary = candidates.length >= 2 ? candidates[1] : null;
    const secondMoveObj = secondary
      ? Object.assign({}, secondary.move, { notation: secondary.notation, reason: secondary.reason })
      : null;

    return Object.assign({}, best, {
      move: best,
      bestMove: bestMoveObj,
      secondMove: secondMoveObj,
      notation: notation,
      reason: fullReason,
      expectedReply: reply.move,
      expectedReplyNotation: reply.notation,
      secondaryMove: secondary ? secondary.move : null,
      secondaryNotation: secondary ? secondary.notation : null,
      secondaryReason: secondary ? secondary.reason : null,
      isMate: false,
      dangerWarning: dangerWarning,
      guideText: '💡 師範の指南：【' + notation + '】（予想応手: ' + reply.notation + '） ' + fullReason,
      score: Math.round(-searchRes.score),
      candidates: candidates,
      blunderRisk: topRisk,
      blunderRisks: blunderRisks
    });
  }

  /* =========================================================
     9. 戦法・囲い・手筋 リアルタイム成立判定（純粋関数版）
     ========================================================= */
  function hasSidePieceAt(b, side, suji, dan, expectedType) {
    const s = side === 'SENTE' ? suji : (10 - suji);
    const d = side === 'SENTE' ? dan : (10 - dan);
    const x = 9 - s;
    const y = d - 1;
    if (x < 0 || x > 8 || y < 0 || y > 8) return false;
    const p = b[y] && b[y][x];
    if (!p || p.owner !== side) return false;
    if (Array.isArray(expectedType)) return expectedType.indexOf(p.type) !== -1;
    return p.type === expectedType;
  }

  function evaluateSpecialRuleFn(fnName, b, h, context) {
    const m = context.lastPlayerMoveObj || null;
    const moveCount = context.moveCount || 0;
    const playerOuteCount = context.playerOuteCount || 0;
    const goteKing = findKing(b, 'GOTE');
    const isCheckNow = isKingInCheck(b, h, 'GOTE');
    const senteHand = (h && h.SENTE) ? h.SENTE : {};

    const countBoardPieces = function (types) {
      let c = 0;
      for (let y = 0; y < 9; y++) {
        for (let x = 0; x < 9; x++) {
          const p = b[y][x];
          if (p && p.owner === 'SENTE' && types.indexOf(p.type) !== -1) c++;
        }
      }
      return c;
    };

    const destPiece = (m && b[m.toY]) ? b[m.toY][m.toX] : null;
    const mIsDrop = isDropMove(m);
    const mDropType = getMoveDropType(m);

    switch (fnName) {
      case 'checkKakugawari': return (senteHand.KA || 0) > 0 && moveCount <= 24;
      case 'checkTwoRooks':   return countBoardPieces(['HI', 'RY']) >= 2;
      case 'checkTwoBishops': return countBoardPieces(['KA', 'UM']) >= 2;
      case 'ts_tokin':   return Boolean(m && m.promote && destPiece && destPiece.type === 'TO');
      case 'ts_ryu':     return Boolean(m && m.promote && destPiece && destPiece.type === 'RY');
      case 'ts_uma':     return Boolean(m && m.promote && destPiece && destPiece.type === 'UM');
      case 'ts_narigin': return Boolean(m && m.promote && destPiece && destPiece.type === 'NG');
      case 'ts_narikei': return Boolean(m && m.promote && destPiece && destPiece.type === 'NK');
      case 'ts_narikyo': return Boolean(m && m.promote && destPiece && destPiece.type === 'NY');
      case 'ts_tokin3':  return countBoardPieces(['TO']) >= 3;
      case 'ts_twoRyu':  return countBoardPieces(['RY']) >= 2;
      case 'ts_twoUma':  return countBoardPieces(['UM']) >= 2;
      case 'ts_ryuUma':  return countBoardPieces(['RY']) >= 1 && countBoardPieces(['UM']) >= 1;
      case 'ts_outeBisha':
        return isCheckNow && generatePseudoMoves(b, h, 'SENTE').some(function (mv) {
          const t = b[mv.toY][mv.toX];
          return Boolean(t && t.owner === 'GOTE' && (t.type === 'HI' || t.type === 'RY'));
        });
      case 'ts_outeKaku':
        return isCheckNow && generatePseudoMoves(b, h, 'SENTE').some(function (mv) {
          const t = b[mv.toY][mv.toX];
          return Boolean(t && t.owner === 'GOTE' && (t.type === 'KA' || t.type === 'UM'));
        });
      case 'ts_fundoshiKei': {
        if (!m || !destPiece || destPiece.type !== 'KE') return false;
        let forkCnt = 0;
        const offsets = [[-1, -2], [1, -2]];
        for (let i = 0; i < offsets.length; i++) {
          const nx = m.toX + offsets[i][0];
          const ny = m.toY + offsets[i][1];
          if (nx >= 0 && nx < 9 && ny >= 0 && ny < 9) {
            const t = b[ny][nx];
            if (t && t.owner === 'GOTE' && PIECE_DEFS[t.type] && PIECE_DEFS[t.type].val >= 500) forkCnt++;
          }
        }
        return forkCnt >= 2;
      }
      case 'ts_jujiBisha':
        if (!m || !destPiece || (destPiece.type !== 'HI' && destPiece.type !== 'RY')) return false;
        return generatePseudoMoves(b, h, 'SENTE').filter(function (mv) {
          const t = b[mv.toY][mv.toX];
          return !isDropMove(mv) && mv.fromX === m.toX && mv.fromY === m.toY &&
            t && t.owner === 'GOTE' && PIECE_DEFS[t.type] && PIECE_DEFS[t.type].val >= 500;
        }).length >= 2;
      case 'ts_atamaKin':
        return Boolean(isCheckNow && goteKing && goteKing.y + 1 < 9 &&
          b[goteKing.y + 1][goteKing.x] &&
          b[goteKing.y + 1][goteKing.x].owner === 'SENTE' &&
          b[goteKing.y + 1][goteKing.x].type === 'KI');
      case 'ts_haraGin':
        return Boolean(isCheckNow && goteKing && m && destPiece && destPiece.type === 'GI' &&
          m.toY === goteKing.y && Math.abs(m.toX - goteKing.x) === 1);
      case 'ts_shiriKin':
        return Boolean(isCheckNow && goteKing && goteKing.y - 1 >= 0 &&
          b[goteKing.y - 1][goteKing.x] &&
          b[goteKing.y - 1][goteKing.x].owner === 'SENTE' &&
          b[goteKing.y - 1][goteKing.x].type === 'KI');
      case 'ts_ikkenRyu':
        if (!goteKing) return false;
        for (let y = 0; y < 9; y++) {
          for (let x = 0; x < 9; x++) {
            const p = b[y][x];
            if (p && p.owner === 'SENTE' && p.type === 'RY') {
              if ((Math.abs(x - goteKing.x) === 2 && y === goteKing.y) ||
                  (Math.abs(y - goteKing.y) === 2 && x === goteKing.x)) return true;
            }
          }
        }
        return false;
      case 'ts_tarefu':   return Boolean(m && mIsDrop && mDropType === 'FU' && m.toY === 3);
      case 'ts_tatakiFu': return Boolean(m && mIsDrop && mDropType === 'FU' && m.toY >= 1 && b[m.toY - 1][m.toX] && b[m.toY - 1][m.toX].owner === 'GOTE');
      case 'ts_sokofu':   return Boolean(m && mIsDrop && mDropType === 'FU' && m.toY === 8);
      case 'ts_wariGin':  return Boolean(m && mIsDrop && mDropType === 'GI' && m.toY === 2);
      case 'ts_dropHi':   return Boolean(m && mIsDrop && mDropType === 'HI' && m.toY <= 2);
      case 'ts_dropKa':   return Boolean(m && mIsDrop && mDropType === 'KA' && m.toY <= 2);
      case 'ts_dropKy':   return Boolean(m && mIsDrop && mDropType === 'KY');
      case 'ts_dropKe':   return Boolean(m && mIsDrop && mDropType === 'KE');
      case 'ts_firstOute': return isCheckNow;
      case 'ts_capHi':    return (senteHand.HI || 0) >= 1;
      case 'ts_capKa':    return (senteHand.KA || 0) >= 1;
      case 'ts_richHand': return Object.keys(senteHand).filter(function (k) { return senteHand[k] > 0; }).length >= 5;
      case 'ts_pawnRich': return (senteHand.FU || 0) >= 5;
      case 'ts_nyugyoku': {
        const sk = findKing(b, 'SENTE');
        return Boolean(sk && sk.y <= 2);
      }
      case 'ts_kingWalk': {
        const sk2 = findKing(b, 'SENTE');
        return Boolean(sk2 && sk2.y <= 5);
      }
      case 'ts_edgeBreak':
        for (let y = 0; y <= 2; y++) {
          if ((b[y][0] && b[y][0].owner === 'SENTE') || (b[y][8] && b[y][8].owner === 'SENTE')) return true;
        }
        return false;
      case 'ts_centerBreak':
        for (let y = 0; y <= 2; y++) {
          if (b[y][4] && b[y][4].owner === 'SENTE') return true;
        }
        return false;
      case 'ts_longOute':
        return Boolean(isCheckNow && m && destPiece &&
          (destPiece.type === 'HI' || destPiece.type === 'RY' || destPiece.type === 'KA' || destPiece.type === 'UM' || destPiece.type === 'KY') &&
          goteKing && (Math.abs(m.toX - goteKing.x) >= 2 || Math.abs(m.toY - goteKing.y) >= 2));
      case 'ts_knightOute': return Boolean(isCheckNow && m && destPiece && destPiece.type === 'KE');
      case 'ts_scrum': {
        let gs = 0;
        for (let y = 6; y <= 8; y++) {
          for (let x = 0; x < 9; x++) {
            const p = b[y][x];
            if (p && p.owner === 'SENTE' && (p.type === 'KI' || p.type === 'GI')) gs++;
          }
        }
        return gs >= 4 && moveCount >= 8;
      }
      case 'ts_promoArmy':  return countBoardPieces(['TO', 'NY', 'NK', 'NG', 'UM', 'RY']) >= 4;
      case 'ts_outeRush':   return playerOuteCount >= 5;
      case 'ts_dropFuDeep': return Boolean(m && mIsDrop && mDropType === 'FU' && m.toY <= 2);
      case 'ts_dropKiDeep': return Boolean(m && mIsDrop && mDropType === 'KI' && m.toY <= 2);
      case 'ts_ryuRank1':
        for (let x = 0; x < 9; x++) {
          if (b[0][x] && b[0][x].owner === 'SENTE' && b[0][x].type === 'RY') return true;
        }
        return false;
      case 'ts_umaHome':
        for (let y = 6; y <= 8; y++) {
          for (let x = 0; x < 9; x++) {
            if (b[y][x] && b[y][x].owner === 'SENTE' && b[y][x].type === 'UM') return true;
          }
        }
        return false;
      case 'ts_unpromoteChoice': return Boolean(m && m.canPromote && !m.promote);
      case 'ts_capKi': return (senteHand.KI || 0) >= 1;
      case 'ts_capGi': return (senteHand.GI || 0) >= 1;
      case 'ts_capKe': return (senteHand.KE || 0) >= 1;
      case 'ts_capKy': return (senteHand.KY || 0) >= 1;
      case 'ts_tokinOute':  return Boolean(isCheckNow && m && destPiece && destPiece.type === 'TO');
      case 'ts_ryuOute':    return Boolean(isCheckNow && m && destPiece && destPiece.type === 'RY');
      case 'ts_umaOute':    return Boolean(isCheckNow && m && destPiece && destPiece.type === 'UM');
      case 'ts_fuPushOute': return Boolean(isCheckNow && m && !mIsDrop && destPiece && destPiece.type === 'FU');
      case 'ts_fuDropOute': return Boolean(isCheckNow && m && mIsDrop && mDropType === 'FU');
      case 'ts_goldSilverRich': return ((senteHand.KI || 0) + (senteHand.GI || 0)) >= 4;
      case 'ts_bothMajorHand':  return (senteHand.HI || 0) >= 1 && (senteHand.KA || 0) >= 1;
      case 'ts_sokoKin': return Boolean(m && mIsDrop && mDropType === 'KI' && m.toY === 8);
      case 'ts_outeKin':
        return isCheckNow && generatePseudoMoves(b, h, 'SENTE').some(function (mv) {
          const t = b[mv.toY][mv.toX];
          return Boolean(t && t.owner === 'GOTE' && t.type === 'KI');
        });
      case 'ts_pawn10': return (senteHand.FU || 0) >= 10;
      case 'ts_promo6': return countBoardPieces(['TO', 'NY', 'NK', 'NG', 'UM', 'RY']) >= 6;
      default: return false;
    }
  }

  function checkPatternMatchForSide(b, h, rule, side, context) {
    if (!rule) return false;
    if (rule.fn) {
      return side === 'SENTE' ? evaluateSpecialRuleFn(rule.fn, b, h, context) : false;
    }
    if (!Array.isArray(rule.req)) return false;

    const normalOk = rule.req.every(function (cond) {
      return hasSidePieceAt(b, side, cond[0], cond[1], cond[2]);
    });
    if (normalOk) return true;
    if (rule.mirror !== false) {
      const mirrorOk = rule.req.every(function (cond) {
        return hasSidePieceAt(b, side, 10 - cond[0], cond[1], cond[2]);
      });
      if (mirrorOk) return true;
    }
    return false;
  }

  function scanCollectionsForSide(b, h, side, context) {
    const ctx = context || {};
    const moveCount = typeof ctx.moveCount === 'number' ? ctx.moveCount : 0;
    if (moveCount < 1) return [];

    const already = ctx.alreadyTriggeredSet;
    const isAlreadyTriggered = function (id) {
      if (!already) return false;
      if (already instanceof Set) return already.has(id);
      if (Array.isArray(already)) return already.indexOf(id) !== -1;
      return Boolean(already[id]);
    };

    const matched = [];
    for (let i = 0; i < TROPHY_CATALOG.length; i++) {
      const item = TROPHY_CATALOG[i];
      if (!item || !item.rule || isAlreadyTriggered(item.id)) continue;
      if (side === 'GOTE' && !item.rule.req) continue;
      if (checkPatternMatchForSide(b, h, item.rule, side, ctx)) {
        matched.push(item);
      }
    }
    return matched;
  }

  /* =========================================================
     10. メダル集計・コレクター称号・対局終了実績・段級位・セーブ検証
     ========================================================= */
  function computeMedalSummary(unlockedIds) {
    const counts = { bronze: 0, silver: 0, gold: 0, legend: 0 };
    const seen = new Set();
    let totalPoints = 0;
    let totalUnlocked = 0;

    if (Array.isArray(unlockedIds)) {
      for (let i = 0; i < unlockedIds.length; i++) {
        const id = unlockedIds[i];
        if (typeof id !== 'string' || seen.has(id)) continue;
        const item = TROPHY_BY_ID[id];
        if (!item) continue;
        seen.add(id);
        totalUnlocked++;
        const r = item.rarity;
        if (counts[r] !== undefined) {
          counts[r]++;
        }
        const tier = MEDAL_TIERS[r];
        totalPoints += (typeof item.medalPoints === 'number')
          ? item.medalPoints
          : (tier ? tier.points : 1);
      }
    }

    let collectorRank = MEDAL_COLLECTOR_RANKS[0] || { minPoints: 0, title: '入門コレクター', icon: '🥉' };
    for (let i = 0; i < MEDAL_COLLECTOR_RANKS.length; i++) {
      if (totalPoints >= MEDAL_COLLECTOR_RANKS[i].minPoints) {
        collectorRank = MEDAL_COLLECTOR_RANKS[i];
      }
    }

    return {
      totalUnlocked: totalUnlocked,
      totalCatalog: TROPHY_CATALOG.length,
      counts: counts,
      totalPoints: totalPoints,
      collectorRank: {
        minPoints: collectorRank.minPoints,
        title: collectorRank.title,
        icon: collectorRank.icon
      }
    };
  }

  function checkLevelRangeCleared(user, startLv, endLv) {
    if (!user || !user.levelStats) return false;
    for (let k = startLv; k <= endLv; k++) {
      if (!user.levelStats[k] || (user.levelStats[k].w || 0) <= 0) return false;
    }
    return true;
  }

  function evaluateMatchEndRecords(user, matchStats) {
    const u = user || {};
    const stats = matchStats || {};
    const existingSet = new Set(Array.isArray(u.trophies) ? u.trophies : []);
    const earned = [];

    const tryAward = function (id) {
      if (!TROPHY_BY_ID[id]) return;
      if (existingSet.has(id)) return;
      existingSet.add(id);
      earned.push(id);
    };

    if (stats.naviCompleted) {
      tryAward('rc_ex_26');
    }

    if (stats.isPuzzle) {
      if (stats.winner === 'SENTE') {
        let pzNum = 0;
        if (typeof stats.puzzleId === 'string') {
          const m = stats.puzzleId.match(/pz_(\d+)/);
          if (m) pzNum = parseInt(m[1], 10);
          else {
            const idx = TSUME_PUZZLES.findIndex(function (p) { return p.id === stats.puzzleId; });
            if (idx >= 0) pzNum = idx + 1;
          }
        }
        if (pzNum >= 1 && pzNum <= 10) {
          tryAward('rc_pz_' + pzNum);
        }
        const clearedSet = new Set(Array.isArray(u.clearedPuzzles) ? u.clearedPuzzles : []);
        if (stats.puzzleId) clearedSet.add(stats.puzzleId);
        if (clearedSet.size >= 10) {
          tryAward('rc_ex_27');
        }
      }
    } else if (stats.winner === 'SENTE') {
      const lv = Math.max(1, Math.min(30, parseInt(stats.level, 10) || 1));
      const handicap = stats.handicap || 'none';
      const moveCount = typeof stats.moveCount === 'number' ? stats.moveCount : 0;
      const lvWins = (u.levelStats && u.levelStats[lv] && u.levelStats[lv].w) ? u.levelStats[lv].w : 0;

      tryAward('rc_ex_01');
      tryAward('rc_lv_' + lv);
      if (lvWins >= 3) tryAward('rc_lv3w_' + lv);

      if (!stats.usedUndo) tryAward('rc_ex_02');
      if (moveCount <= 40) tryAward('rc_ex_03');
      if (moveCount <= 25) tryAward('rc_ex_04');
      if (moveCount >= 80) tryAward('rc_ex_05');
      if (stats.lostPlayerPieceCount === 0) tryAward('rc_ex_06');
      if (!stats.lostMajorPiece) tryAward('rc_ex_07');
      if (stats.usedPromote) tryAward('rc_ex_08');
      if (stats.usedDrop) tryAward('rc_ex_09');

      const winStreak = u.winStreak || 0;
      if (winStreak >= 3) tryAward('rc_ex_10');
      if (winStreak >= 5) tryAward('rc_ex_11');
      if (winStreak >= 10) tryAward('rc_ex_12');

      const totalWins = u.totalWins || 0;
      if (totalWins >= 3) tryAward('rc_ex_13');
      if (totalWins >= 5) tryAward('rc_ex_14');
      if (totalWins >= 10) tryAward('rc_ex_15');
      if (totalWins >= 20) tryAward('rc_ex_16');
      if (totalWins >= 30) tryAward('rc_ex_17');
      if (totalWins >= 50) tryAward('rc_ex_18');
      if (totalWins >= 100) tryAward('rc_ex_19');

      if (handicap === 'none') tryAward('rc_ex_20');

      const rangeIds = ['rc_ex_28', 'rc_ex_29', 'rc_ex_30'];
      for (let i = 0; i < rangeIds.length; i++) {
        const exId = rangeIds[i];
        const item = TROPHY_BY_ID[exId];
        if (!item) continue;
        const text = (item.name || '') + ' ' + (item.desc || '');
        const rangeMatch = text.match(/Lv\.?\s*(\d+)\s*[〜~-]\s*(?:Lv\.?\s*)?(\d+)/i);
        if (rangeMatch) {
          const sLv = parseInt(rangeMatch[1], 10);
          const eLv = parseInt(rangeMatch[2], 10);
          if (checkLevelRangeCleared(u, sLv, eLv)) tryAward(exId);
        } else if (exId === 'rc_ex_28' && checkLevelRangeCleared(u, 1, 5)) {
          tryAward(exId);
        } else if (exId === 'rc_ex_29' && checkLevelRangeCleared(u, 6, 17)) {
          tryAward(exId);
        } else if (exId === 'rc_ex_30' && checkLevelRangeCleared(u, 1, 30)) {
          tryAward(exId);
        }
      }
    }

    // コレクション総数達成勲章（今回新規獲得分も含めた総数で連鎖チェック）
    const totalCountNow = existingSet.size;
    if (totalCountNow >= 10) tryAward('rc_ex_21');
    if (existingSet.size >= 30) tryAward('rc_ex_22');
    if (existingSet.size >= 50) tryAward('rc_ex_23');
    if (existingSet.size >= 100) tryAward('rc_ex_24');
    if (existingSet.size >= 200) tryAward('rc_ex_25');

    return earned;
  }

  function computeRankTitle(user) {
    const u = user || {};
    const lv = u.LadderCleared || 0;
    const w = u.totalWins || 0;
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
    if (lv >= 8  || w >= 12) return '3級';
    if (lv >= 6  || w >= 8)  return '5級';
    if (lv >= 4  || w >= 4)  return '7級';
    if (lv >= 2  || w >= 2)  return '10級';
    if (lv >= 1  || w >= 1)  return '12級';
    return 'みならい';
  }

  function createDefaultUser(id, name, avatar) {
    const lvStats = {};
    for (let i = 1; i <= 30; i++) {
      lvStats[i] = { w: 0, l: 0 };
    }
    return {
      id: id || 'u_default',
      name: name || 'たろう',
      avatar: avatar || AVATAR_OPTIONS[0] || '🐣',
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

  function sanitizeUserRecord(rawUser, index) {
    const base = createDefaultUser(
      (rawUser && typeof rawUser.id === 'string' && rawUser.id.trim()) ? rawUser.id.trim() : ('u_migrated_' + (index + 1)),
      (rawUser && typeof rawUser.name === 'string' && rawUser.name.trim()) ? rawUser.name.trim().slice(0, 20) : ('道場生' + (index + 1)),
      (rawUser && typeof rawUser.avatar === 'string' && rawUser.avatar.trim()) ? rawUser.avatar.trim() : '🐣'
    );

    if (!rawUser || typeof rawUser !== 'object') return base;

    base.totalWins = (typeof rawUser.totalWins === 'number' && Number.isFinite(rawUser.totalWins) && rawUser.totalWins >= 0)
      ? Math.floor(rawUser.totalWins)
      : 0;
    base.totalLosses = (typeof rawUser.totalLosses === 'number' && Number.isFinite(rawUser.totalLosses) && rawUser.totalLosses >= 0)
      ? Math.floor(rawUser.totalLosses)
      : 0;
    base.winStreak = (typeof rawUser.winStreak === 'number' && Number.isFinite(rawUser.winStreak) && rawUser.winStreak >= 0)
      ? Math.floor(rawUser.winStreak)
      : 0;
    base.LadderCleared = (typeof rawUser.LadderCleared === 'number' && Number.isFinite(rawUser.LadderCleared))
      ? Math.max(0, Math.min(30, Math.floor(rawUser.LadderCleared)))
      : 0;

    if (rawUser.levelStats && typeof rawUser.levelStats === 'object') {
      for (let i = 1; i <= 30; i++) {
        const st = rawUser.levelStats[i] || rawUser.levelStats[String(i)];
        if (st && typeof st === 'object') {
          base.levelStats[i] = {
            w: (typeof st.w === 'number' && Number.isFinite(st.w) && st.w >= 0) ? Math.floor(st.w) : 0,
            l: (typeof st.l === 'number' && Number.isFinite(st.l) && st.l >= 0) ? Math.floor(st.l) : 0
          };
        }
      }
    }

    if (Array.isArray(rawUser.clearedPuzzles)) {
      const pzSet = new Set();
      for (let i = 0; i < rawUser.clearedPuzzles.length; i++) {
        const pid = rawUser.clearedPuzzles[i];
        if (typeof pid === 'string' && pid.trim()) pzSet.add(pid.trim());
      }
      base.clearedPuzzles = Array.from(pzSet);
    }

    if (Array.isArray(rawUser.trophies)) {
      const trSet = new Set();
      for (let i = 0; i < rawUser.trophies.length; i++) {
        const tid = rawUser.trophies[i];
        if (typeof tid === 'string' && tid.trim()) {
          if (TROPHY_CATALOG.length === 0 || TROPHY_BY_ID[tid]) {
            trSet.add(tid);
          }
        }
      }
      base.trophies = Array.from(trSet);
    }

    base.rankTitle = computeRankTitle(base);
    return base;
  }

  function validateAndMigrateSaveData(rawObj) {
    let parsed = rawObj;
    if (typeof rawObj === 'string') {
      try {
        parsed = JSON.parse(rawObj);
      } catch (e) {
        return { ok: false, error: 'JSONの形式が正しくありません。ファイルを確認してください。' };
      }
    }

    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return { ok: false, error: 'セーブデータの構造が不正です（オブジェクト形式が必要です）。' };
    }

    if (!Array.isArray(parsed.users) || parsed.users.length === 0) {
      return { ok: false, error: 'セーブデータ内に有効なユーザー情報（users配列）が見つかりません。' };
    }

    const migratedUsers = [];
    const seenIds = new Set();
    for (let i = 0; i < parsed.users.length; i++) {
      const sanitized = sanitizeUserRecord(parsed.users[i], i);
      if (seenIds.has(sanitized.id)) {
        sanitized.id = sanitized.id + '_' + (i + 1);
      }
      seenIds.add(sanitized.id);
      migratedUsers.push(sanitized);
    }

    let currentUserId = (typeof parsed.currentUserId === 'string' && seenIds.has(parsed.currentUserId))
      ? parsed.currentUserId
      : migratedUsers[0].id;

    return {
      ok: true,
      data: {
        schemaVersion: 2,
        currentUserId: currentUserId,
        users: migratedUsers
      }
    };
  }

  function exportSaveDataJson(appData) {
    const validated = validateAndMigrateSaveData(appData);
    if (!validated.ok) return null;
    return JSON.stringify(validated.data, null, 2);
  }

  function importSaveDataJson(jsonStr) {
    return validateAndMigrateSaveData(jsonStr);
  }

  /* =========================================================
     11. グローバル名前空間公開 (SHOGI_ENGINE)
     ========================================================= */
  const SHOGI_ENGINE = Object.freeze({
    // CONTRACT.json 契約 全24関数
    createInitialBoard: createInitialBoard,
    cloneState: cloneState,
    getBaseType: getBaseType,
    hasUnpromotedPawnInColumn: hasUnpromotedPawnInColumn,
    findKing: findKing,
    isKingInCheck: isKingInCheck,
    generatePseudoMoves: generatePseudoMoves,
    generateTacticalMoves: generateTacticalMoves,
    generateLegalMoves: generateLegalMoves,
    applyMoveOnClone: applyMoveOnClone,
    computeAttackMap: computeAttackMap,
    evaluateCaptureSEE: evaluateCaptureSEE,
    isSquareDangerousAfterMove: isSquareDangerousAfterMove,
    evaluatePosition: evaluatePosition,
    findForcedMate: findForcedMate,
    chooseAIMove: chooseAIMove,
    getBestHintMoveForPlayer: getBestHintMoveForPlayer,
    checkPlayerBlunderRisk: checkPlayerBlunderRisk,
    formatMoveNotation: formatMoveNotation,
    scanCollectionsForSide: scanCollectionsForSide,
    computeMedalSummary: computeMedalSummary,
    evaluateMatchEndRecords: evaluateMatchEndRecords,
    computeRankTitle: computeRankTitle,
    validateAndMigrateSaveData: validateAndMigrateSaveData,

    // 追加・互換ユーティリティ関数
    hasSidePieceAt: hasSidePieceAt,
    getAIConfigForLevel: getAIConfigForLevel,
    createKifuEntry: createKifuEntry,
    resignGame: resignGame,
    createDefaultUser: createDefaultUser,
    exportSaveDataJson: exportSaveDataJson,
    importSaveDataJson: importSaveDataJson
  });

  root.SHOGI_ENGINE = SHOGI_ENGINE;

})(typeof globalThis !== 'undefined' ? globalThis : (typeof self !== 'undefined' ? self : window));
