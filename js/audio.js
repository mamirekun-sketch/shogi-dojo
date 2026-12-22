/* =========================================================
   極・木製将棋道場 - SFC/SPC700風サウンド＆4曲BGMエンジン (js/audio.js)
   - window.SHOGI_AUDIO 名前空間に CONTRACT.json 準拠の全15メソッドを公開
   - Web Audio API による SPC700風マスターエコーバス＋高品質和風SE合成
   - 4曲BGM（normal / tense / boss / victory）の滑らかなクロスフェード管理
   - 自動再生制限の安全なアンロック＆音声未配置時のプロシージャルフォールバック
   ========================================================= */
(function (root) {
  'use strict';

  // 外部BGMファイル(assets/audio/bgm_*.mp3)の読み込み有効化フラグ
  // false の間は HTTP リクエストを一切発生させず SPC700風プロシージャル和風BGMを標準演奏する
  // 将来 mp3 ファイルを配置したら true に切り替えるだけで外部BGM＋クロスフェードが有効になる
  const ENABLE_EXTERNAL_BGM_FILES = false;

  const DEFAULT_STORAGE_KEY = 'SHOGI_DOJO_AUDIO_V1';
  const DEFAULT_CROSSFADE_MS = 900;

  function getDataNamespace() {
    return root.SHOGI_DATA || {};
  }

  function getStorageKey() {
    const data = getDataNamespace();
    return (data.STORAGE_KEYS && data.STORAGE_KEYS.AUDIO_SETTINGS) || DEFAULT_STORAGE_KEY;
  }

  function getBgmTracks() {
    const data = getDataNamespace();
    if (data.BGM_TRACKS) return data.BGM_TRACKS;
    return {
      normal:  { id: 'normal',  src: 'assets/audio/bgm_normal.mp3',  loop: true, defaultVolume: 0.72 },
      tense:   { id: 'tense',   src: 'assets/audio/bgm_tense.mp3',   loop: true, defaultVolume: 0.78 },
      boss:    { id: 'boss',    src: 'assets/audio/bgm_boss.mp3',    loop: true, defaultVolume: 0.80 },
      victory: { id: 'victory', src: 'assets/audio/bgm_victory.mp3', loop: true, defaultVolume: 0.74 }
    };
  }

  function getCrossfadeMs() {
    const data = getDataNamespace();
    return (data.BGM_RULES && data.BGM_RULES.crossfadeMs) || DEFAULT_CROSSFADE_MS;
  }

  function clamp01(val) {
    const n = Number(val);
    if (!Number.isFinite(n)) return 0.7;
    if (n < 0) return 0;
    if (n > 1) return 1;
    return n;
  }

  /* =========================================================
     1. 内部状態＆設定の永続化
     ========================================================= */
  const state = {
    bgmVolume: 0.65,
    seVolume: 0.85,
    muted: false,
    currentTrack: 'none',
    pendingTrack: null,
    unlocked: false,
    ctx: null,
    masterComp: null,
    masterSeGain: null,
    seInputGain: null,
    echoWetGain: null,
    dryGain: null,
    noiseBuffer: null,
    bgmElements: Object.create(null),
    bgmFailed: Object.create(null),
    activeAudioEl: null,
    activeTrackId: 'none',
    fadeRafId: 0,
    fadingTracks: [],
    // プロシージャルBGMフォールバック制御
    procTimerId: 0,
    procStep: 0,
    procTrackId: 'none',
    procGain: null
  };

  function loadSettings() {
    try {
      const raw = root.localStorage && root.localStorage.getItem(getStorageKey());
      if (!raw) return;
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === 'object') {
        if (typeof parsed.bgmVolume === 'number') state.bgmVolume = clamp01(parsed.bgmVolume);
        if (typeof parsed.seVolume === 'number') state.seVolume = clamp01(parsed.seVolume);
        if (typeof parsed.muted === 'boolean') state.muted = parsed.muted;
      }
    } catch (_) {
      // localStorage 利用不可環境でも安全に継続
    }
  }

  function saveSettings() {
    try {
      if (!root.localStorage) return;
      root.localStorage.setItem(getStorageKey(), JSON.stringify({
        bgmVolume: state.bgmVolume,
        seVolume: state.seVolume,
        muted: state.muted
      }));
    } catch (_) {
      // 保存不可でも例外にしない
    }
  }

  loadSettings();

  /* =========================================================
     2. Web Audio API 初期化 ＆ SPC700風マスターエコーバス
     ========================================================= */
  function createWhiteNoiseBuffer(ctx) {
    const length = Math.floor(ctx.sampleRate * 1.0);
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    return buffer;
  }

  function ensureAudioContext() {
    if (state.ctx) {
      if (state.ctx.state === 'suspended') {
        state.ctx.resume().catch(function () {});
      }
      return state.ctx;
    }

    const AudioCtx = root.AudioContext || root.webkitAudioContext;
    if (!AudioCtx) return null;

    try {
      const ctx = new AudioCtx();
      state.ctx = ctx;

      // マスターコンプレッサー（和音や強打でもクリップさせない）
      const comp = ctx.createDynamicsCompressor();
      comp.threshold.setValueAtTime(-14, ctx.currentTime);
      comp.knee.setValueAtTime(18, ctx.currentTime);
      comp.ratio.setValueAtTime(4, ctx.currentTime);
      comp.attack.setValueAtTime(0.004, ctx.currentTime);
      comp.release.setValueAtTime(0.14, ctx.currentTime);
      comp.connect(ctx.destination);
      state.masterComp = comp;

      // SEマスターゲイン
      const masterSe = ctx.createGain();
      masterSe.gain.setValueAtTime(state.muted ? 0 : state.seVolume, ctx.currentTime);
      masterSe.connect(comp);
      state.masterSeGain = masterSe;

      // SE入力ノード
      const seIn = ctx.createGain();
      seIn.gain.setValueAtTime(1.0, ctx.currentTime);
      state.seInputGain = seIn;

      // ドライ経路（SPC700の温かみを出す7.2kHzローパス付き）
      const dryFilter = ctx.createBiquadFilter();
      dryFilter.type = 'lowpass';
      dryFilter.frequency.setValueAtTime(7600, ctx.currentTime);
      dryFilter.Q.setValueAtTime(0.6, ctx.currentTime);

      const dryGain = ctx.createGain();
      dryGain.gain.setValueAtTime(0.86, ctx.currentTime);
      seIn.connect(dryFilter);
      dryFilter.connect(dryGain);
      dryGain.connect(masterSe);
      state.dryGain = dryGain;

      // SPC700風ステレオ・ショートディレイエコーバス（和室の響き＋温かみローパス）
      const echoInputLP = ctx.createBiquadFilter();
      echoInputLP.type = 'lowpass';
      echoInputLP.frequency.setValueAtTime(7200, ctx.currentTime);
      echoInputLP.Q.setValueAtTime(0.7, ctx.currentTime);
      seIn.connect(echoInputLP);

      const delayL = ctx.createDelay(0.5);
      const delayR = ctx.createDelay(0.5);
      delayL.delayTime.setValueAtTime(0.072, ctx.currentTime);
      delayR.delayTime.setValueAtTime(0.084, ctx.currentTime);

      const dampL = ctx.createBiquadFilter();
      dampL.type = 'lowpass';
      dampL.frequency.setValueAtTime(3400, ctx.currentTime);

      const dampR = ctx.createBiquadFilter();
      dampR.type = 'lowpass';
      dampR.frequency.setValueAtTime(3100, ctx.currentTime);

      const fbL = ctx.createGain();
      const fbR = ctx.createGain();
      fbL.gain.setValueAtTime(0.27, ctx.currentTime);
      fbR.gain.setValueAtTime(0.27, ctx.currentTime);

      echoInputLP.connect(delayL);
      echoInputLP.connect(delayR);

      // クロスフィードバックでSPC700らしい広がりを生成
      delayL.connect(dampL);
      dampL.connect(fbL);
      fbL.connect(delayR);

      delayR.connect(dampR);
      dampR.connect(fbR);
      fbR.connect(delayL);

      const wetGain = ctx.createGain();
      wetGain.gain.setValueAtTime(0.30, ctx.currentTime);

      if (typeof ctx.createChannelMerger === 'function') {
        const merger = ctx.createChannelMerger(2);
        dampL.connect(merger, 0, 0);
        dampR.connect(merger, 0, 1);
        merger.connect(wetGain);
      } else {
        dampL.connect(wetGain);
        dampR.connect(wetGain);
      }

      wetGain.connect(masterSe);
      state.echoWetGain = wetGain;

      // プロシージャル和風BGM用マスターバス（SPC700風ステレオエコー＋温かみローパス付き）
      const procGain = ctx.createGain();
      procGain.gain.setValueAtTime(0, ctx.currentTime);

      const procDryLP = ctx.createBiquadFilter();
      procDryLP.type = 'lowpass';
      procDryLP.frequency.setValueAtTime(6400, ctx.currentTime);
      procDryLP.Q.setValueAtTime(0.65, ctx.currentTime);

      const procDryGain = ctx.createGain();
      procDryGain.gain.setValueAtTime(0.84, ctx.currentTime);
      procGain.connect(procDryLP);
      procDryLP.connect(procDryGain);
      procDryGain.connect(comp);

      const procEchoIn = ctx.createBiquadFilter();
      procEchoIn.type = 'lowpass';
      procEchoIn.frequency.setValueAtTime(4800, ctx.currentTime);
      procGain.connect(procEchoIn);

      const pDelayL = ctx.createDelay(0.6);
      const pDelayR = ctx.createDelay(0.6);
      pDelayL.delayTime.setValueAtTime(0.096, ctx.currentTime);
      pDelayR.delayTime.setValueAtTime(0.118, ctx.currentTime);

      const pDampL = ctx.createBiquadFilter();
      pDampL.type = 'lowpass';
      pDampL.frequency.setValueAtTime(2800, ctx.currentTime);

      const pDampR = ctx.createBiquadFilter();
      pDampR.type = 'lowpass';
      pDampR.frequency.setValueAtTime(2600, ctx.currentTime);

      const pFbL = ctx.createGain();
      const pFbR = ctx.createGain();
      pFbL.gain.setValueAtTime(0.30, ctx.currentTime);
      pFbR.gain.setValueAtTime(0.30, ctx.currentTime);

      procEchoIn.connect(pDelayL);
      procEchoIn.connect(pDelayR);

      pDelayL.connect(pDampL);
      pDampL.connect(pFbL);
      pFbL.connect(pDelayR);

      pDelayR.connect(pDampR);
      pDampR.connect(pFbR);
      pFbR.connect(pDelayL);

      const procWetGain = ctx.createGain();
      procWetGain.gain.setValueAtTime(0.36, ctx.currentTime);
      if (typeof ctx.createChannelMerger === 'function') {
        const pMerger = ctx.createChannelMerger(2);
        pDampL.connect(pMerger, 0, 0);
        pDampR.connect(pMerger, 0, 1);
        pMerger.connect(procWetGain);
      } else {
        pDampL.connect(procWetGain);
        pDampR.connect(procWetGain);
      }
      procWetGain.connect(comp);
      state.procGain = procGain;

      state.noiseBuffer = createWhiteNoiseBuffer(ctx);
      return ctx;
    } catch (_) {
      return null;
    }
  }

  function applySeGain() {
    if (!state.ctx || !state.masterSeGain) return;
    const target = state.muted ? 0 : state.seVolume;
    const now = state.ctx.currentTime;
    try {
      state.masterSeGain.gain.cancelScheduledValues(now);
      state.masterSeGain.gain.setTargetAtTime(target, now, 0.015);
    } catch (_) {
      state.masterSeGain.gain.value = target;
    }
  }

  function getTrackEffectiveVolume(trackId) {
    if (state.muted) return 0;
    const tracks = getBgmTracks();
    const def = tracks[trackId];
    const trackScale = (def && typeof def.defaultVolume === 'number') ? def.defaultVolume : 0.75;
    return clamp01(state.bgmVolume * trackScale);
  }

  /* =========================================================
     3. SPC700風プロシージャル和風BGMエンジン（全4曲・多層和楽器アレンジ）
        - normal  : 陽だまりの将棋道場（箏＋柔らかな尺八＋穏やかな締太鼓）
        - tense   : 白熱の終盤戦（疾走三味線＋力強い和太鼓＋鋭い笛）
        - boss    : 将棋鬼神の霊殿（重低音大太鼓＋荘厳和風ブラス＆尺八）
        - victory : 凱旋と栄誉の図鑑（雅な箏＋温かなSFCブラス＆ベル）
     ========================================================= */
  const PROC_TRACK_CONFIGS = {
    normal: {
      // ヨナ抜き長調（D-E-F#-A-B系：温かく親しみやすい道場）
      tempoMs: 310,
      scale: [293.66, 329.63, 369.99, 440.00, 493.88, 587.33, 659.25, 739.99, 880.00],
      // 32ステップ主旋律（-1は休符）
      melody: [
        5, -1, 6, 5, 3, -1, 4, 3,  2, -1, 3, 5, 6, -1, 5, -1,
        8, -1, 7, 6, 5, -1, 3, 4,  5, -1, 6, 5, 3, -1, 2, -1
      ],
      // 箏のアルペジオ伴奏
      arp: [
        0, 3, 5, 3, 0, 3, 4, 3,  1, 3, 5, 3, 2, 5, 6, 5,
        3, 5, 8, 5, 2, 5, 7, 5,  1, 3, 5, 3, 0, 3, 5, 3
      ],
      // 8ステップごとの和音ルート（scale index）
      chords: [
        [0, 2, 3],
        [1, 3, 5],
        [3, 5, 7],
        [0, 3, 5]
      ],
      leadType: 'triangle',
      padType: 'sine',
      taikoSteps: [0, 8, 12, 16, 24, 28],
      bellSteps: [0, 16],
      gainScale: 0.30
    },
    tense: {
      // 陰旋法（D都節：D-Eb-G-A-Bb：疾走する三味線＆太鼓の白熱終盤）
      tempoMs: 185,
      scale: [293.66, 311.13, 392.00, 440.00, 466.16, 587.33, 622.25, 783.99, 880.00],
      melody: [
        5, 5, 6, 5, 4, 3, 4, -1,  5, 6, 7, 6, 5, 4, 3, -1,
        7, 7, 8, 7, 6, 5, 4, 3,   4, 5, 6, 5, 4, 3, 1, 0
      ],
      arp: [
        0, 3, 0, 4, 0, 3, 1, 3,  2, 5, 2, 4, 3, 5, 3, 1,
        0, 4, 0, 5, 2, 4, 2, 3,  1, 3, 1, 4, 0, 3, 0, 1
      ],
      chords: [
        [0, 3, 5],
        [2, 4, 7],
        [1, 3, 6],
        [0, 3, 4]
      ],
      leadType: 'sawtooth',
      padType: 'triangle',
      taikoSteps: [0, 3, 6, 8, 11, 14, 16, 19, 22, 24, 26, 28, 30],
      bellSteps: [0, 8, 16, 24],
      gainScale: 0.32
    },
    boss: {
      // 低音陰旋法（荘厳でシリアスな鬼神決戦・SFCラスボス風）
      tempoMs: 265,
      scale: [146.83, 155.56, 196.00, 220.00, 233.08, 293.66, 311.13, 392.00, 440.00],
      melody: [
        5, -1, 6, 5, 4, -1, 3, -1,  5, -1, 7, 6, 5, -1, -1, -1,
        8, -1, 7, 6, 5, 4, 3, 1,    3, -1, 4, 3, 1, -1, 0, -1
      ],
      arp: [
        0, 0, 3, 0, 1, 0, 4, 0,  2, 0, 3, 0, 1, 0, 0, 3,
        0, 0, 4, 0, 2, 0, 5, 0,  1, 0, 3, 0, 0, 1, 0, 0
      ],
      chords: [
        [0, 3, 5],
        [1, 4, 6],
        [2, 5, 7],
        [0, 1, 3]
      ],
      leadType: 'sawtooth',
      padType: 'sawtooth',
      taikoSteps: [0, 4, 8, 12, 14, 16, 20, 24, 28, 30],
      bellSteps: [0, 16],
      gainScale: 0.34
    },
    victory: {
      // 明るいヨナ抜き長調（C-D-E-G-A：晴れやかな凱旋＆図鑑テーマ）
      tempoMs: 280,
      scale: [261.63, 293.66, 329.63, 392.00, 440.00, 523.25, 587.33, 659.25, 783.99],
      melody: [
        5, -1, 6, 7, 8, -1, 7, 5,  6, -1, 5, 4, 3, -1, -1, -1,
        5, -1, 7, 6, 5, -1, 3, 4,  5, 6, 7, 8, 7, -1, 5, -1
      ],
      arp: [
        0, 2, 3, 5, 0, 2, 3, 5,  1, 3, 4, 6, 0, 2, 3, 5,
        2, 3, 5, 7, 1, 3, 5, 6,  0, 3, 5, 7, 0, 2, 3, 5
      ],
      chords: [
        [0, 2, 3],
        [1, 4, 6],
        [2, 5, 7],
        [0, 2, 5]
      ],
      leadType: 'triangle',
      padType: 'triangle',
      taikoSteps: [0, 8, 16, 24],
      bellSteps: [0, 4, 8, 16, 20, 24, 28],
      gainScale: 0.30
    }
  };

  function stopProceduralBgm() {
    if (state.procTimerId) {
      clearInterval(state.procTimerId);
      state.procTimerId = 0;
    }
    state.procTrackId = 'none';
    if (state.ctx && state.procGain) {
      const now = state.ctx.currentTime;
      try {
        state.procGain.gain.cancelScheduledValues(now);
        state.procGain.gain.setTargetAtTime(0, now, 0.12);
      } catch (_) {
        state.procGain.gain.value = 0;
      }
    }
  }

  function startProceduralBgm(trackId) {
    if (trackId === 'none') {
      stopProceduralBgm();
      return;
    }
    const ctx = ensureAudioContext();
    if (!ctx || !state.procGain) return;

    stopProceduralBgm();
    state.procTrackId = trackId;
    state.procStep = 0;

    const cfg = PROC_TRACK_CONFIGS[trackId] || PROC_TRACK_CONFIGS.normal;
    const targetGain = getTrackEffectiveVolume(trackId) * cfg.gainScale;
    const now = ctx.currentTime;
    try {
      state.procGain.gain.cancelScheduledValues(now);
      state.procGain.gain.setTargetAtTime(targetGain, now, 0.22);
    } catch (_) {
      state.procGain.gain.value = targetGain;
    }

    const stepSec = cfg.tempoMs / 1000;

    const playStep = function () {
      if (!state.ctx || state.procTrackId !== trackId) return;
      if (state.ctx.state !== 'running') return;
      const t = state.ctx.currentTime;
      const step = state.procStep % 32;
      const scale = cfg.scale;

      // 1. 箏 / 三味線プラック伴奏
      const arpIdx = cfg.arp[step];
      if (arpIdx >= 0) {
        const arpFreq = scale[arpIdx % scale.length];
        const oscA = state.ctx.createOscillator();
        const filtA = state.ctx.createBiquadFilter();
        const gainA = state.ctx.createGain();
        oscA.type = (trackId === 'tense' || trackId === 'boss') ? 'sawtooth' : 'triangle';
        oscA.frequency.setValueAtTime(arpFreq, t);
        filtA.type = 'lowpass';
        filtA.frequency.setValueAtTime(trackId === 'tense' ? 2800 : (trackId === 'boss' ? 1150 : 2100), t);
        filtA.frequency.exponentialRampToValueAtTime(380, t + stepSec * 1.15);
        gainA.gain.setValueAtTime(0.0008, t);
        gainA.gain.linearRampToValueAtTime(trackId === 'tense' ? 0.24 : 0.20, t + 0.008);
        gainA.gain.exponentialRampToValueAtTime(0.0008, t + stepSec * 1.35);
        oscA.connect(filtA);
        filtA.connect(gainA);
        gainA.connect(state.procGain);
        oscA.start(t);
        oscA.stop(t + stepSec * 1.4);
      }

      // 2. 主旋律（尺八 / 雅笛 / SFCリード）
      const melIdx = cfg.melody[step];
      if (melIdx >= 0) {
        const melFreq = scale[melIdx % scale.length] * (trackId === 'boss' ? 2 : 1);
        const oscM = state.ctx.createOscillator();
        const filtM = state.ctx.createBiquadFilter();
        const gainM = state.ctx.createGain();
        oscM.type = cfg.leadType;
        oscM.frequency.setValueAtTime(melFreq * 0.992, t);
        oscM.frequency.linearRampToValueAtTime(melFreq, t + 0.035);
        filtM.type = 'lowpass';
        filtM.frequency.setValueAtTime(trackId === 'boss' ? 1800 : 2600, t);
        filtM.frequency.exponentialRampToValueAtTime(950, t + stepSec * 1.8);
        gainM.gain.setValueAtTime(0.0008, t);
        gainM.gain.linearRampToValueAtTime(trackId === 'boss' ? 0.22 : 0.26, t + 0.025);
        gainM.gain.exponentialRampToValueAtTime(0.0008, t + stepSec * 2.1);
        oscM.connect(filtM);
        filtM.connect(gainM);
        gainM.connect(state.procGain);
        oscM.start(t);
        oscM.stop(t + stepSec * 2.2);
      }

      // 3. 8ステップごとの温かなSFC和音パッド（ストリングス / ブラス / ドローン）
      if (step % 8 === 0) {
        const chordIdx = Math.floor(step / 8) % cfg.chords.length;
        const chordNotes = cfg.chords[chordIdx];
        const padDur = stepSec * 8.2;
        chordNotes.forEach(function (nIdx, cPos) {
          const cf = scale[nIdx % scale.length] * (cPos === 0 ? 0.5 : 1);
          const oscP = state.ctx.createOscillator();
          const filtP = state.ctx.createBiquadFilter();
          const gainP = state.ctx.createGain();
          oscP.type = cfg.padType;
          oscP.frequency.setValueAtTime(cf, t);
          filtP.type = 'lowpass';
          filtP.frequency.setValueAtTime(trackId === 'boss' ? 920 : 1450, t);
          gainP.gain.setValueAtTime(0.0008, t);
          gainP.gain.linearRampToValueAtTime(trackId === 'boss' ? 0.11 : 0.085, t + 0.14);
          gainP.gain.setValueAtTime(trackId === 'boss' ? 0.095 : 0.075, t + padDur * 0.72);
          gainP.gain.exponentialRampToValueAtTime(0.0008, t + padDur);
          oscP.connect(filtP);
          filtP.connect(gainP);
          gainP.connect(state.procGain);
          oscP.start(t);
          oscP.stop(t + padDur + 0.05);
        });
      }

      // 4. 和太鼓（締太鼓 / 大太鼓）リズム
      if (cfg.taikoSteps.indexOf(step) !== -1) {
        const isAccent = (step % 8 === 0);
        const taiko = state.ctx.createOscillator();
        const tGain = state.ctx.createGain();
        taiko.type = 'sine';
        const startF = trackId === 'boss' ? (isAccent ? 128 : 98) : (isAccent ? 156 : 122);
        const endF = trackId === 'boss' ? 40 : 48;
        taiko.frequency.setValueAtTime(startF, t);
        taiko.frequency.exponentialRampToValueAtTime(endF, t + (isAccent ? 0.26 : 0.16));
        tGain.gain.setValueAtTime(0.0008, t);
        tGain.gain.linearRampToValueAtTime(isAccent ? 0.36 : 0.22, t + 0.006);
        tGain.gain.exponentialRampToValueAtTime(0.0008, t + (isAccent ? 0.34 : 0.20));
        taiko.connect(tGain);
        tGain.connect(state.procGain);
        taiko.start(t);
        taiko.stop(t + 0.38);
      }

      // 5. 鈴 / 煌めきベル装飾（道場の静穏・凱旋の華やかさ・終盤の拍子木感）
      if (cfg.bellSteps.indexOf(step) !== -1) {
        const bellFreq = scale[scale.length - 1] * (trackId === 'boss' ? 2 : 1.5);
        const oscB = state.ctx.createOscillator();
        const gB = state.ctx.createGain();
        oscB.type = 'sine';
        oscB.frequency.setValueAtTime(bellFreq, t);
        gB.gain.setValueAtTime(0.0008, t);
        gB.gain.linearRampToValueAtTime(trackId === 'victory' ? 0.12 : 0.075, t + 0.01);
        gB.gain.exponentialRampToValueAtTime(0.0008, t + 0.55);
        oscB.connect(gB);
        gB.connect(state.procGain);
        oscB.start(t);
        oscB.stop(t + 0.58);
      }

      state.procStep++;
    };

    playStep();
    state.procTimerId = setInterval(playStep, cfg.tempoMs);
  }

  /* =========================================================
     4. 4曲BGMマネージャー（滑らかなクロスフェード）
     ========================================================= */
  function getOrCreateBgmElement(trackId) {
    if (!ENABLE_EXTERNAL_BGM_FILES) return null;
    const tracks = getBgmTracks();
    const def = tracks[trackId];
    if (!def || !def.src) return null;
    if (state.bgmFailed[trackId]) return null;

    if (!state.bgmElements[trackId]) {
      try {
        const audio = new Audio();
        audio.src = def.src;
        audio.loop = def.loop !== false;
        audio.preload = 'auto';
        audio.volume = 0;
        audio.addEventListener('error', function () {
          state.bgmFailed[trackId] = true;
          if (state.activeTrackId === trackId) {
            state.activeAudioEl = null;
            startProceduralBgm(trackId);
          }
        });
        state.bgmElements[trackId] = audio;
      } catch (_) {
        state.bgmFailed[trackId] = true;
        return null;
      }
    }
    return state.bgmElements[trackId];
  }

  function stopFadeLoop() {
    if (state.fadeRafId) {
      cancelAnimationFrame(state.fadeRafId);
      state.fadeRafId = 0;
    }
  }

  function startCrossfade(fromEl, toEl, toTrackId, durationMs) {
    stopFadeLoop();
    const startTime = performance.now();
    const startFromVol = fromEl ? fromEl.volume : 0;
    const startToVol = toEl ? toEl.volume : 0;
    const targetToVol = toTrackId && toTrackId !== 'none' ? getTrackEffectiveVolume(toTrackId) : 0;
    const dur = Math.max(80, durationMs || getCrossfadeMs());

    function step(now) {
      const t = Math.min(1, (now - startTime) / dur);
      // イージング（滑らかなS字クロスフェード）
      const ease = t * t * (3 - 2 * t);

      if (fromEl && fromEl !== toEl) {
        const vFrom = Math.max(0, startFromVol * (1 - ease));
        try { fromEl.volume = clamp01(vFrom); } catch (_) {}
      }
      if (toEl) {
        const liveTarget = getTrackEffectiveVolume(toTrackId);
        const vTo = startToVol + (liveTarget - startToVol) * ease;
        try { toEl.volume = clamp01(vTo); } catch (_) {}
      }

      if (t < 1) {
        state.fadeRafId = requestAnimationFrame(step);
      } else {
        state.fadeRafId = 0;
        if (fromEl && fromEl !== toEl) {
          try {
            fromEl.volume = 0;
            fromEl.pause();
          } catch (_) {}
        }
        if (toEl) {
          try { toEl.volume = getTrackEffectiveVolume(toTrackId); } catch (_) {}
        }
      }
    }

    // 他の残留Audio要素があれば静かに停止
    Object.keys(state.bgmElements).forEach(function (k) {
      const el = state.bgmElements[k];
      if (el && el !== fromEl && el !== toEl) {
        try {
          el.volume = 0;
          el.pause();
        } catch (_) {}
      }
    });

    if (targetToVol === 0 && !fromEl) {
      return;
    }
    state.fadeRafId = requestAnimationFrame(step);
  }

  function applyBgmVolumeImmediate() {
    if (state.activeAudioEl && state.activeTrackId !== 'none') {
      try {
        state.activeAudioEl.volume = getTrackEffectiveVolume(state.activeTrackId);
      } catch (_) {}
    }
    if (state.procTrackId !== 'none' && state.ctx && state.procGain) {
      const cfg = PROC_TRACK_CONFIGS[state.procTrackId] || PROC_TRACK_CONFIGS.normal;
      const target = getTrackEffectiveVolume(state.procTrackId) * cfg.gainScale;
      try {
        state.procGain.gain.setTargetAtTime(target, state.ctx.currentTime, 0.04);
      } catch (_) {
        state.procGain.gain.value = target;
      }
    }
  }

  function executePlayBgm(trackId) {
    const normalized = trackId || 'none';
    if (normalized === 'none') {
      state.currentTrack = 'none';
      const prevEl = state.activeAudioEl;
      state.activeAudioEl = null;
      state.activeTrackId = 'none';
      stopProceduralBgm();
      if (prevEl) {
        startCrossfade(prevEl, null, 'none', Math.min(500, getCrossfadeMs()));
      }
      return;
    }

    const tracks = getBgmTracks();
    if (!tracks[normalized]) return;

    // 同一トラックがすでに再生中なら何もしない
    if (state.activeTrackId === normalized) {
      if (state.activeAudioEl && !state.activeAudioEl.paused) {
        applyBgmVolumeImmediate();
        return;
      }
      if (state.procTrackId === normalized) {
        applyBgmVolumeImmediate();
        return;
      }
    }

    state.currentTrack = normalized;
    state.activeTrackId = normalized;
    const prevEl = state.activeAudioEl;

    if (!ENABLE_EXTERNAL_BGM_FILES || state.bgmFailed[normalized]) {
      state.activeAudioEl = null;
      if (prevEl) startCrossfade(prevEl, null, 'none', 450);
      startProceduralBgm(normalized);
      return;
    }

    const nextEl = getOrCreateBgmElement(normalized);
    if (!nextEl) {
      state.activeAudioEl = null;
      if (prevEl) startCrossfade(prevEl, null, 'none', 450);
      startProceduralBgm(normalized);
      return;
    }

    stopProceduralBgm();
    state.activeAudioEl = nextEl;

    try {
      if (nextEl.paused) {
        nextEl.volume = 0;
        const playPromise = nextEl.play();
        if (playPromise && typeof playPromise.then === 'function') {
          playPromise.then(function () {
            if (state.activeAudioEl === nextEl) {
              startCrossfade(prevEl, nextEl, normalized, getCrossfadeMs());
            }
          }).catch(function () {
            // 自動再生ブロックまたはファイル未読込時
            if (!state.unlocked) {
              state.pendingTrack = normalized;
            } else {
              state.bgmFailed[normalized] = true;
              if (state.activeTrackId === normalized) {
                state.activeAudioEl = null;
                startProceduralBgm(normalized);
              }
            }
          });
        } else {
          startCrossfade(prevEl, nextEl, normalized, getCrossfadeMs());
        }
      } else {
        startCrossfade(prevEl, nextEl, normalized, getCrossfadeMs());
      }
    } catch (_) {
      state.bgmFailed[normalized] = true;
      state.activeAudioEl = null;
      startProceduralBgm(normalized);
    }
  }

  /* =========================================================
     5. 自動アンロックハンドラ（ブラウザ自動再生制限対策）
     ========================================================= */
  function unlockAudio() {
    state.unlocked = true;
    ensureAudioContext();
    applySeGain();
    if (state.pendingTrack) {
      const pending = state.pendingTrack;
      state.pendingTrack = null;
      executePlayBgm(pending);
    } else if (state.currentTrack && state.currentTrack !== 'none') {
      if (!ENABLE_EXTERNAL_BGM_FILES && state.procTrackId !== state.currentTrack) {
        executePlayBgm(state.currentTrack);
      } else if (state.activeAudioEl && state.activeAudioEl.paused && !state.bgmFailed[state.currentTrack]) {
        executePlayBgm(state.currentTrack);
      }
    }
  }

  if (typeof root.addEventListener === 'function') {
    const onFirstGesture = function () {
      unlockAudio();
      root.removeEventListener('pointerdown', onFirstGesture, true);
      root.removeEventListener('keydown', onFirstGesture, true);
      root.removeEventListener('touchstart', onFirstGesture, true);
    };
    root.addEventListener('pointerdown', onFirstGesture, true);
    root.addEventListener('keydown', onFirstGesture, true);
    root.addEventListener('touchstart', onFirstGesture, true);
  }

  /* =========================================================
     6. SPC700風 SE合成ヘルパー
     ========================================================= */
  function getSeDest() {
    const ctx = ensureAudioContext();
    if (!ctx || !state.seInputGain) return null;
    if (state.muted || state.seVolume <= 0.001) return null;
    return { ctx: ctx, dest: state.seInputGain, now: ctx.currentTime };
  }

  function playTone(ctx, dest, opts) {
    const start = opts.start || ctx.currentTime;
    const dur = opts.duration || 0.2;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = opts.type || 'triangle';
    osc.frequency.setValueAtTime(opts.freq, start);
    if (opts.freqEnd && opts.freqEnd > 0) {
      osc.frequency.exponentialRampToValueAtTime(opts.freqEnd, start + (opts.freqRampDur || dur));
    }
    if (opts.detune) {
      osc.detune.setValueAtTime(opts.detune, start);
    }

    const attack = opts.attack || 0.005;
    const peak = opts.gain || 0.3;
    gain.gain.setValueAtTime(0.0008, start);
    gain.gain.linearRampToValueAtTime(peak, start + attack);
    gain.gain.exponentialRampToValueAtTime(0.0008, start + dur);

    let lastNode = osc;
    if (opts.filterType) {
      const filt = ctx.createBiquadFilter();
      filt.type = opts.filterType;
      filt.frequency.setValueAtTime(opts.filterFreq || 2000, start);
      if (opts.filterFreqEnd) {
        filt.frequency.exponentialRampToValueAtTime(opts.filterFreqEnd, start + dur);
      }
      if (opts.filterQ) filt.Q.setValueAtTime(opts.filterQ, start);
      lastNode.connect(filt);
      lastNode = filt;
    }

    lastNode.connect(gain);
    gain.connect(dest);
    osc.start(start);
    osc.stop(start + dur + 0.02);
  }

  function playNoiseBurst(ctx, dest, opts) {
    if (!state.noiseBuffer) return;
    const start = opts.start || ctx.currentTime;
    const dur = opts.duration || 0.05;
    const src = ctx.createBufferSource();
    src.buffer = state.noiseBuffer;

    let lastNode = src;
    if (opts.bpFreq) {
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(opts.bpFreq, start);
      if (opts.bpFreqEnd) bp.frequency.exponentialRampToValueAtTime(opts.bpFreqEnd, start + dur);
      bp.Q.setValueAtTime(opts.bpQ || 2.5, start);
      lastNode.connect(bp);
      lastNode = bp;
    }
    if (opts.hpFreq) {
      const hp = ctx.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.setValueAtTime(opts.hpFreq, start);
      lastNode.connect(hp);
      lastNode = hp;
    }
    if (opts.lpFreq) {
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(opts.lpFreq, start);
      lastNode.connect(lp);
      lastNode = lp;
    }

    const gain = ctx.createGain();
    const peak = opts.gain || 0.5;
    const attack = opts.attack || 0.002;
    gain.gain.setValueAtTime(0.0008, start);
    gain.gain.linearRampToValueAtTime(peak, start + attack);
    gain.gain.exponentialRampToValueAtTime(0.0008, start + dur);

    lastNode.connect(gain);
    gain.connect(dest);
    src.start(start, Math.random() * 0.4, dur + 0.01);
  }

  /* =========================================================
     7. CONTRACT.json 準拠：全15公開メソッド実装
     ========================================================= */

  // 1. init()
  function init() {
    unlockAudio();
  }

  // 2. playBgm(trackId)
  function playBgm(trackId) {
    const id = trackId || 'none';
    if (id === 'none') {
      state.pendingTrack = null;
      executePlayBgm('none');
      return;
    }
    if (!state.unlocked) {
      state.currentTrack = id;
      state.pendingTrack = id;
      return;
    }
    executePlayBgm(id);
  }

  // 3. setBgmVolume(v)
  function setBgmVolume(v) {
    state.bgmVolume = clamp01(v);
    saveSettings();
    applyBgmVolumeImmediate();
  }

  // 4. setSeVolume(v)
  function setSeVolume(v) {
    state.seVolume = clamp01(v);
    saveSettings();
    applySeGain();
  }

  // 5. toggleMute()
  function toggleMute() {
    state.muted = !state.muted;
    saveSettings();
    applySeGain();
    applyBgmVolumeImmediate();
    return state.muted;
  }

  // 6. getSettings()
  function getSettings() {
    return {
      bgmVolume: state.bgmVolume,
      seVolume: state.seVolume,
      muted: state.muted,
      currentTrack: state.currentTrack
    };
  }

  // 7. playKomaPickup() — ①選択・手に取る乾いた木音
  function playKomaPickup() {
    try {
      const env = getSeDest();
      if (!env) return;
      const { ctx, dest, now } = env;

      // 軽いツゲ駒の指先タッチノイズ
      playNoiseBurst(ctx, dest, {
        start: now,
        duration: 0.022,
        bpFreq: 2600,
        bpQ: 4.2,
        hpFreq: 1100,
        gain: 0.34,
        attack: 0.001
      });
      // 乾いた木芯の「コッ」
      playTone(ctx, dest, {
        start: now,
        duration: 0.032,
        type: 'triangle',
        freq: 980,
        freqEnd: 420,
        gain: 0.24,
        attack: 0.002
      });
    } catch (_) {}
  }

  // 8. playKomaSound(intensity) — ②通常 ③駒取り ④大駒成り・王手打撃の4段階ダイナミクス
  function playKomaSound(intensity) {
    try {
      const env = getSeDest();
      if (!env) return;
      const { ctx, dest, now } = env;

      // 旧互換（boolean true → 'strong'）も安全に受容
      let level = 'normal';
      if (intensity === true) level = 'strong';
      else if (intensity === 'capture' || intensity === 'strong' || intensity === 'check') level = intensity;

      const profiles = {
        normal:  { vol: 0.78, snapDur: 0.034, snapFreq: 2350, woodFreq: 860,  clickGain: 0.16, lowFreq: 145, lowDur: 0.14, lowGain: 0.56 },
        capture: { vol: 0.92, snapDur: 0.042, snapFreq: 2700, woodFreq: 980,  clickGain: 0.25, lowFreq: 162, lowDur: 0.16, lowGain: 0.70 },
        strong:  { vol: 1.00, snapDur: 0.048, snapFreq: 2950, woodFreq: 1080, clickGain: 0.32, lowFreq: 180, lowDur: 0.20, lowGain: 0.85 },
        check:   { vol: 1.00, snapDur: 0.052, snapFreq: 3150, woodFreq: 1140, clickGain: 0.35, lowFreq: 190, lowDur: 0.22, lowGain: 0.90 }
      };
      const p = profiles[level];

      // 1) 黄楊駒の硬質アタック・スナップ（パシッ / バシッ）
      playNoiseBurst(ctx, dest, {
        start: now,
        duration: p.snapDur,
        bpFreq: p.snapFreq,
        bpQ: 3.6,
        hpFreq: 900,
        gain: 0.92 * p.vol,
        attack: 0.001
      });

      // 2) 黄楊駒の木芯共鳴（コッ / ピシッ）
      playTone(ctx, dest, {
        start: now,
        duration: 0.052,
        type: 'triangle',
        freq: p.woodFreq,
        freqEnd: 185,
        gain: 0.58 * p.vol,
        attack: 0.0015
      });

      // 3) 硬質倍音クリック
      playTone(ctx, dest, {
        start: now,
        duration: 0.025,
        type: 'square',
        freq: p.woodFreq * 1.6,
        freqEnd: 310,
        gain: p.clickGain * p.vol,
        attack: 0.001,
        filterType: 'lowpass',
        filterFreq: 3600
      });

      // 4) 本榧五寸盤の重低音胴鳴り（ズシン…）
      playTone(ctx, dest, {
        start: now,
        duration: p.lowDur,
        type: 'sine',
        freq: p.lowFreq,
        freqEnd: 46,
        gain: p.lowGain * p.vol,
        attack: 0.003
      });

      // 駒取り時：駒が弾かれる微細なセカンド木響
      if (level === 'capture') {
        playTone(ctx, dest, {
          start: now + 0.018,
          duration: 0.036,
          type: 'triangle',
          freq: 1240,
          freqEnd: 520,
          gain: 0.22,
          attack: 0.002
        });
      }

      // 大駒成り・強打時：五寸盤の深胴サブハーモニクス
      if (level === 'strong' || level === 'check') {
        playTone(ctx, dest, {
          start: now + 0.008,
          duration: 0.24,
          type: 'triangle',
          freq: 112,
          freqEnd: 42,
          gain: 0.34,
          attack: 0.004,
          filterType: 'lowpass',
          filterFreq: 260
        });
      }

      // 王手打撃時：鋭い緊張アクセントを重ねる
      if (level === 'check') {
        playTone(ctx, dest, {
          start: now + 0.02,
          duration: 0.26,
          type: 'sawtooth',
          freq: 1174.66,
          freqEnd: 1244.51,
          gain: 0.16,
          attack: 0.006,
          filterType: 'bandpass',
          filterFreq: 2200,
          filterQ: 2.2
        });
      }
    } catch (_) {}
  }

  // 9. playCheckSound() — 王手時のSPC700風緊張エコー音（「ピキィーン！」）
  function playCheckSound() {
    try {
      const env = getSeDest();
      if (!env) return;
      const { ctx, dest, now } = env;

      // 低音和太鼓の緊張アクセント
      playTone(ctx, dest, {
        start: now,
        duration: 0.28,
        type: 'sine',
        freq: 150,
        freqEnd: 52,
        gain: 0.45,
        attack: 0.004
      });

      // 後期SFC風の鋭い五度＋オクターブ和音（D6, A6, D7）の3連エコー
      const chord = [1174.66, 1760.0, 2349.32];
      const echoes = [
        { delay: 0.00, gain: 0.22 },
        { delay: 0.075, gain: 0.11 },
        { delay: 0.15, gain: 0.055 }
      ];

      echoes.forEach(function (ec) {
        chord.forEach(function (freq, idx) {
          playTone(ctx, dest, {
            start: now + ec.delay,
            duration: 0.30,
            type: idx % 2 === 0 ? 'sawtooth' : 'square',
            freq: freq * 0.96,
            freqEnd: freq,
            freqRampDur: 0.035,
            gain: ec.gain * (idx === 2 ? 0.65 : 1.0),
            attack: 0.006,
            filterType: 'bandpass',
            filterFreq: 2600,
            filterQ: 1.6
          });
        });
      });
    } catch (_) {}
  }

  // 10. playPromoteSound() — 成り変身時の和風クリスタルアルペジオ＋輝き
  function playPromoteSound() {
    try {
      const env = getSeDest();
      if (!env) return;
      const { ctx, dest, now } = env;

      // ヨナ抜き和風上昇アルペジオ（D5, E5, G5, A5, D6, E6）
      const notes = [587.33, 659.25, 783.99, 880.0, 1174.66, 1318.51];
      notes.forEach(function (freq, idx) {
        const t = now + idx * 0.048;
        playTone(ctx, dest, {
          start: t,
          duration: 0.36,
          type: 'triangle',
          freq: freq,
          gain: 0.28,
          attack: 0.006
        });
        // キラキラ倍音ベル
        playTone(ctx, dest, {
          start: t + 0.005,
          duration: 0.42,
          type: 'sine',
          freq: freq * 2,
          gain: 0.14,
          attack: 0.008
        });
      });

      // 締めくくりの光のシマー和音
      const finishT = now + notes.length * 0.048;
      [1174.66, 1479.98, 1760.0].forEach(function (freq) {
        playTone(ctx, dest, {
          start: finishT,
          duration: 0.55,
          type: 'sine',
          freq: freq,
          gain: 0.15,
          attack: 0.02
        });
      });
    } catch (_) {}
  }

  // 11. playCutinSound(isNewUnlock) — 戦法カットイン（和太鼓＋尺八風スウィープ＋解放ベル）
  function playCutinSound(isNewUnlock) {
    try {
      const env = getSeDest();
      if (!env) return;
      const { ctx, dest, now } = env;

      // 重厚な和太鼓「ドドン！」
      [0, 0.11].forEach(function (offset, idx) {
        const t = now + offset;
        playTone(ctx, dest, {
          start: t,
          duration: idx === 0 ? 0.22 : 0.42,
          type: 'sine',
          freq: idx === 0 ? 155 : 138,
          freqEnd: 46,
          gain: idx === 0 ? 0.55 : 0.72,
          attack: 0.005
        });
        playNoiseBurst(ctx, dest, {
          start: t,
          duration: 0.06,
          bpFreq: 420,
          bpQ: 1.5,
          gain: 0.35
        });
      });

      // 尺八・和笛風の鋭い気迫スウィープ（ノイズ＋高音倍音）
      playNoiseBurst(ctx, dest, {
        start: now + 0.04,
        duration: 0.38,
        bpFreq: 950,
        bpFreqEnd: 2400,
        bpQ: 5.5,
        gain: 0.26,
        attack: 0.04
      });
      playTone(ctx, dest, {
        start: now + 0.05,
        duration: 0.44,
        type: 'triangle',
        freq: 587.33,
        freqEnd: 880.0,
        freqRampDur: 0.12,
        gain: 0.22,
        attack: 0.03,
        filterType: 'bandpass',
        filterFreq: 1400,
        filterQ: 1.4
      });

      // 新規解放時は煌めく鐘＋上昇アルペジオを追加
      if (isNewUnlock) {
        const chime = [880.0, 1174.66, 1318.51, 1760.0];
        chime.forEach(function (f, i) {
          playTone(ctx, dest, {
            start: now + 0.16 + i * 0.06,
            duration: 0.52,
            type: 'sine',
            freq: f,
            gain: 0.20,
            attack: 0.01
          });
        });
      }
    } catch (_) {}
  }

  // 12. playMedalSound(rarity) — メダル獲得時のレアリティ別SFC風ファンファーレ
  function playMedalSound(rarity) {
    try {
      const env = getSeDest();
      if (!env) return;
      const { ctx, dest, now } = env;

      const tier = rarity || 'bronze';
      const melodies = {
        bronze: [
          { f: 523.25, t: 0.00, d: 0.18 },
          { f: 659.25, t: 0.09, d: 0.22 },
          { f: 783.99, t: 0.18, d: 0.42 }
        ],
        silver: [
          { f: 587.33, t: 0.00, d: 0.16 },
          { f: 739.99, t: 0.08, d: 0.16 },
          { f: 880.00, t: 0.16, d: 0.20 },
          { f: 1174.66, t: 0.26, d: 0.50 }
        ],
        gold: [
          { f: 523.25, t: 0.00, d: 0.14 },
          { f: 659.25, t: 0.07, d: 0.14 },
          { f: 783.99, t: 0.14, d: 0.14 },
          { f: 1046.50, t: 0.21, d: 0.18 },
          { f: 1318.51, t: 0.30, d: 0.20 },
          { f: 1567.98, t: 0.40, d: 0.65 }
        ],
        legend: [
          { f: 523.25, t: 0.00, d: 0.12 },
          { f: 659.25, t: 0.06, d: 0.12 },
          { f: 783.99, t: 0.12, d: 0.12 },
          { f: 1046.50, t: 0.18, d: 0.16 },
          { f: 987.77, t: 0.27, d: 0.12 },
          { f: 1174.66, t: 0.34, d: 0.16 },
          { f: 1567.98, t: 0.43, d: 0.22 },
          { f: 2093.00, t: 0.54, d: 0.85 }
        ]
      };

      const seq = melodies[tier] || melodies.bronze;
      const isHighTier = (tier === 'gold' || tier === 'legend');

      seq.forEach(function (n) {
        playTone(ctx, dest, {
          start: now + n.t,
          duration: n.d,
          type: isHighTier ? 'triangle' : 'sine',
          freq: n.f,
          gain: 0.28,
          attack: 0.008
        });
        // SFCベル倍音
        playTone(ctx, dest, {
          start: now + n.t + 0.006,
          duration: n.d * 1.15,
          type: 'sine',
          freq: n.f * 2,
          gain: isHighTier ? 0.14 : 0.09,
          attack: 0.01
        });
      });

      // gold / legend は豪華な和音ブラス＆煌めきフィニッシュを追加
      if (isHighTier) {
        const lastNote = seq[seq.length - 1];
        const chordStart = now + lastNote.t;
        const chordFreqs = tier === 'legend'
          ? [523.25, 659.25, 783.99, 1046.5, 1318.51]
          : [523.25, 659.25, 783.99, 1046.5];
        chordFreqs.forEach(function (cf) {
          playTone(ctx, dest, {
            start: chordStart,
            duration: 0.80,
            type: 'sawtooth',
            freq: cf,
            gain: 0.09,
            attack: 0.03,
            filterType: 'lowpass',
            filterFreq: 2600,
            filterFreqEnd: 1100
          });
        });
      }
    } catch (_) {}
  }

  // 13. playFanfareSound() — 勝利・詰将棋クリア時のSFCブラス＆ベル凱旋ファンファーレ
  function playFanfareSound() {
    try {
      const env = getSeDest();
      if (!env) return;
      const { ctx, dest, now } = env;

      // 和太鼓の祝砲
      playTone(ctx, dest, {
        start: now,
        duration: 0.35,
        type: 'sine',
        freq: 140,
        freqEnd: 48,
        gain: 0.52,
        attack: 0.005
      });

      // SFC RPG風 凱旋ブラス旋律（C5 - E5 - G5 - C6 - G5 - C6!）
      const melody = [
        { f: 523.25, t: 0.00, d: 0.14 },
        { f: 659.25, t: 0.12, d: 0.14 },
        { f: 783.99, t: 0.24, d: 0.14 },
        { f: 1046.50, t: 0.36, d: 0.24 },
        { f: 783.99, t: 0.56, d: 0.14 },
        { f: 1046.50, t: 0.70, d: 0.90 }
      ];

      melody.forEach(function (m) {
        // 温かみのあるSPC700ブラス
        playTone(ctx, dest, {
          start: now + m.t,
          duration: m.d,
          type: 'sawtooth',
          freq: m.f,
          gain: 0.17,
          attack: 0.015,
          filterType: 'lowpass',
          filterFreq: 2800,
          filterFreqEnd: 1200
        });
        // 煌めくベル重ね
        playTone(ctx, dest, {
          start: now + m.t,
          duration: m.d * 1.15,
          type: 'triangle',
          freq: m.f * 2,
          gain: 0.10,
          attack: 0.008
        });
      });

      // 最後のCメジャー大団円和音
      const finalT = now + 0.70;
      [261.63, 392.0, 523.25, 659.25, 783.99].forEach(function (cf) {
        playTone(ctx, dest, {
          start: finalT,
          duration: 1.05,
          type: 'sawtooth',
          freq: cf,
          gain: 0.085,
          attack: 0.025,
          filterType: 'lowpass',
          filterFreq: 2200,
          filterFreqEnd: 850
        });
      });
    } catch (_) {}
  }

  // 14. playDefeatSound() — 敗北・投了時の哀愁和風ジングル
  function playDefeatSound() {
    try {
      const env = getSeDest();
      if (!env) return;
      const { ctx, dest, now } = env;

      // 陰旋法の哀愁ある下降フレーズ（A4 - F4 - E4 - D4）
      const notes = [
        { f: 440.00, t: 0.00, d: 0.34 },
        { f: 349.23, t: 0.28, d: 0.34 },
        { f: 329.63, t: 0.56, d: 0.38 },
        { f: 293.66, t: 0.88, d: 0.95 }
      ];

      notes.forEach(function (n) {
        playTone(ctx, dest, {
          start: now + n.t,
          duration: n.d,
          type: 'triangle',
          freq: n.f,
          gain: 0.24,
          attack: 0.02,
          filterType: 'lowpass',
          filterFreq: 1600
        });
      });

      // 低い余韻ドローン（D3 + A3）
      [146.83, 220.0].forEach(function (df) {
        playTone(ctx, dest, {
          start: now + 0.88,
          duration: 1.10,
          type: 'sine',
          freq: df,
          gain: 0.16,
          attack: 0.04
        });
      });
    } catch (_) {}
  }

  // 15. playUiSound(kind) — UI操作音（click / cancel / undo / hint / warn / page）
  function playUiSound(kind) {
    try {
      const env = getSeDest();
      if (!env) return;
      const { ctx, dest, now } = env;

      switch (kind) {
        case 'click': {
          // 拍子木風の小気味よい木音
          playNoiseBurst(ctx, dest, {
            start: now,
            duration: 0.020,
            bpFreq: 2400,
            bpQ: 4.0,
            gain: 0.28
          });
          playTone(ctx, dest, {
            start: now,
            duration: 0.042,
            type: 'triangle',
            freq: 1120,
            freqEnd: 740,
            gain: 0.24,
            attack: 0.002
          });
          break;
        }
        case 'cancel': {
          // 落ち着いた下降木音
          playTone(ctx, dest, {
            start: now,
            duration: 0.075,
            type: 'triangle',
            freq: 620,
            freqEnd: 340,
            gain: 0.22,
            attack: 0.003
          });
          break;
        }
        case 'undo': {
          // 待った（巻き戻しスウィープ＋軽い木音）
          playTone(ctx, dest, {
            start: now,
            duration: 0.14,
            type: 'sine',
            freq: 740,
            freqEnd: 392,
            gain: 0.24,
            attack: 0.005
          });
          playTone(ctx, dest, {
            start: now + 0.07,
            duration: 0.10,
            type: 'triangle',
            freq: 523.25,
            freqEnd: 329.63,
            gain: 0.18,
            attack: 0.005
          });
          break;
        }
        case 'hint': {
          // 指南ひらめき（鈴＋明るい和音）
          [880.0, 1174.66, 1567.98].forEach(function (f, idx) {
            playTone(ctx, dest, {
              start: now + idx * 0.045,
              duration: 0.34,
              type: 'sine',
              freq: f,
              gain: 0.22,
              attack: 0.006
            });
          });
          break;
        }
        case 'warn': {
          // 危険警告（低い警鐘＋不協和倍音）
          [0, 0.14].forEach(function (offset) {
            playTone(ctx, dest, {
              start: now + offset,
              duration: 0.16,
              type: 'sawtooth',
              freq: 260,
              freqEnd: 220,
              gain: 0.20,
              attack: 0.006,
              filterType: 'lowpass',
              filterFreq: 1100
            });
            playTone(ctx, dest, {
              start: now + offset,
              duration: 0.15,
              type: 'square',
              freq: 370,
              gain: 0.09,
              attack: 0.006,
              filterType: 'lowpass',
              filterFreq: 900
            });
          });
          break;
        }
        case 'page': {
          // 和紙をめくる柔らかい音
          playNoiseBurst(ctx, dest, {
            start: now,
            duration: 0.075,
            bpFreq: 1650,
            bpFreqEnd: 2600,
            bpQ: 1.8,
            gain: 0.22,
            attack: 0.012
          });
          playTone(ctx, dest, {
            start: now + 0.01,
            duration: 0.06,
            type: 'sine',
            freq: 680,
            freqEnd: 920,
            gain: 0.10,
            attack: 0.008
          });
          break;
        }
        default: {
          playTone(ctx, dest, {
            start: now,
            duration: 0.04,
            type: 'triangle',
            freq: 920,
            freqEnd: 680,
            gain: 0.20,
            attack: 0.002
          });
          break;
        }
      }
    } catch (_) {}
  }

  /* =========================================================
     8. グローバル名前空間公開 (window.SHOGI_AUDIO)
     ========================================================= */
  const SHOGI_AUDIO = Object.freeze({
    init: init,
    playBgm: playBgm,
    setBgmVolume: setBgmVolume,
    setSeVolume: setSeVolume,
    toggleMute: toggleMute,
    getSettings: getSettings,
    playKomaPickup: playKomaPickup,
    playKomaSound: playKomaSound,
    playCheckSound: playCheckSound,
    playPromoteSound: playPromoteSound,
    playCutinSound: playCutinSound,
    playMedalSound: playMedalSound,
    playFanfareSound: playFanfareSound,
    playDefeatSound: playDefeatSound,
    playUiSound: playUiSound
  });

  root.SHOGI_AUDIO = SHOGI_AUDIO;
})(typeof window !== 'undefined' ? window : globalThis);
