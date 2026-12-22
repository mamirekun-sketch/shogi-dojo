/* =========================================================
   極・木製将棋道場 - AI思考・指南バックグラウンド Web Worker (js/ai-worker.js)
   - importScripts('data.js', 'engine.js') で純粋ロジックを共有
   - CONTRACT.json の postMessage プロトコルに厳密準拠
   ========================================================= */
'use strict';

let workerInitError = null;

try {
  importScripts('data.js', 'engine.js');
} catch (err) {
  workerInitError = err ? String(err.message || err) : 'Workerの初期化に失敗しました。';
}

self.onmessage = function (event) {
  const msg = event && event.data ? event.data : {};
  const reqId = msg.reqId;

  if (workerInitError) {
    self.postMessage({
      reqId: reqId,
      type: 'ERROR',
      message: 'AI Workerの初期化エラー: ' + workerInitError
    });
    return;
  }

  const engine = self.SHOGI_ENGINE;
  if (!engine) {
    self.postMessage({
      reqId: reqId,
      type: 'ERROR',
      message: 'SHOGI_ENGINE が読み込まれていません。'
    });
    return;
  }

  try {
    if (msg.type === 'CHOOSE_MOVE') {
      const board = msg.board;
      const hands = msg.hands || { SENTE: {}, GOTE: {} };
      const level = typeof msg.level === 'number' ? msg.level : 1;
      const moveCount = typeof msg.moveCount === 'number' ? msg.moveCount : 0;

      const move = engine.chooseAIMove(board, hands, level, moveCount);
      self.postMessage({
        reqId: reqId,
        type: 'CHOOSE_MOVE_RESULT',
        move: move || null
      });
      return;
    }

    if (msg.type === 'COMPUTE_HINT') {
      const board = msg.board;
      const hands = msg.hands || { SENTE: {}, GOTE: {} };
      const moveCount = typeof msg.moveCount === 'number' ? msg.moveCount : 0;
      const isPuzzle = Boolean(msg.isPuzzle);

      const hintBundle = engine.getBestHintMoveForPlayer(board, hands, moveCount, isPuzzle);
      self.postMessage({
        reqId: reqId,
        type: 'HINT_RESULT',
        hintBundle: hintBundle || null
      });
      return;
    }

    self.postMessage({
      reqId: reqId,
      type: 'ERROR',
      message: '未対応のメッセージ種別です: ' + String(msg.type)
    });
  } catch (err) {
    self.postMessage({
      reqId: reqId,
      type: 'ERROR',
      message: err ? String(err.message || err) : 'AI思考中に予期しないエラーが発生しました。'
    });
  }
};
