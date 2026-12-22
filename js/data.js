/* =========================================================
   極・木製将棋道場 - 完全版マスターデータ (js/data.js)
   - legacy_gas/data.html の全データ（30段階AI / 10戦型定跡 / 14駒種＆PST / 詰将棋10問 / 全320種図鑑）を100%継承
   - 新トロフィー＆メダルシステム / 3ステージ背景 / 8枠ポートレート / BGMトラック定義を統合
   - ブラウザ (window) および Web Worker (self) の両環境に対応
   ========================================================= */
(function (root) {
  'use strict';

/* =========================================================
   1. 全30段階AIレベル定義（Lv.1 幼稚園 〜 Lv.30 アマ五段極・将棋鬼神）
   ========================================================= */
const AI_LEVELS = {
  // --- 第1階層：幼児・入門帯（Lv.1〜5：ようちえん〜10級） ---
  1: {
    name: "ひよこ", icon: "🐣", rank: "ようちえん",
    depth: 1, timeLimit: 180, noise: 420, blunder: 0.65,
    qSearch: false, qDepth: 0, usePST: false, seeThreshold: -9999,
    useAttackMap: false, targetFloatingPieces: false, useTT: false, nullMove: false,
    mateSearch: false, mateDepth: 0, checkExt: false, endgameWeight: 1.00,
    style: "RANDOM",
    lines: {
      start: "ピヨピヨ！しょうぎ、いっしょにあそぼうね！",
      check: "ピヨッ！？おうさま、あぶないよ〜！",
      good: "わーい！こまがいっぱい動いたピヨ！",
      pinch: "ピヨヨ〜！どこに逃げたらいいのかなぁ…"
    }
  },
  2: {
    name: "ことり", icon: "🐤", rank: "14級",
    depth: 1, timeLimit: 200, noise: 320, blunder: 0.48,
    qSearch: false, qDepth: 0, usePST: false, seeThreshold: -9999,
    useAttackMap: false, targetFloatingPieces: false, useTT: false, nullMove: false,
    mateSearch: false, mateDepth: 0, checkExt: false, endgameWeight: 1.00,
    style: "RANDOM",
    lines: {
      start: "チュンチュン！駒の動かし方、ちょっと覚えたよ！",
      check: "チュン！王手だよ！気をつけてね！",
      good: "えへへ、いいところに飛べたチュン！",
      pinch: "あれれ？大事な駒が取られちゃったチュン…"
    }
  },
  3: {
    name: "うさぎ", icon: "🐰", rank: "13級",
    depth: 1, timeLimit: 220, noise: 230, blunder: 0.32,
    qSearch: false, qDepth: 0, usePST: false, seeThreshold: -200,
    useAttackMap: false, targetFloatingPieces: false, useTT: false, nullMove: false,
    mateSearch: false, mateDepth: 0, checkExt: false, endgameWeight: 1.00,
    style: "IBISHA",
    lines: {
      start: "ぴょんぴょん！まっすぐ前に攻めていくよ！",
      check: "ぴょん！王手！つかまえたよ！",
      good: "どんどん前にジャンプしていくよ〜！",
      pinch: "うわぁ、後ろから追いかけられてるぴょん！"
    }
  },
  4: {
    name: "りす", icon: "🐿️", rank: "11級",
    depth: 1, timeLimit: 240, noise: 150, blunder: 0.18,
    qSearch: false, qDepth: 0, usePST: false, seeThreshold: -200,
    useAttackMap: false, targetFloatingPieces: false, useTT: false, nullMove: false,
    mateSearch: false, mateDepth: 0, checkExt: false, endgameWeight: 1.00,
    style: "FURIBISHA",
    lines: {
      start: "どんぐりみたいに持ち駒をたくさん集めるよ！",
      check: "王手だよ！木の実みたいにいただいちゃうぞ！",
      good: "よしよし、駒台がにぎやかになってきたぞ♪",
      pinch: "あわわ、ぼくの陣地に穴があいちゃった！"
    }
  },
  5: {
    name: "こねこ", icon: "🐱", rank: "10級",
    depth: 1, timeLimit: 260, noise: 90, blunder: 0.08,
    qSearch: false, qDepth: 0, usePST: false, seeThreshold: -200,
    useAttackMap: false, targetFloatingPieces: false, useTT: false, nullMove: false,
    mateSearch: false, mateDepth: 0, checkExt: false, endgameWeight: 1.00,
    style: "IBISHA",
    lines: {
      start: "ニャー！隙があったらネコパンチで飛びつくにゃ！",
      check: "ニャッ！王手にゃ！逃げられるかにゃ？",
      good: "ゴロゴロ…いい感じに攻め込めてるにゃ♪",
      pinch: "フーッ！毛が逆立つくらいピンチにゃ〜！"
    }
  },

  // --- 第2階層：初級帯（Lv.6〜10：9級〜5級） ---
  6: {
    name: "しばいぬ", icon: "🐕", rank: "9級",
    depth: 2, timeLimit: 350, noise: 70, blunder: 0,
    qSearch: true, qDepth: 2, usePST: true, seeThreshold: 0,
    useAttackMap: true, targetFloatingPieces: false, useTT: false, nullMove: false,
    mateSearch: true, mateDepth: 1, checkExt: false, endgameWeight: 1.10,
    style: "FURIBISHA",
    lines: {
      start: "ワン！王様をしっかり守ってから攻めるワン！",
      check: "ワンワン！王手だぞ！どこへ逃げる？",
      good: "よし、美濃囲いでしっかりお留守番できてるワン！",
      pinch: "クゥ〜ン…守りの金銀がはがされそうだワン…"
    }
  },
  7: {
    name: "きつね", icon: "🦊", rank: "8級",
    depth: 2, timeLimit: 400, noise: 55, blunder: 0,
    qSearch: true, qDepth: 2, usePST: true, seeThreshold: 0,
    useAttackMap: true, targetFloatingPieces: false, useTT: false, nullMove: false,
    mateSearch: true, mateDepth: 1, checkExt: false, endgameWeight: 1.12,
    style: "IBISHA",
    lines: {
      start: "コンコン！棒銀と角のコンビネーションを見せるよ！",
      check: "王手コン！この一手、読んでいたかな？",
      good: "ふふっ、こちらの狙い通りに局面が進んでいるよ。",
      pinch: "おや、化かし合いでは一枚上手だったかな…！"
    }
  },
  8: {
    name: "たぬき", icon: "🦝", rank: "7級",
    depth: 2, timeLimit: 450, noise: 42, blunder: 0,
    qSearch: true, qDepth: 2, usePST: true, seeThreshold: 0,
    useAttackMap: true, targetFloatingPieces: false, useTT: false, nullMove: false,
    mateSearch: true, mateDepth: 1, checkExt: false, endgameWeight: 1.15,
    style: "NAKABISHA",
    lines: {
      start: "ポンポコ！真ん中から飛車でドーンと行くでござる！",
      check: "王手でござる！腹鼓を鳴らして攻め込むぞ！",
      good: "よしよし、中央の天王山はいただいたでござる！",
      pinch: "むむっ、なかなか手強い攻めでござるなぁ…！"
    }
  },
  9: {
    name: "かわうそ", icon: "🦦", rank: "6級",
    depth: 2, timeLimit: 500, noise: 30, blunder: 0,
    qSearch: true, qDepth: 2, usePST: true, seeThreshold: 0,
    useAttackMap: true, targetFloatingPieces: false, useTT: false, nullMove: false,
    mateSearch: true, mateDepth: 1, checkExt: false, endgameWeight: 1.18,
    style: "SHIKEN",
    lines: {
      start: "スイスイ〜っと四間飛車で軽やかに受け流すよ！",
      check: "王手！川の流れのように一気に押し寄せるよ！",
      good: "いいリズムだね！駒が生き生きと働いているよ。",
      pinch: "うーん、流れがせき止められて苦しい展開だなぁ。"
    }
  },
  10: {
    name: "ふくろう", icon: "🦉", rank: "5級",
    depth: 2, timeLimit: 550, noise: 20, blunder: 0,
    qSearch: true, qDepth: 2, usePST: true, seeThreshold: 0,
    useAttackMap: true, targetFloatingPieces: false, useTT: false, nullMove: false,
    mateSearch: true, mateDepth: 1, checkExt: false, endgameWeight: 1.20,
    style: "YAGURA",
    lines: {
      start: "ホーホー…森の知恵で矢倉の城を築き上げよう。",
      check: "王手じゃ。夜の闇から狙い澄ました一撃よ。",
      good: "ふむ、盤面全体がよく見渡せておるわい。",
      pinch: "ほほう、わしの読みを上回る好手を指すとはな…"
    }
  },

  // --- 第3階層：中級帯（Lv.11〜15：4級〜1級上位） ---
  11: {
    name: "おおかみ", icon: "🐺", rank: "4級",
    depth: 3, timeLimit: 650, noise: 15, blunder: 0,
    qSearch: true, qDepth: 4, usePST: true, seeThreshold: 0,
    useAttackMap: true, targetFloatingPieces: false, useTT: true, nullMove: false,
    mateSearch: true, mateDepth: 1, checkExt: false, endgameWeight: 1.25,
    style: "IBISHA",
    lines: {
      start: "ガルル…少しでも隙を見せたら一気に牙をむくぞ！",
      check: "王手だ！獲物は絶対に逃がさない！",
      good: "いい攻め筋が見えたぞ。このまま押し切る！",
      pinch: "ぐっ…鋭いカウンターだ、油断ならない相手だな！"
    }
  },
  12: {
    name: "いのしし", icon: "🐗", rank: "3級",
    depth: 3, timeLimit: 720, noise: 12, blunder: 0,
    qSearch: true, qDepth: 4, usePST: true, seeThreshold: 0,
    useAttackMap: true, targetFloatingPieces: false, useTT: true, nullMove: false,
    mateSearch: true, mateDepth: 1, checkExt: false, endgameWeight: 1.30,
    style: "NAKABISHA",
    lines: {
      start: "ブヒィッ！猪突猛進、ゴキゲン中飛車で突き破るぞ！",
      check: "王手だァ！正面突破で吹き飛ばしてやる！",
      good: "ガハハ！中央突破の勢いは誰にも止められんぞ！",
      pinch: "ぬおぉっ！いつの間にそんな受けを用意していた！"
    }
  },
  13: {
    name: "しか", icon: "🦌", rank: "2級",
    depth: 3, timeLimit: 800, noise: 9, blunder: 0,
    qSearch: true, qDepth: 4, usePST: true, seeThreshold: 0,
    useAttackMap: true, targetFloatingPieces: false, useTT: true, nullMove: false,
    mateSearch: true, mateDepth: 1, checkExt: false, endgameWeight: 1.35,
    style: "SANGEN",
    lines: {
      start: "華麗なる石田流のさばき、とくとご覧あれ。",
      check: "王手です。角と飛車の十字砲火を受けきれますか？",
      good: "美しく駒がさばけました。理想的な展開です。",
      pinch: "なんと…こちらの飛車先をそう封じ込めるとは！"
    }
  },
  14: {
    name: "ひぐま", icon: "🐻", rank: "1級",
    depth: 3, timeLimit: 880, noise: 6, blunder: 0,
    qSearch: true, qDepth: 4, usePST: true, seeThreshold: 0,
    useAttackMap: true, targetFloatingPieces: false, useTT: true, nullMove: false,
    mateSearch: true, mateDepth: 1, checkExt: false, endgameWeight: 1.40,
    style: "ANAGUMA",
    lines: {
      start: "グォォォ！鉄壁の穴熊に潜って豪腕を振るうぞ！",
      check: "王手だ！重い一撃、しっかり受け止めてみろ！",
      good: "俺の穴熊はビクともせん！ここからは一方的に攻める！",
      pinch: "ぐぬぬ…端から穴熊を崩しにかかるとはやるな！"
    }
  },
  15: {
    name: "イヌワシ", icon: "🦅", rank: "1級上位",
    depth: 3, timeLimit: 950, noise: 4, blunder: 0,
    qSearch: true, qDepth: 4, usePST: true, seeThreshold: 0,
    useAttackMap: true, targetFloatingPieces: false, useTT: true, nullMove: false,
    mateSearch: true, mateDepth: 1, checkExt: false, endgameWeight: 1.45,
    style: "KAKUGAWARI",
    lines: {
      start: "大空から急降下する角換わり急戦、見切れるかな！？",
      check: "王手！空からの死角なき一撃だ！",
      good: "よし、主導権を完全に握ったぞ！",
      pinch: "くっ、対空防御が堅い…簡単には飛び込めないか！"
    }
  },

  // --- 第4階層：有段入門〜二段帯（Lv.16〜20：初段〜二段上位） ---
  16: {
    name: "黒ひょう", icon: "🐆", rank: "初段",
    depth: 4, timeLimit: 1100, noise: 3, blunder: 0,
    qSearch: true, qDepth: 6, usePST: true, seeThreshold: 0,
    useAttackMap: true, targetFloatingPieces: true, useTT: true, nullMove: false,
    mateSearch: true, mateDepth: 3, checkExt: true, endgameWeight: 1.55,
    style: "YAGURA",
    lines: {
      start: "ここからは有段者の領域だ。一瞬の緩みも逃さないよ。",
      check: "王手！急所を正確に射抜かせてもらう！",
      good: "陣形のバランス、攻めの速度ともに申し分ないね。",
      pinch: "ほう…初段の壁を突破するだけの読みを持っているね。"
    }
  },
  17: {
    name: "猛虎", icon: "🐅", rank: "初段上位",
    depth: 4, timeLimit: 1200, noise: 2, blunder: 0,
    qSearch: true, qDepth: 6, usePST: true, seeThreshold: 0,
    useAttackMap: true, targetFloatingPieces: true, useTT: true, nullMove: false,
    mateSearch: true, mateDepth: 3, checkExt: true, endgameWeight: 1.60,
    style: "IBISHA",
    lines: {
      start: "ガルルルッ！猛虎の鋭い踏み込み、受けてみよ！",
      check: "王手ッ！虎の尾を踏んだな、一気に寄せるぞ！",
      good: "フッ、敵陣の急所が丸見えだ！",
      pinch: "ぬぅ…この猛攻をしのぎ切るとは見事な胆力だ！"
    }
  },
  18: {
    name: "百獣獅子", icon: "🦁", rank: "二段",
    depth: 4, timeLimit: 1300, noise: 1, blunder: 0,
    qSearch: true, qDepth: 6, usePST: true, seeThreshold: 0,
    useAttackMap: true, targetFloatingPieces: true, useTT: true, nullMove: false,
    mateSearch: true, mateDepth: 3, checkExt: true, endgameWeight: 1.66,
    style: "SHIKEN",
    lines: {
      start: "百獣の王たる堂々たる将棋をお見せしよう。いざ尋常に！",
      check: "王手だ！獅子の咆哮に震えるがいい！",
      good: "王者の風格で盤面を制圧させてもらったぞ。",
      pinch: "みごとな手筋だ…獅子のたてがみを揺らすとはな！"
    }
  },
  19: {
    name: "疾風剣豪", icon: "⚔️", rank: "二段中位",
    depth: 4, timeLimit: 1400, noise: 0, blunder: 0,
    qSearch: true, qDepth: 6, usePST: true, seeThreshold: 0,
    useAttackMap: true, targetFloatingPieces: true, useTT: true, nullMove: false,
    mateSearch: true, mateDepth: 3, checkExt: true, endgameWeight: 1.73,
    style: "KAKUGAWARI",
    lines: {
      start: "一刀両断！研ぎ澄ました腰掛け銀の太刀筋、参る！",
      check: "王手！紫電一閃、かわしてみせよ！",
      good: "斬れ味鋭く決まったな。手応えあり！",
      pinch: "むっ、刃を受け止められたか…お主、できるな！"
    }
  },
  20: {
    name: "大天狗", icon: "👺", rank: "二段上位",
    depth: 4, timeLimit: 1500, noise: 0, blunder: 0,
    qSearch: true, qDepth: 6, usePST: true, seeThreshold: 0,
    useAttackMap: true, targetFloatingPieces: true, useTT: true, nullMove: false,
    mateSearch: true, mateDepth: 3, checkExt: true, endgameWeight: 1.80,
    style: "MIGIGYOKU",
    lines: {
      start: "カッカッカ！変幻自在の右玉と神通力、見破れるかな？",
      check: "王手じゃ！天狗の神風で吹き飛ばしてくれるわ！",
      good: "ほーっほっほ！手のひらで踊っておるわい！",
      pinch: "おぬし、天狗の神通力を見透かすほどの眼力とは…！"
    }
  },

  // --- 第5階層：高段帯（Lv.21〜25：三段入門〜四段） ---
  21: {
    name: "鎧武者", icon: "🥷", rank: "三段入門",
    depth: 5, timeLimit: 1600, noise: 0, blunder: 0,
    qSearch: true, qDepth: 8, usePST: true, seeThreshold: 0,
    useAttackMap: true, targetFloatingPieces: true, useTT: true, nullMove: true,
    mateSearch: true, mateDepth: 3, checkExt: true, endgameWeight: 1.90,
    style: "ANAGUMA",
    lines: {
      start: "ここよりは高段の陣。3手先の詰みまで読み切るでござる！",
      check: "王手！退路はすでに封鎖したでござる！",
      good: "堅陣にして強攻。武門の誉れ、ここに見せたり！",
      pinch: "なんと…我が鉄壁の鎧にヒビを入れるとは天晴れ！"
    }
  },
  22: {
    name: "麒麟", icon: "🦄", rank: "三段",
    depth: 5, timeLimit: 1700, noise: 0, blunder: 0,
    qSearch: true, qDepth: 8, usePST: true, seeThreshold: 0,
    useAttackMap: true, targetFloatingPieces: true, useTT: true, nullMove: true,
    mateSearch: true, mateDepth: 3, checkExt: true, endgameWeight: 2.00,
    style: "YAGURA",
    lines: {
      start: "瑞獣・麒麟が相手を務めよう。清く正しく美しい一手を示す。",
      check: "王手。天命はすでに定まりつつあるようだ。",
      good: "一分の隙もない調和…これが三段の大局観だ。",
      pinch: "見事な構想力だ。私の読みを超える輝きを感じるよ。"
    }
  },
  23: {
    name: "鳳凰", icon: "🦚", rank: "三段上位",
    depth: 5, timeLimit: 1800, noise: 0, blunder: 0,
    qSearch: true, qDepth: 8, usePST: true, seeThreshold: 0,
    useAttackMap: true, targetFloatingPieces: true, useTT: true, nullMove: true,
    mateSearch: true, mateDepth: 3, checkExt: true, endgameWeight: 2.10,
    style: "SANGEN",
    lines: {
      start: "鳳凰の翼で盤上を舞い踊ろう。華麗なる終盤術を見せる！",
      check: "王手！紅蓮の翼から放つ必殺の寄せだ！",
      good: "美しく舞い、鋭く刺す。理想通りの終盤戦だね。",
      pinch: "くっ…不死鳥の翼を封じ込めるほどの厚い指し回しとは！"
    }
  },
  24: {
    name: "白虎", icon: "🐯", rank: "四段入門",
    depth: 5, timeLimit: 1900, noise: 0, blunder: 0,
    qSearch: true, qDepth: 8, usePST: true, seeThreshold: 0,
    useAttackMap: true, targetFloatingPieces: true, useTT: true, nullMove: true,
    mateSearch: true, mateDepth: 3, checkExt: true, endgameWeight: 2.20,
    style: "KAKUGAWARI",
    lines: {
      start: "西方の守護神・白虎、推参！四段の剛剣を味わうがいい！",
      check: "王手ッ！電光石火の寄せ、一気呵成に決める！",
      good: "圧倒的な速度計算だ。もう一手の猶予も与えぬ！",
      pinch: "バカな…この白虎の牙をかわして逆襲に転じるとは！"
    }
  },
  25: {
    name: "青龍", icon: "🐉", rank: "四段",
    depth: 5, timeLimit: 2000, noise: 0, blunder: 0,
    qSearch: true, qDepth: 8, usePST: true, seeThreshold: 0,
    useAttackMap: true, targetFloatingPieces: true, useTT: true, nullMove: true,
    mateSearch: true, mateDepth: 3, checkExt: true, endgameWeight: 2.30,
    style: "MASTER",
    lines: {
      start: "東方の守護神・青龍なり。昇り龍のごとき終盤力を見せよう。",
      check: "王手！蒼天を駆ける龍の爪からは逃れられぬ！",
      good: "天地を貫く大駒の躍動…勝勢は揺るがない。",
      pinch: "見事なり…龍の逆鱗に触れつつも怯まぬその闘志、称えよう！"
    }
  },

  // --- 第6階層：最高峰帯（Lv.26〜30：四段上位〜アマ五段極・将棋鬼神） ---
  26: {
    name: "朱雀", icon: "🔥", rank: "四段上位",
    depth: 6, timeLimit: 2100, noise: 0, blunder: 0,
    qSearch: true, qDepth: 10, usePST: true, seeThreshold: 0,
    useAttackMap: true, targetFloatingPieces: true, useTT: true, nullMove: true,
    mateSearch: true, mateDepth: 5, checkExt: true, endgameWeight: 2.45,
    style: "KAKUGAWARI",
    lines: {
      start: "南方の守護神・朱雀！深さ6手先の灼熱の読みで焼き尽くす！",
      check: "王手！業火の寄せ、すべては我が読み筋の中だ！",
      good: "一点の曇りなき最善手。勝利への道筋が光り輝いている！",
      pinch: "なんと…我が劫火を鎮めるほどの冷静な受けだと…！？"
    }
  },
  27: {
    name: "玄武", icon: "🐢", rank: "五段入門",
    depth: 6, timeLimit: 2200, noise: 0, blunder: 0,
    qSearch: true, qDepth: 10, usePST: true, seeThreshold: 0,
    useAttackMap: true, targetFloatingPieces: true, useTT: true, nullMove: true,
    mateSearch: true, mateDepth: 5, checkExt: true, endgameWeight: 2.58,
    style: "ANAGUMA",
    lines: {
      start: "北方の守護神・玄武。絶対不敗の鉄壁と深遠なる読みを示そう。",
      check: "王手だ。静かに、だが確実に王の息の根を止める。",
      good: "いかなる猛攻も我が甲羅には届かぬ。万全の態勢だ。",
      pinch: "信じられん…絶対防御の玄武陣を突き崩す者が現れるとは！"
    }
  },
  28: {
    name: "修羅王", icon: "👹", rank: "アマ五段",
    depth: 6, timeLimit: 2300, noise: 0, blunder: 0,
    qSearch: true, qDepth: 10, usePST: true, seeThreshold: 0,
    useAttackMap: true, targetFloatingPieces: true, useTT: true, nullMove: true,
    mateSearch: true, mateDepth: 5, checkExt: true, endgameWeight: 2.72,
    style: "SHIKEN",
    lines: {
      start: "修羅の道場へようこそ。アマ五段の冷徹なる終盤鬼を体感せよ！",
      check: "王手ッ！修羅の必殺剣、受け切る術はもはや無い！",
      good: "フハハハ！寄せの網は完全に絞られたぞ！",
      pinch: "ぐぬぅっ…この修羅王を土俵際まで追い詰めるとは怪物め！"
    }
  },
  29: {
    name: "竜王神", icon: "🐲", rank: "アマ五段上位",
    depth: 6, timeLimit: 2400, noise: 0, blunder: 0,
    qSearch: true, qDepth: 10, usePST: true, seeThreshold: 0,
    useAttackMap: true, targetFloatingPieces: true, useTT: true, nullMove: true,
    mateSearch: true, mateDepth: 5, checkExt: true, endgameWeight: 2.86,
    style: "YAGURA",
    lines: {
      start: "我は竜王神。八十一マスの真理を統べる者なり。全力でかかってこい！",
      check: "王手！神龍の裁き、一手の狂いもなく極まった！",
      good: "盤上のすべての駒が我が意志に従っている。完全なる支配だ。",
      pinch: "なんという神の一手…我が深淵の読みすら凌駕するというのか！"
    }
  },
  30: {
    name: "将棋鬼神", icon: "👑", rank: "アマ五段極(最高峰)",
    depth: 6, timeLimit: 2500, noise: 0, blunder: 0,
    qSearch: true, qDepth: 10, usePST: true, seeThreshold: 0,
    useAttackMap: true, targetFloatingPieces: true, useTT: true, nullMove: true,
    mateSearch: true, mateDepth: 5, checkExt: true, endgameWeight: 3.00,
    style: "MASTER",
    lines: {
      start: "よくぞここまで辿り着いた。我は将棋鬼神、道場最高峰の極致を示そう！",
      check: "王手！！鬼神の眼光に狂いなし、これぞ究極の寄せなり！",
      good: "序盤・中盤・終盤、すべてにおいて死角なし。これが鬼神の将棋だ！",
      pinch: "見事…実に見事だ！鬼神たる我をここまで追い詰める棋士が誕生しようとは！"
    }
  }
};

/* =========================================================
   1-B. 実戦手順で100%合法に動く拡張序盤定跡ブック（後手GOTE座標）
   形式: [toSuji, toDan, pieceType, fromSuji, fromDan]
   （※3要素参照 [toSuji, toDan, pieceType] とも100%互換）
   ========================================================= */
const AI_OPENING_BOOKS = {
  // 1. 王道居飛車（飛車先突破＋舟囲い〜棒銀繰り出し）
  IBISHA: [
    [8, 4, "FU", 8, 3],
    [8, 5, "FU", 8, 4],
    [3, 4, "FU", 3, 3],
    [4, 2, "GI", 3, 1],
    [6, 2, "KI", 6, 1],
    [4, 1, "OU", 5, 1],
    [3, 1, "OU", 4, 1],
    [3, 2, "KI", 4, 1],
    [7, 2, "GI", 7, 1],
    [7, 4, "FU", 7, 3],
    [7, 3, "GI", 7, 2],
    [8, 4, "GI", 7, 3]
  ],
  // 2. 四間飛車基本（角道止め＋四間飛車＋本美濃囲い完成）
  FURIBISHA: [
    [3, 4, "FU", 3, 3],
    [4, 4, "FU", 4, 3],
    [4, 2, "HI", 8, 2],
    [7, 2, "GI", 7, 1],
    [6, 2, "OU", 5, 1],
    [7, 1, "OU", 6, 2],
    [8, 2, "OU", 7, 1],
    [5, 2, "KI", 4, 1],
    [3, 2, "GI", 3, 1],
    [4, 3, "GI", 3, 2],
    [3, 3, "KA", 2, 2],
    [9, 4, "FU", 9, 3]
  ],
  // 3. ゴキゲン中飛車（中央制圧＋美濃囲い＋中央銀繰り出し）
  NAKABISHA: [
    [3, 4, "FU", 3, 3],
    [5, 4, "FU", 5, 3],
    [5, 2, "HI", 8, 2],
    [5, 5, "FU", 5, 4],
    [7, 2, "GI", 7, 1],
    [6, 2, "OU", 5, 1],
    [7, 1, "OU", 6, 2],
    [8, 2, "OU", 7, 1],
    [5, 2, "KI", 4, 1],
    [3, 2, "GI", 3, 1],
    [4, 3, "GI", 3, 2],
    [5, 4, "GI", 4, 3]
  ],
  // 4. 相居飛車・金矢倉定跡（角を引いて2二を空けてから完全入城）
  YAGURA: [
    [8, 4, "FU", 8, 3],
    [3, 4, "FU", 3, 3],
    [3, 2, "GI", 3, 1],
    [4, 2, "KI", 4, 1],
    [4, 4, "FU", 4, 3],
    [3, 3, "GI", 3, 2],
    [4, 3, "KI", 4, 2],
    [3, 1, "KA", 2, 2],
    [5, 2, "KI", 6, 1],
    [4, 1, "OU", 5, 1],
    [3, 2, "OU", 4, 1],
    [2, 2, "OU", 3, 2]
  ],
  // 5. 本格穴熊定跡（9二香と上がって9一玉〜8二銀〜7一金・6二金要塞）
  ANAGUMA: [
    [3, 4, "FU", 3, 3],
    [4, 4, "FU", 4, 3],
    [4, 2, "HI", 8, 2],
    [6, 2, "OU", 5, 1],
    [7, 2, "OU", 6, 2],
    [8, 2, "OU", 7, 2],
    [9, 4, "FU", 9, 3],
    [9, 2, "KY", 9, 1],
    [9, 1, "OU", 8, 2],
    [8, 2, "GI", 7, 1],
    [7, 1, "KI", 6, 1],
    [5, 2, "KI", 4, 1]
  ],
  // 6. 四間飛車・高美濃〜銀冠発展定跡
  SHIKEN: [
    [3, 4, "FU", 3, 3],
    [4, 4, "FU", 4, 3],
    [4, 2, "HI", 8, 2],
    [7, 2, "GI", 7, 1],
    [6, 2, "OU", 5, 1],
    [7, 1, "OU", 6, 2],
    [8, 2, "OU", 7, 1],
    [5, 2, "KI", 4, 1],
    [6, 4, "FU", 6, 3],
    [6, 3, "KI", 5, 2],
    [3, 3, "KA", 2, 2],
    [3, 2, "GI", 3, 1]
  ],
  // 7. 角換わり・腰掛け銀／早繰り銀定跡
  KAKUGAWARI: [
    [8, 4, "FU", 8, 3],
    [8, 5, "FU", 8, 4],
    [3, 4, "FU", 3, 3],
    [3, 2, "KI", 4, 1],
    [4, 2, "GI", 3, 1],
    [6, 2, "GI", 7, 1],
    [6, 4, "FU", 6, 3],
    [6, 3, "GI", 6, 2],
    [5, 4, "FU", 5, 3],
    [5, 3, "GI", 4, 2],
    [4, 1, "OU", 5, 1],
    [5, 2, "KI", 6, 1]
  ],
  // 8. 石田流三間飛車＋本美濃囲い定跡
  SANGEN: [
    [3, 4, "FU", 3, 3],
    [3, 5, "FU", 3, 4],
    [3, 2, "HI", 8, 2],
    [3, 4, "HI", 3, 2],
    [7, 2, "GI", 7, 1],
    [6, 2, "OU", 5, 1],
    [7, 1, "OU", 6, 2],
    [8, 2, "OU", 7, 1],
    [5, 2, "KI", 4, 1],
    [4, 4, "FU", 4, 3],
    [3, 3, "KA", 2, 2],
    [4, 2, "GI", 3, 1]
  ],
  // 9. 右玉バランス陣定跡
  MIGIGYOKU: [
    [8, 4, "FU", 8, 3],
    [3, 4, "FU", 3, 3],
    [6, 2, "GI", 7, 1],
    [7, 4, "FU", 7, 3],
    [7, 3, "GI", 6, 2],
    [6, 2, "OU", 5, 1],
    [7, 2, "OU", 6, 2],
    [5, 2, "KI", 6, 1],
    [3, 2, "KI", 4, 1],
    [4, 2, "GI", 3, 1],
    [8, 5, "FU", 8, 4],
    [5, 4, "FU", 5, 3]
  ],
  // 10. 最高峰マスター定跡（全方位急所制圧・厚みの構築）
  MASTER: [
    [8, 4, "FU", 8, 3],
    [8, 5, "FU", 8, 4],
    [3, 4, "FU", 3, 3],
    [3, 2, "KI", 4, 1],
    [4, 2, "GI", 3, 1],
    [4, 1, "OU", 5, 1],
    [5, 2, "KI", 6, 1],
    [7, 4, "FU", 7, 3],
    [6, 2, "GI", 7, 1],
    [7, 3, "GI", 6, 2],
    [5, 4, "FU", 5, 3],
    [5, 3, "GI", 4, 2]
  ]
};

const AVATAR_OPTIONS = ["🐣", "🦁", "🐶", "🐱", "🐼", "🐰", "🦊", "⚔️", "👑", "🌸", "🐉", "🦉"];

/* =========================================================
   1-C. 駒定義（実戦向け精緻化価値・サイズ区分）＆全14駒種位置評価テーブル(PIECE_PST)
   ========================================================= */
const PIECE_DEFS = {
  FU: { kanji:"歩", sub:"ふ",     size:"sm", prom:"TO", val:100,   steps:[[0,-1]], slides:[] },
  KY: { kanji:"香", sub:"きょう", size:"md", prom:"NY", val:350,   steps:[], slides:[[0,-1]] },
  KE: { kanji:"桂", sub:"けい",   size:"md", prom:"NK", val:400,   steps:[[-1,-2],[1,-2]], slides:[] },
  GI: { kanji:"銀", sub:"ぎん",   size:"md", prom:"NG", val:550,   steps:[[0,-1],[-1,-1],[1,-1],[-1,1],[1,1]], slides:[] },
  KI: { kanji:"金", sub:"きん",   size:"md", prom:null, val:650,   steps:[[0,-1],[-1,-1],[1,-1],[-1,0],[1,0],[0,1]], slides:[] },
  KA: { kanji:"角", sub:"かく",   size:"lg", prom:"UM", val:900,   steps:[], slides:[[-1,-1],[1,-1],[-1,1],[1,1]] },
  HI: { kanji:"飛", sub:"ひしゃ", size:"lg", prom:"RY", val:1050,  steps:[], slides:[[0,-1],[0,1],[-1,0],[1,0]] },
  OU: { kanji:"王", sub:"おう",   size:"lg", prom:null, val:20000, steps:[[0,-1],[0,1],[-1,0],[1,0],[-1,-1],[1,-1],[-1,1],[1,1]], slides:[] },
  TO: { kanji:"と", sub:"と金",   size:"sm", prom:null, base:"FU", val:620,   steps:[[0,-1],[-1,-1],[1,-1],[-1,0],[1,0],[0,1]], slides:[] },
  NY: { kanji:"杏", sub:"成香",   size:"md", prom:null, base:"KY", val:600,   steps:[[0,-1],[-1,-1],[1,-1],[-1,0],[1,0],[0,1]], slides:[] },
  NK: { kanji:"圭", sub:"成桂",   size:"md", prom:null, base:"KE", val:610,   steps:[[0,-1],[-1,-1],[1,-1],[-1,0],[1,0],[0,1]], slides:[] },
  NG: { kanji:"全", sub:"成銀",   size:"md", prom:null, base:"GI", val:630,   steps:[[0,-1],[-1,-1],[1,-1],[-1,0],[1,0],[0,1]], slides:[] },
  UM: { kanji:"馬", sub:"うま",   size:"lg", prom:null, base:"KA", val:1300,  steps:[[0,-1],[0,1],[-1,0],[1,0]], slides:[[-1,-1],[1,-1],[-1,1],[1,1]] },
  RY: { kanji:"龍", sub:"りゅう", size:"lg", prom:null, base:"HI", val:1500,  steps:[[-1,-1],[1,-1],[-1,1],[1,1]], slides:[[0,-1],[0,1],[-1,0],[1,0]] }
};

// 先手視点の全14駒種 9×9位置評価ボーナス（後手時は上下左右反転して参照）
const PIECE_PST = {
  FU: [
    [  0,  0,  0,  0,  0,  0,  0,  0,  0],
    [ 45, 50, 55, 65, 70, 65, 55, 50, 45],
    [ 25, 32, 38, 48, 52, 48, 38, 32, 25],
    [ 15, 22, 30, 42, 46, 42, 30, 22, 15],
    [  8, 15, 25, 36, 40, 36, 25, 15,  8],
    [  4,  8, 14, 18, 22, 18, 14, 18,  4],
    [  0,  0,  4,  6,  8,  6,  4,  0,  0],
    [  0,  0,  0,  0,  0,  0,  0,  0,  0],
    [  0,  0,  0,  0,  0,  0,  0,  0,  0]
  ],
  KY: [
    [  0,  0,  0,  0,  0,  0,  0,  0,  0],
    [ 30, 25, 20, 20, 20, 20, 20, 25, 30],
    [ 22, 18, 15, 15, 15, 15, 15, 18, 22],
    [ 16, 12, 10, 10, 10, 10, 10, 12, 16],
    [ 12,  8,  6,  6,  6,  6,  6,  8, 12],
    [  8,  5,  4,  4,  4,  4,  4,  5,  8],
    [  6,  2,  0,  0,  0,  0,  0,  2,  6],
    [  4,  0,  0,  0,  0,  0,  0,  0,  4],
    [ 10,  2,  0,  0,  0,  0,  0,  2, 10]
  ],
  KE: [
    [-20,-20,-20,-20,-20,-20,-20,-20,-20],
    [-10,-10,-10,-10,-10,-10,-10,-10,-10],
    [ 15, 28, 36, 42, 42, 42, 36, 28, 15],
    [ 10, 22, 34, 40, 44, 40, 34, 22, 10],
    [  5, 18, 30, 38, 40, 38, 30, 18,  5],
    [  0, 10, 20, 24, 26, 24, 20, 10,  0],
    [ -4,  6, 18, 12, 12, 12, 18,  6, -4],
    [ -8,  0,  0,  0,  0,  0,  0,  0, -8],
    [ -5,  4,  0,  0,  0,  0,  0,  4, -5]
  ],
  GI: [
    [ 20, 25, 30, 35, 35, 35, 30, 25, 20],
    [ 25, 35, 40, 45, 48, 45, 40, 35, 25],
    [ 20, 30, 40, 46, 50, 46, 40, 30, 20],
    [ 15, 24, 36, 44, 48, 44, 36, 24, 15],
    [ 10, 22, 34, 42, 46, 42, 34, 22, 10],
    [  8, 20, 32, 38, 42, 38, 32, 24,  8],
    [  6, 28, 36, 34, 36, 34, 36, 28,  6],
    [  8, 30, 28, 26, 26, 26, 32, 26,  8],
    [ -5,  8, 10, 10,  5, 10, 10,  8, -5]
  ],
  KI: [
    [ 20, 26, 32, 38, 40, 38, 32, 26, 20],
    [ 22, 30, 38, 46, 50, 46, 38, 30, 22],
    [ 16, 25, 34, 42, 46, 42, 34, 25, 16],
    [ 10, 18, 26, 34, 38, 34, 26, 18, 10],
    [  6, 14, 22, 28, 32, 28, 22, 14,  6],
    [  5, 12, 20, 24, 26, 24, 20, 12,  5],
    [ 10, 24, 36, 34, 30, 32, 28, 22, 10],
    [ 15, 34, 38, 36, 36, 38, 36, 28, 15],
    [ 10, 22, 28, 28, 18, 32, 26, 18, 10]
  ],
  KA: [
    [ 25, 30, 35, 40, 40, 40, 35, 30, 25],
    [ 30, 40, 45, 50, 50, 50, 45, 40, 30],
    [ 25, 35, 42, 46, 48, 46, 42, 35, 25],
    [ 20, 28, 36, 44, 46, 44, 36, 28, 20],
    [ 16, 26, 34, 40, 44, 40, 34, 26, 16],
    [ 18, 28, 38, 36, 36, 38, 36, 28, 18],
    [ 24, 32, 40, 30, 28, 30, 36, 30, 24],
    [ 14, 34, 28, 24, 22, 24, 28, 24, 14],
    [ 10, 16, 24, 18, 16, 18, 24, 16, 10]
  ],
  HI: [
    [ 45, 50, 55, 60, 65, 60, 55, 50, 45],
    [ 50, 58, 62, 68, 70, 68, 62, 58, 50],
    [ 35, 42, 48, 52, 55, 52, 48, 42, 35],
    [ 20, 25, 30, 35, 38, 35, 30, 32, 20],
    [ 12, 18, 22, 26, 28, 26, 22, 28, 12],
    [ 18, 24, 28, 30, 32, 30, 28, 34, 18],
    [  8, 14, 18, 20, 22, 20, 18, 24,  8],
    [ 12, 24, 28, 32, 34, 28, 24, 36, 14],
    [ 10, 16, 18, 22, 24, 20, 16, 22, 10]
  ],
  OU: [
    [-50,-40,-35,-30,-30,-30,-35,-40,-50],
    [-45,-35,-30,-25,-25,-25,-30,-35,-45],
    [-40,-30,-25,-20,-20,-20,-25,-30,-40],
    [-35,-25,-20,-15,-15,-15,-20,-25,-35],
    [-30,-20,-15,-10,-10,-10,-15,-20,-30],
    [-20,-10, -8,-12,-15,-12, -8,-10,-20],
    [  5, 15, 12, -5,-12, -5, 12, 15,  5],
    [ 25, 42, 35, 14, -5, 16, 35, 42, 25],
    [ 38, 48, 36, 15, -8, 15, 36, 48, 42]
  ],
  TO: [
    [ 36, 44, 50, 58, 62, 58, 50, 44, 36],
    [ 38, 48, 56, 64, 68, 64, 56, 48, 38],
    [ 32, 42, 50, 58, 62, 58, 50, 42, 32],
    [ 24, 32, 40, 46, 50, 46, 40, 32, 24],
    [ 16, 22, 28, 34, 38, 34, 28, 22, 16],
    [ 10, 16, 20, 24, 26, 24, 20, 16, 10],
    [  8, 14, 18, 20, 22, 20, 18, 14,  8],
    [  6, 12, 16, 18, 18, 18, 16, 12,  6],
    [  4,  8, 12, 14, 14, 14, 12,  8,  4]
  ],
  NY: [
    [ 34, 42, 48, 56, 60, 56, 48, 42, 34],
    [ 36, 46, 54, 62, 66, 62, 54, 46, 36],
    [ 30, 40, 48, 56, 60, 56, 48, 40, 30],
    [ 22, 30, 38, 44, 48, 44, 38, 30, 22],
    [ 14, 20, 26, 32, 36, 32, 26, 20, 14],
    [ 10, 16, 20, 24, 26, 24, 20, 16, 10],
    [  8, 14, 18, 20, 22, 20, 18, 14,  8],
    [  6, 12, 16, 18, 18, 18, 16, 12,  6],
    [  4,  8, 12, 14, 14, 14, 12,  8,  4]
  ],
  NK: [
    [ 34, 42, 48, 56, 60, 56, 48, 42, 34],
    [ 36, 46, 54, 62, 66, 62, 54, 46, 36],
    [ 30, 40, 48, 56, 60, 56, 48, 40, 30],
    [ 22, 30, 38, 44, 48, 44, 38, 30, 22],
    [ 14, 20, 26, 32, 36, 32, 26, 20, 14],
    [ 10, 16, 20, 24, 26, 24, 20, 16, 10],
    [  8, 14, 18, 20, 22, 20, 18, 14,  8],
    [  6, 12, 16, 18, 18, 18, 16, 12,  6],
    [  4,  8, 12, 14, 14, 14, 12,  8,  4]
  ],
  NG: [
    [ 35, 43, 49, 57, 61, 57, 49, 43, 35],
    [ 37, 47, 55, 63, 67, 63, 55, 47, 37],
    [ 31, 41, 49, 57, 61, 57, 49, 41, 31],
    [ 23, 31, 39, 45, 49, 45, 39, 31, 23],
    [ 15, 21, 27, 33, 37, 33, 27, 21, 15],
    [ 12, 18, 22, 26, 28, 26, 22, 18, 12],
    [ 10, 22, 28, 28, 26, 28, 28, 22, 10],
    [ 12, 26, 30, 28, 26, 28, 30, 26, 12],
    [  8, 16, 20, 20, 16, 20, 20, 16,  8]
  ],
  UM: [
    [ 42, 50, 56, 62, 65, 62, 56, 50, 42],
    [ 46, 56, 64, 70, 74, 70, 64, 56, 46],
    [ 40, 50, 60, 66, 70, 66, 60, 50, 40],
    [ 34, 44, 54, 62, 66, 62, 54, 44, 34],
    [ 30, 40, 50, 58, 62, 58, 50, 40, 30],
    [ 28, 36, 46, 52, 56, 52, 46, 36, 28],
    [ 26, 34, 42, 46, 48, 46, 42, 34, 26],
    [ 22, 30, 36, 38, 40, 38, 36, 30, 22],
    [ 16, 22, 28, 30, 32, 30, 28, 22, 16]
  ],
  RY: [
    [ 58, 66, 72, 78, 82, 78, 72, 66, 58],
    [ 62, 72, 78, 84, 88, 84, 78, 72, 62],
    [ 50, 58, 64, 70, 74, 70, 64, 58, 50],
    [ 36, 42, 48, 54, 58, 54, 48, 42, 36],
    [ 28, 34, 40, 46, 50, 46, 40, 34, 28],
    [ 24, 30, 34, 38, 42, 38, 34, 30, 24],
    [ 20, 24, 28, 32, 34, 32, 28, 24, 20],
    [ 18, 22, 26, 30, 32, 30, 26, 22, 18],
    [ 14, 18, 22, 24, 26, 24, 22, 18, 14]
  ]
};

/* =========================================================
   2. 詰将棋パズルモード 全10問データベース（1手詰〜3手詰）
   ========================================================= */
const TSUME_PUZZLES = [
  { id:"pz_1", title:"第1問：頭金（あたまきん）の基本【1手詰】", steps:1,
    hint:"持ち駒の「金」を、相手の王様のすぐ下（5二）に打ってみよう！後ろの銀が支えてくれます。",
    b:[[5,1,"OU","GOTE"],[5,3,"GI","SENTE"]], h:{KI:1} },
  { id:"pz_2", title:"第2問：すみっこの王様【1手詰】", steps:1,
    hint:"1一の王様のすぐ下（1二）に持ち駒の「金」を打とう！香車の利きがあるから取られないよ。",
    b:[[1,1,"OU","GOTE"],[1,4,"KY","SENTE"],[2,2,"FU","GOTE"]], h:{KI:1} },
  { id:"pz_3", title:"第3問：飛車の横レーザー【1手詰】", steps:1,
    hint:"持ち駒の「飛車」を、王様の横（3一）に離して打ってみよう！金の守りで逃げ場がなくなります。",
    b:[[1,1,"OU","GOTE"],[2,2,"KI","SENTE"],[1,2,"FU","GOTE"]], h:{HI:1} },
  { id:"pz_4", title:"第4問：龍の突撃成！【1手詰】", steps:1,
    hint:"盤上の2四の「飛車」を2二に動かして「成る（龍にする）」を選ぼう！",
    b:[[1,1,"OU","GOTE"],[2,4,"HI","SENTE"],[3,2,"KI","SENTE"]], h:{} },
  { id:"pz_5", title:"第5問：桂馬のジャンプ王手【1手詰】", steps:1,
    hint:"王様の両脇が自分の歩で塞がっています。2三に持ち駒の「桂馬」を打って王手しよう！",
    b:[[1,1,"OU","GOTE"],[1,2,"FU","GOTE"],[2,1,"FU","GOTE"],[2,2,"KI","GOTE"]], h:{KE:1} },
  { id:"pz_6", title:"第6問：角のナナメ狙撃【1手詰】", steps:1,
    hint:"3三に持ち駒の「角」を打ってナナメから王手をかけよう！",
    b:[[1,1,"OU","GOTE"],[1,2,"FU","GOTE"],[2,1,"KI","GOTE"],[4,4,"GI","SENTE"]], h:{KA:1} },
  { id:"pz_7", title:"第7問：腹銀（はらぎん）の決め手【1手詰】", steps:1,
    hint:"王様の真横（2二）に持ち駒の「銀」を打ってみよう！",
    b:[[1,2,"OU","GOTE"],[1,1,"KY","GOTE"],[1,3,"FU","GOTE"],[3,3,"KI","SENTE"]], h:{GI:1} },
  { id:"pz_8", title:"第8問：退路封鎖の2枚金【3手詰】", steps:3,
    hint:"まず5二に金を打って王手！相手が王様で逃げたら、もう1枚の金でトドメを刺そう！",
    b:[[5,1,"OU","GOTE"],[4,1,"KI","GOTE"],[6,1,"KI","GOTE"],[5,3,"GI","SENTE"]], h:{KI:2} },
  { id:"pz_9", title:"第9問：端へ追い込む銀と金【3手詰】", steps:3,
    hint:"まず2二に金を打って王様を1一へ追い込み、最後に金を1二へ動かそう！",
    b:[[2,1,"OU","GOTE"],[3,2,"GI","SENTE"],[1,4,"KY","SENTE"]], h:{KI:1} },
  { id:"pz_10",title:"第10問：卒業試験・飛車と金の連携【3手詰】", steps:3,
    hint:"まず2二に金を打って王手！逃げた王様に飛車を成って龍でトドメを刺そう！",
    b:[[1,1,"OU","GOTE"],[3,3,"GI","SENTE"],[2,4,"HI","SENTE"]], h:{KI:1} }
];

/* =========================================================
   3. 全320種類の戦法・囲い・手筋・勲章カタログ構築（前半：居飛車50種・振飛車50種）
   ========================================================= */
const TROPHY_CATALOG = [];
function addCol(id, cat, rarity, icon, name, desc, rule) {
  const rLabels = { bronze:"BRONZE", silver:"SILVER", gold:"GOLD", legend:"LEGEND" };
  TROPHY_CATALOG.push({ id, cat, rarity, rarityLabel:rLabels[rarity], icon, name, desc, rule });
}

// ① ⚔️ 居飛車・急戦戦法（50種）
const IBISHA_DATA = [
  ["ib_01","bronze","⚔️","居飛車宣言","２八飛のまま２五歩まで突き進める基本戦法",{req:[[2,8,"HI"],[2,5,"FU"]],mirror:false}],
  ["ib_02","bronze","🗡️","原始棒銀","２八飛＋２六銀と銀をまっすぐ繰り出す攻め",{req:[[2,8,"HI"],[2,6,"GI"]]}],
  ["ib_03","silver","🗡️","棒銀五段進出","２八飛＋２五銀と銀が五段目まで進撃した形",{req:[[2,8,"HI"],[2,5,"GI"]]}],
  ["ib_04","silver","⚡","早繰り銀","２八飛・４六銀・３六歩と素早く銀を繰り出す急戦",{req:[[2,8,"HI"],[4,6,"GI"],[3,6,"FU"]]}],
  ["ib_05","silver","🪨","腰掛け銀","５六銀・５七歩と中央の歩の上に銀を腰掛ける形",{req:[[5,6,"GI"],[5,7,"FU"]]}],
  ["ib_06","gold","💥","右四間飛車","４八飛＋５六銀と４筋に飛車を構えて集中砲火を狙う",{req:[[4,8,"HI"],[5,6,"GI"]],mirror:false}],
  ["ib_07","bronze","📐","角道オープン","８八角・７六歩と突いて角のラインを開通させた",{req:[[8,8,"KA"],[7,6,"FU"]],mirror:false}],
  ["ib_08","silver","🔄","角換わり","序盤で角を交換し、持ち駒に角を手に入れた戦型",{fn:"checkKakugawari"}],
  ["ib_09","silver","🌊","相掛かり","２八飛・２五歩・３八銀と飛車先を突き進める戦型",{req:[[2,8,"HI"],[2,5,"FU"],[3,8,"GI"]],mirror:false}],
  ["ib_10","gold","🌪️","横歩取り","飛車で３四（または７四）の横歩を鮮やかに取った",{req:[[3,4,"HI"]],mirror:true}],
  ["ib_11","silver","🛸","浮き飛車","２六飛と飛車を六段目に浮かせて横利きを通す構え",{req:[[2,6,"HI"]]}],
  ["ib_12","gold","🌀","ひねり飛車","８六飛（または２六飛から転回）と空中で飛車を振る",{req:[[8,6,"HI"]]}],
  ["ib_13","bronze","🛡️","引き飛車","２九飛と飛車を一番下まで引いて隙をなくす構え",{req:[[2,9,"HI"]]}],
  ["ib_14","silver","👘","袖飛車","３八飛と定位置から１つ横にずらして急所を狙う戦法",{req:[[3,8,"HI"]],mirror:false}],
  ["ib_15","silver","🏹","一間飛車","１八飛と端の１筋に飛車を寄せて端突破を狙う戦法",{req:[[1,8,"HI"]]}],
  ["ib_16","gold","🚇","地下鉄飛車","９九飛（または１九飛）と最下段から飛車を通す戦法",{req:[[9,9,"HI"]]}],
  ["ib_17","gold","👑","右玉戦法","３八玉・２八飛と飛車のすぐ横に王様を構える戦法",{req:[[3,8,"OU"],[2,8,"HI"]],mirror:false}],
  ["ib_18","legend","🍃","風車（かざぐるま）","５九飛・６八金・４八金と飛車を自在に回す伝説の戦法",{req:[[5,9,"HI"],[6,8,"KI"],[4,8,"KI"]]}],
  ["ib_19","gold","🚀","塚田スペシャル","２六飛・３八銀・４八玉と空中戦で一気に攻め込む",{req:[[2,6,"HI"],[3,8,"GI"],[4,8,"OU"]]}],
  ["ib_20","silver","⛰️","中原流相掛かり","２八飛・５八金・６九金と中央を厚くして戦う名人流",{req:[[2,8,"HI"],[5,8,"KI"],[6,9,"KI"]]}],
  ["ib_21","silver","🪵","雁木攻め","６七銀・５七銀と二枚の銀を並べて厚みで押す戦法",{req:[[6,7,"GI"],[5,7,"GI"]]}],
  ["ib_22","silver","🗡️","端攻め棒銀","１五歩・２六銀と端の一点突破を狙う鋭い攻め",{req:[[1,5,"FU"],[2,6,"GI"]]}],
  ["ib_23","gold","🥇","棒金戦法","２八飛・２六金と金を前線に繰り出して抑え込む戦法",{req:[[2,8,"HI"],[2,6,"KI"]]}],
  ["ib_24","gold","🐦","スズメ刺し","１七香・１八飛と１筋に全戦力を集中させる戦法",{req:[[1,7,"KY"],[1,8,"HI"]]}],
  ["ib_25","gold","🚀","ロケット戦法","２九飛・２八角と縦に大駒の重砲を並べる戦法",{req:[[2,9,"HI"],[2,8,"KA"]]}],
  ["ib_26","gold","🦀","カニカニ銀","４七銀・６七銀・５六歩と二枚の銀で中央を挟み撃つ",{req:[[4,7,"GI"],[6,7,"GI"],[5,6,"FU"]]}],
  ["ib_27","silver","⚔️","急戦矢倉","３七銀・３六歩・４八金と矢倉から素早く攻める形",{req:[[3,7,"GI"],[3,6,"FU"],[4,8,"KI"]]}],
  ["ib_28","gold","⚡","米長流急戦","６六銀・５五歩と中央から激しく切り込む急戦",{req:[[6,6,"GI"],[5,5,"FU"]]}],
  ["ib_29","silver","🌿","森下システム","６八銀・７七角・５八金と低く構えて反撃を狙う陣形",{req:[[6,8,"GI"],[7,7,"KA"],[5,8,"KI"]]}],
  ["ib_30","silver","🔗","脇システム","６七金・５六銀と金銀を連結させる角換わりの名戦法",{req:[[6,7,"KI"],[5,6,"GI"]]}],
  ["ib_31","silver","💉","丸山ワクチン","９六歩・７七銀・８八角と角道を止めてじっくり戦う",{req:[[9,6,"FU"],[7,7,"GI"],[8,8,"KA"]]}],
  ["ib_32","gold","🔥","エルモ急戦","７九金・６八銀・７八玉・３七桂から一気に仕掛ける",{req:[[7,9,"KI"],[6,8,"GI"],[7,8,"OU"],[3,7,"KE"]]}],
  ["ib_33","gold","🌟","嬉野流","６八銀・７九角と角道を閉じたまま奇襲する人気戦法",{req:[[6,8,"GI"],[7,9,"KA"]]}],
  ["ib_34","silver","🦅","鳥刺し","４六銀・８八角・２八飛と左銀をグングン繰り出す",{req:[[4,6,"GI"],[8,8,"KA"],[2,8,"HI"]]}],
  ["ib_35","gold","👹","新鬼殺し","７七桂・６六歩・８八角と桂馬を跳ねて急襲する",{req:[[7,7,"KE"],[6,6,"FU"],[8,8,"KA"]]}],
  ["ib_36","legend","🦆","アヒル戦法","２六飛・３九金・７九金とアヒルの足のように構える",{req:[[2,6,"HI"],[3,9,"KI"],[7,9,"KI"]]}],
  ["ib_37","gold","👾","パックマン戦法","６六角・２八飛と大胆に角を飛び出して罠にかける",{req:[[6,6,"KA"],[2,8,"HI"]]}],
  ["ib_38","gold","📐","筋違い角","４五角（または６五角）と斜めラインに角を打つ戦法",{req:[[4,5,"KA"]]}],
  ["ib_39","silver","🐎","３七桂活用","３七桂・２八飛と右桂を跳ねて攻撃態勢を整えた",{req:[[3,7,"KE"],[2,8,"HI"]]}],
  ["ib_40","gold","👑","中原流・中央制圧","５五歩・５六銀・５七金と五筋の天王山を完全制圧",{req:[[5,5,"FU"],[5,6,"GI"],[5,7,"KI"]]}],
  ["ib_41","silver","⚔️","加藤流矢倉棒銀","２六銀・３七桂・７七銀と矢倉から棒銀を繰り出す",{req:[[2,6,"GI"],[3,7,"KE"],[7,7,"GI"]]}],
  ["ib_42","gold","🎯","４六銀左急戦","４六銀・３七桂・２八飛と斜めに銀を繰り出す急戦",{req:[[4,6,"GI"],[3,7,"KE"],[2,8,"HI"]]}],
  ["ib_43","silver","🛡️","５七銀左戦法","５七銀・６八玉・２八飛と引き締まった舟囲い急戦",{req:[[5,7,"GI"],[6,8,"OU"],[2,8,"HI"]]}],
  ["ib_44","gold","⚡","斜め棒銀","５七銀〜４六銀〜３五銀と斜めに銀を進撃させる",{req:[[3,5,"GI"],[2,8,"HI"]]}],
  ["ib_45","gold","🏹","端角居飛車","１七角・２八飛と端から角のラインを直射する戦法",{req:[[1,7,"KA"],[2,8,"HI"]]}],
  ["ib_46","silver","🌊","３五歩早仕掛け","３五歩・４六銀・２八飛と３筋から仕掛ける急戦",{req:[[3,5,"FU"],[4,6,"GI"],[2,8,"HI"]]}],
  ["ib_47","gold","🔥","山田定跡","５七銀・３七桂・２六飛と一気に振り飛車を潰す定跡",{req:[[5,7,"GI"],[3,7,"KE"],[2,6,"HI"]]}],
  ["ib_48","gold","🗡️","鷺宮定跡","６八玉・５七銀・３八飛と袖飛車を絡めて攻める定跡",{req:[[6,8,"OU"],[5,7,"GI"],[3,8,"HI"]]}],
  ["ib_49","gold","📐","飯島流引き角","７九角・６八銀・５七歩と角を引いて活用する戦法",{req:[[7,9,"KA"],[6,8,"GI"],[5,7,"FU"]]}],
  ["ib_50","legend","🌟","居飛車・神速急戦陣","２五歩・２六銀・３七桂・２八飛の完璧な攻撃布陣！",{req:[[2,5,"FU"],[2,6,"GI"],[3,7,"KE"],[2,8,"HI"]]}]
];
IBISHA_DATA.forEach(d => addCol(d[0], "IBISHA", d[1], d[2], d[3], d[4], d[5]));

// ② 🌪️ 振り飛車・奇襲戦法（50種）
const FURIBISHA_DATA = [
  ["fb_01","bronze","🌪️","四間飛車","６八飛と６筋（左から４列目）に飛車を振る王道戦法！",{req:[[6,8,"HI"]],mirror:false}],
  ["fb_02","bronze","🎯","中飛車","５八飛と盤面ど真ん中の５筋に飛車を振る豪快戦法！",{req:[[5,8,"HI"]]}],
  ["fb_03","bronze","🍃","三間飛車","７八飛と７筋（左から３列目）に飛車を振る軽快な戦法！",{req:[[7,8,"HI"]],mirror:false}],
  ["fb_04","bronze","⚡","向かい飛車","８八飛と相手の飛車の真正面（８筋）にぶつける戦法！",{req:[[8,8,"HI"]],mirror:false}],
  ["fb_05","silver","🔥","ゴキゲン中飛車","５八飛・５六歩・７六歩と角道を開けて中央を攻める",{req:[[5,8,"HI"],[5,6,"FU"],[7,6,"FU"]]}],
  ["fb_06","silver","💪","原始中飛車","５八飛・５五歩・６八銀と最初から中央突破を狙う",{req:[[5,8,"HI"],[5,5,"FU"],[6,8,"GI"]]}],
  ["fb_07","gold","✨","先手中飛車","５八飛・５六歩・４八玉とバランス良く構える中飛車",{req:[[5,8,"HI"],[5,6,"FU"],[4,8,"OU"]]}],
  ["fb_08","silver","🐟","平目（ひらめ）","５八飛・６八金・５九金と低く構える中飛車",{req:[[5,8,"HI"],[6,8,"KI"],[5,9,"KI"]]}],
  ["fb_09","legend","⚡","藤井システム","６八飛・１五歩・３七桂と居玉に近いまま急襲する革命",{req:[[6,8,"HI"],[1,5,"FU"],[3,7,"KE"]],mirror:false}],
  ["fb_10","gold","🪨","立石流四間飛車","６六飛・６五歩と飛車を浮いて暴れる豪快四間飛車",{req:[[6,6,"HI"],[6,5,"FU"]],mirror:false}],
  ["fb_11","gold","🛡️","レグスペ（玉頭銀）","６八飛・４六銀と銀を繰り出して抑え込む戦法",{req:[[6,8,"HI"],[4,6,"GI"]],mirror:false}],
  ["fb_12","gold","⚔️","石田流三間飛車","７六飛・７五歩と飛車を浮いて攻撃力を最大化する",{req:[[7,6,"HI"],[7,5,"FU"]],mirror:false}],
  ["fb_13","silver","⚡","早石田","７八飛・７五歩・８八角と序盤早々に石田流を狙う",{req:[[7,8,"HI"],[7,5,"FU"],[8,8,"KA"]],mirror:false}],
  ["fb_14","legend","👑","升田式石田流","７六飛・７七角・６七銀と理想形を築き上げた芸術陣形",{req:[[7,6,"HI"],[7,7,"KA"],[6,7,"GI"]],mirror:false}],
  ["fb_15","gold","👹","鬼殺し","６五桂・７六歩と桂馬を連続ジャンプさせる奇襲",{req:[[6,5,"KE"],[7,6,"FU"]]}],
  ["fb_16","gold","🪓","トマホーク","７八飛・９五歩・７七桂と端から穴熊を粉砕する戦法",{req:[[7,8,"HI"],[9,5,"FU"],[7,7,"KE"]],mirror:false}],
  ["fb_17","silver","🦊","コーヤン流","７八飛・６七銀・５六歩と緻密に指し回す三間飛車",{req:[[7,8,"HI"],[6,7,"GI"],[5,6,"FU"]],mirror:false}],
  ["fb_18","silver","💻","中田功XP","７八飛・５七銀・６六歩と穴熊攻略を目指す三間飛車",{req:[[7,8,"HI"],[5,7,"GI"],[6,6,"FU"]],mirror:false}],
  ["fb_19","gold","⚡","ダイレクト向かい飛車","８八飛・７七銀と向かい飛車に振るスピード戦法",{req:[[8,8,"HI"],[7,7,"GI"]],mirror:false}],
  ["fb_20","gold","🏯","阪田流向かい飛車","７七金・８八飛と金を７七に上がる伝説の向かい飛車",{req:[[7,7,"KI"],[8,8,"HI"]],mirror:false}],
  ["fb_21","silver","🌊","メリケン向かい飛車","８六歩・８八飛・７七角と８筋から逆襲する戦法",{req:[[8,6,"FU"],[8,8,"HI"],[7,7,"KA"]],mirror:false}],
  ["fb_22","gold","👹","鬼殺し向かい飛車","８八飛・７七桂と向かい飛車と鬼殺しを合体させた形",{req:[[8,8,"HI"],[7,7,"KE"]],mirror:false}],
  ["fb_23","silver","🔄","陽動振り飛車","２六歩と突いてから６八飛へ転じる高等戦術",{req:[[6,8,"HI"],[2,6,"FU"]],mirror:false}],
  ["fb_24","silver","⚔️","金無双急戦","７八飛・３八金・２八銀と素早く囲って攻める形",{req:[[7,8,"HI"],[3,8,"KI"],[2,8,"GI"]],mirror:false}],
  ["fb_25","gold","📐","端角戦法","９七角（または１七角）と端に角を覗いて急所を狙う",{req:[[9,7,"KA"]]}],
  ["fb_26","gold","🕷️","奇襲・タランチュラ","５七金・４七銀・６七銀と中央に蜘蛛の巣を張る戦法",{req:[[5,7,"KI"],[4,7,"GI"],[6,7,"GI"]]}],
  ["fb_27","silver","🦎","奇襲・カメレオン","６八銀・５八金・４八銀と姿を変える柔軟な陣形",{req:[[6,8,"GI"],[5,8,"KI"],[4,8,"GI"]]}],
  ["fb_28","gold","🛸","奇襲・UFO銀","３六銀・７六銀と左右の銀が宙に浮くように進撃する",{req:[[3,6,"GI"],[7,6,"GI"]]}],
  ["fb_29","gold","🌸","奇襲・英春流","７八金・６八銀・７六歩と独創的な構えから戦う",{req:[[7,8,"KI"],[6,8,"GI"],[7,6,"FU"]]}],
  ["fb_30","gold","🌪️","奇襲・かまいたち","７七角・６六銀・５六歩と鋭い切れ味で切り込む",{req:[[7,7,"KA"],[6,6,"GI"],[5,6,"FU"]]}],
  ["fb_31","silver","🐇","ポンポン桂","２五桂・２八飛と桂馬をポンポン跳ねて攻め倒す",{req:[[2,5,"KE"],[2,8,"HI"]]}],
  ["fb_32","silver","🎯","７六飛浮き","７六飛と浮いて横利きを最大限に活かす構え",{req:[[7,6,"HI"]]}],
  ["fb_33","gold","🔥","６筋位取り","６五歩・６六銀・６八飛と６筋の位を堂々と奪取した",{req:[[6,5,"FU"],[6,6,"GI"],[6,8,"HI"]],mirror:false}],
  ["fb_34","gold","🏔️","５筋位取り","５五歩・５六銀と盤面中央の天王山を確保した",{req:[[5,5,"FU"],[5,6,"GI"]]}],
  ["fb_35","silver","🦌","ツノ銀中飛車","５八飛・６七銀・４七銀と２枚の銀がツノのように並ぶ",{req:[[5,8,"HI"],[6,7,"GI"],[4,7,"GI"]]}],
  ["fb_36","gold","🦅","左美濃四間飛車","６八飛・２八玉・３八銀と美しく整った四間飛車美濃",{req:[[6,8,"HI"],[2,8,"OU"],[3,8,"GI"]],mirror:false}],
  ["fb_37","silver","🌊","角道オープン四間飛車","６八飛・７六歩・８八角とカウンターを狙う四間飛車",{req:[[6,8,"HI"],[7,6,"FU"],[8,8,"KA"]],mirror:false}],
  ["fb_38","silver","🛡️","高美濃三間飛車","７八飛・２八玉・４七金と攻守兼備の三間飛車",{req:[[7,8,"HI"],[2,8,"OU"],[4,7,"KI"]],mirror:false}],
  ["fb_39","gold","⚡","耀龍四間飛車","６八飛・３八玉・４八金と現代風に進化した四間飛車",{req:[[6,8,"HI"],[3,8,"OU"],[4,8,"KI"]],mirror:false}],
  ["fb_40","legend","🐉","二枚飛車陣","盤上に自分の飛車・龍を２枚並べた大迫力の陣形！",{fn:"checkTwoRooks"}],
  ["fb_41","silver","🏹","一間飛車・左","９八飛と左端の９筋に飛車を振って端攻めを狙う",{req:[[9,8,"HI"]],mirror:false}],
  ["fb_42","gold","🌪️","袖飛車・左","７八飛・７六歩・６八銀と７筋から速攻を狙う形",{req:[[7,8,"HI"],[7,6,"FU"],[6,8,"GI"]],mirror:false}],
  ["fb_43","gold","💪","力戦中飛車・左銀型","５八飛・５六銀と中央に銀を繰り出す力強い中飛車",{req:[[5,8,"HI"],[5,6,"GI"]]}],
  ["fb_44","silver","📐","角交換四間飛車","６八飛・７七銀・２八玉と角交換から逆襲する四間飛車",{req:[[6,8,"HI"],[7,7,"GI"],[2,8,"OU"]],mirror:false}],
  ["fb_45","gold","🔥","菅井流三間飛車","７八飛・５六歩・６八銀と多彩な変化を秘めた三間飛車",{req:[[7,8,"HI"],[5,6,"FU"],[6,8,"GI"]],mirror:false}],
  ["fb_46","gold","🌊","久保流さばきの四間飛車","６八飛・７七角・５六銀と華麗な駒さばきを狙う",{req:[[6,8,"HI"],[7,7,"KA"],[5,6,"GI"]],mirror:false}],
  ["fb_47","gold","🏯","藤井流早石田","７六飛・７七桂・６八銀と桂馬も活用する石田流",{req:[[7,6,"HI"],[7,7,"KE"],[6,8,"GI"]],mirror:false}],
  ["fb_48","silver","🛡️","相振り飛車・向かい飛車","８八飛・２八銀・３八金と相振り飛車で主導権を握る",{req:[[8,8,"HI"],[2,8,"GI"],[3,8,"KI"]],mirror:false}],
  ["fb_49","gold","⚡","端歩突き越し四間飛車","６八飛・９五歩・１五歩と両端を詰めて圧力をかける",{req:[[6,8,"HI"],[9,5,"FU"],[1,5,"FU"]]}],
  ["fb_50","legend","👑","振り飛車・美濃完全陣","６八飛・２八玉・３八銀・４九金・５八金の究極完成形！",{req:[[6,8,"HI"],[2,8,"OU"],[3,8,"GI"],[4,9,"KI"],[5,8,"KI"]],mirror:false}]
];
FURIBISHA_DATA.forEach(d => addCol(d[0], "FURIBISHA", d[1], d[2], d[3], d[4], d[5]));


/* =========================================================
   3. 全320種類の戦法・囲い・手筋・勲章カタログ構築（後半：囲い・手筋・勲章100種）
   （※data.html 前半ブロックの一番下にそのまま追記してください）
   ========================================================= */

// ③ 🏯 囲い・陣形コレクション（全60種：kk_01〜kk_60）
const KAKOI_DATA = [
  ["kk_01","bronze","🛡️","無敵囲い","５九玉・４八銀・６八銀！初心者が最初に覚える伝説の囲い",{req:[[5,9,"OU"],[4,8,"GI"],[6,8,"GI"]]}],
  ["kk_02","bronze","🦀","カニ囲い","６九玉・７八金・６八銀・５八金とカニの甲羅のように守る",{req:[[6,9,"OU"],[7,8,"KI"],[6,8,"GI"],[5,8,"KI"]]}],
  ["kk_03","silver","🏯","金矢倉","７八玉・７七銀・６七金！相居飛車の代表的な美しい城",{req:[[7,8,"OU"],[7,7,"GI"],[6,7,"KI"]]}],
  ["kk_04","silver","🏯","銀矢倉","７八玉・６七銀・７七金と銀と金の位置を入れ替えた堅陣",{req:[[7,8,"OU"],[6,7,"GI"],[7,7,"KI"]]}],
  ["kk_05","silver","🏯","片矢倉","６八玉・７七銀・６七金と素早く組める実戦的な矢倉",{req:[[6,8,"OU"],[7,7,"GI"],[6,7,"KI"]]}],
  ["kk_06","gold","🏰","総矢倉","７八玉・７七銀・６七金・５七銀と金銀４枚の大城郭",{req:[[7,8,"OU"],[7,7,"GI"],[6,7,"KI"],[5,7,"GI"]]}],
  ["kk_07","gold","🌼","菊水矢倉","８八玉・７八銀・６七金と低く構えて上部に強い矢倉",{req:[[8,8,"OU"],[7,8,"GI"],[6,7,"KI"]]}],
  ["kk_08","gold","💎","菱矢倉","７八玉・６七金・５六銀とひし形のように厚みを広げる矢倉",{req:[[7,8,"OU"],[6,7,"KI"],[5,6,"GI"]]}],
  ["kk_09","silver","🌊","流れ矢倉","７八玉・６八銀・６七金と自然な流れで組む矢倉",{req:[[7,8,"OU"],[6,8,"GI"],[6,7,"KI"]]}],
  ["kk_10","gold","🏛️","土居矢倉","７八玉・６七金・８八銀と端と上部に強い伝統の矢倉",{req:[[7,8,"OU"],[6,7,"KI"],[8,8,"GI"]]}],
  ["kk_11","silver","📦","へこみ矢倉","７八玉・７七銀・６八金と金を一段低く構える矢倉",{req:[[7,8,"OU"],[7,7,"GI"],[6,8,"KI"]]}],
  ["kk_12","silver","🪖","兜矢倉","７八玉・６八金・７七桂と兜の鍬形のように構える囲い",{req:[[7,8,"OU"],[6,8,"KI"],[7,7,"KE"]]}],
  ["kk_13","bronze","⬜","豆腐矢倉","７七銀・６七金・５九玉と王様がまだ入城していない状態",{req:[[7,7,"GI"],[6,7,"KI"],[5,9,"OU"]]}],
  ["kk_14","silver","🪵","雁木囲い","６七銀・７八金・５八金と雪国の階段屋根のように守る",{req:[[6,7,"GI"],[7,8,"KI"],[5,8,"KI"]]}],
  ["kk_15","gold","✨","新雁木","６八玉・６七銀・５七銀と二枚の銀で中央から押し返す",{req:[[6,8,"OU"],[6,7,"GI"],[5,7,"GI"]]}],
  ["kk_16","bronze","⛵","舟囲い","７八玉・６八銀・５八金と小舟のように素早く組める囲い",{req:[[7,8,"OU"],[6,8,"GI"],[5,8,"KI"]]}],
  ["kk_17","silver","🎀","箱入り娘","７八玉・６八金・７九金と金を２枚並べて王様を守る囲い",{req:[[7,8,"OU"],[6,8,"KI"],[7,9,"KI"]]}],
  ["kk_18","gold","🌟","エルモ囲い","７八玉・６八銀・７九金！AIが生み出した急戦に強い囲い",{req:[[7,8,"OU"],[6,8,"GI"],[7,9,"KI"]]}],
  ["kk_19","gold","🗼","ミレニアム囲い","８九玉・７八金・７九銀と角のラインを完全に避ける要塞",{req:[[8,9,"OU"],[7,8,"KI"],[7,9,"GI"]]}],
  ["kk_20","gold","🐻","居飛車穴熊","９九玉・８八銀・７九金と端の穴に潜り込む鉄壁の囲い！",{req:[[9,9,"OU"],[8,8,"GI"],[7,9,"KI"]],mirror:false}],
  ["kk_21","legend","🐻","松尾流穴熊","９九玉・８八銀・７八金・６八金と金銀３枚で固めた穴熊",{req:[[9,9,"OU"],[8,8,"GI"],[7,8,"KI"],[6,8,"KI"]]}],
  ["kk_22","legend","🏰","ビッグ４","９九玉・８八銀・７八金・７九銀と４枚の金銀で囲う不沈艦！",{req:[[9,9,"OU"],[8,8,"GI"],[7,8,"KI"],[7,9,"GI"]]}],
  ["kk_23","gold","🛡️","田尻穴熊","９九玉・８八金・７八銀と金と銀を入れ替えた穴熊",{req:[[9,9,"OU"],[8,8,"KI"],[7,8,"GI"]]}],
  ["kk_24","gold","👑","銀冠穴熊","９九玉・８七銀・７八金と穴熊と銀冠を融合させた堅陣",{req:[[9,9,"OU"],[8,7,"GI"],[7,8,"KI"]]}],
  ["kk_25","bronze","🏯","美濃囲い","２八玉・３八銀・４九金！振り飛車の代名詞ともいえる名囲い",{req:[[2,8,"OU"],[3,8,"GI"],[4,9,"KI"]]}],
  ["kk_26","bronze","🏯","片美濃囲い","２八玉・３八銀と手数少なくサッと組める美濃囲い",{req:[[2,8,"OU"],[3,8,"GI"]]}],
  ["kk_27","silver","🏯","本美濃囲い","２八玉・３八銀・４九金・５八金と美しく完成した美濃",{req:[[2,8,"OU"],[3,8,"GI"],[4,9,"KI"],[5,8,"KI"]]}],
  ["kk_28","silver","⛰️","高美濃囲い","２八玉・３八銀・４七金と金を一段上げて上部に備えた美濃",{req:[[2,8,"OU"],[3,8,"GI"],[4,7,"KI"]]}],
  ["kk_29","gold","👑","銀冠","２八玉・２七銀・３八金と王様の頭に銀の冠をかぶせた堅陣",{req:[[2,8,"OU"],[2,7,"GI"],[3,8,"KI"]]}],
  ["kk_30","gold","👑","端玉銀冠","１八玉・２七銀・３八金と王様を１八に寄せた銀冠",{req:[[1,8,"OU"],[2,7,"GI"],[3,8,"KI"]]}],
  ["kk_31","silver","🌿","木村美濃","２八玉・３八金・４七銀と金と銀の配置を工夫した美濃",{req:[[2,8,"OU"],[3,8,"KI"],[4,7,"GI"]]}],
  ["kk_32","legend","💎","ダイヤモンド美濃","２八玉・３八銀・４八金・３七銀と金銀４枚が輝く美濃！",{req:[[2,8,"OU"],[3,8,"GI"],[4,8,"KI"],[3,7,"GI"]]}],
  ["kk_33","silver","🍡","ちょんまげ美濃","２八玉・３八銀・２六歩と王様の頭の上の歩を突いた形",{req:[[2,8,"OU"],[3,8,"GI"],[2,6,"FU"]]}],
  ["kk_34","silver","🌕","金美濃","２八玉・３八銀・４八金と金を寄せて固めた美濃",{req:[[2,8,"OU"],[3,8,"GI"],[4,8,"KI"]]}],
  ["kk_35","silver","🐟","平目囲い","２八玉・３八銀・３九金と下段に金を並べた美濃",{req:[[2,8,"OU"],[3,8,"GI"],[3,9,"KI"]]}],
  ["kk_36","gold","🐻","振り飛車穴熊","１九玉・２八銀・３九金と１九の隅に潜り込んだ鉄壁穴熊！",{req:[[1,9,"OU"],[2,8,"GI"],[3,9,"KI"]],mirror:false}],
  ["kk_37","silver","🐻","片穴熊","１九玉・２八銀とまず王様を隅に入れて銀で蓋をした形",{req:[[1,9,"OU"],[2,8,"GI"]]}],
  ["kk_38","silver","🥇","金無双","２八玉・３八金・４八金と金を２枚横に並べた定番囲い",{req:[[2,8,"OU"],[3,8,"KI"],[4,8,"KI"]]}],
  ["kk_39","bronze","🧱","壁金","６九玉・７八金・６八金と金の壁を築いた形",{req:[[6,9,"OU"],[7,8,"KI"],[6,8,"KI"]]}],
  ["kk_40","silver","⚡","早囲い","７八玉・６七金・６八銀と手数を省略して素早く組む矢倉",{req:[[7,8,"OU"],[6,7,"KI"],[6,8,"GI"]]}],
  ["kk_41","silver","🏠","中住まい","５八玉・６八銀・４八銀と中央の広い場所に王様を構える",{req:[[5,8,"OU"],[6,8,"GI"],[4,8,"GI"]]}],
  ["kk_42","silver","🍓","イチゴ囲い","６八玉・７八金・５八金と１・５の語呂にちなんだ囲い",{req:[[6,8,"OU"],[7,8,"KI"],[5,8,"KI"]]}],
  ["kk_43","gold","🏛️","中原囲い","６九玉・７八金・５八金・４八銀と低く構える名人囲い",{req:[[6,9,"OU"],[7,8,"KI"],[5,8,"KI"],[4,8,"GI"]]}],
  ["kk_44","gold","👑","右玉囲い","３八玉・４八金・２八銀と右側に王様を構える柔軟な囲い",{req:[[3,8,"OU"],[4,8,"KI"],[2,8,"GI"]],mirror:false}],
  ["kk_45","gold","🍢","串カツ囲い","９八玉・８八銀・９九香と香車の上に王様が乗る囲い",{req:[[9,8,"OU"],[8,8,"GI"],[9,9,"KY"]]}],
  ["kk_46","gold","🦆","アヒル囲い","５九玉・３九金・７九金と左右対称に美しく構える陣形",{req:[[5,9,"OU"],[3,9,"KI"],[7,9,"KI"]]}],
  ["kk_47","gold","🏯","四枚美濃","２八玉・３八銀・４七金・５八金と４枚の金銀で守る大美濃",{req:[[2,8,"OU"],[3,8,"GI"],[4,7,"KI"],[5,8,"KI"]]}],
  ["kk_48","gold","🏰","四枚矢倉","７八玉・７七銀・６七金・５七金と圧倒的厚みの矢倉",{req:[[7,8,"OU"],[7,7,"GI"],[6,7,"KI"],[5,7,"KI"]]}],
  ["kk_49","silver","🛡️","左美濃","８八玉・７八銀・６九金と左側に美濃囲いを組む戦法",{req:[[8,8,"OU"],[7,8,"GI"],[6,9,"KI"]],mirror:false}],
  ["kk_50","legend","🌌","天守閣美濃","８七玉・７八銀・６七金と高い位置に王様を構える囲い",{req:[[8,7,"OU"],[7,8,"GI"],[6,7,"KI"]]}],
  ["kk_51","gold","👑","米長玉","９八玉・８八銀・７八金と端に王様を寄せて上部へ備える",{req:[[9,8,"OU"],[8,8,"GI"],[7,8,"KI"]]}],
  ["kk_52","gold","🐘","銀象眼（ぎんぞうがん）","６八玉・５七銀・７七桂と中央と桂頭を固める陣形",{req:[[6,8,"OU"],[5,7,"GI"],[7,7,"KE"]]}],
  ["kk_53","silver","🍑","桃太郎囲い","６八玉・７八銀・５八金とバランス良く守る囲い",{req:[[6,8,"OU"],[7,8,"GI"],[5,8,"KI"]]}],
  ["kk_54","gold","🏰","金矢倉・右桂跳ね","７八玉・７七銀・６七金・３七桂と攻守一体の矢倉",{req:[[7,8,"OU"],[7,7,"GI"],[6,7,"KI"],[3,7,"KE"]]}],
  ["kk_55","gold","🛡️","金美濃・高構え","２八玉・３八銀・４八金・４七歩と厚みのある美濃",{req:[[2,8,"OU"],[3,8,"GI"],[4,8,"KI"],[4,7,"FU"]]}],
  ["kk_56","gold","🐻","現代居飛車穴熊","９九玉・８八銀・７八金・７九金と金を寄せて密着した穴熊",{req:[[9,9,"OU"],[8,8,"GI"],[7,8,"KI"],[7,9,"KI"]]}],
  ["kk_57","silver","⛵","舟囲い・５七銀型","７八玉・５七銀・６八金と銀を一段上がった舟囲い",{req:[[7,8,"OU"],[5,7,"GI"],[6,8,"KI"]]}],
  ["kk_58","silver","⛵","舟囲い・６七銀型","７八玉・６七銀・５八金と上部に厚い舟囲い",{req:[[7,8,"OU"],[6,7,"GI"],[5,8,"KI"]]}],
  ["kk_59","gold","🏔️","高美濃・端歩突き","２八玉・３八銀・４七金・１六歩と端の逃げ道も確保した高美濃",{req:[[2,8,"OU"],[3,8,"GI"],[4,7,"KI"],[1,6,"FU"]]}],
  ["kk_60","legend","👑","四枚銀冠・完全要塞","２八玉・２七銀・３八金・４八金・３七銀の究極要塞！",{req:[[2,8,"OU"],[2,7,"GI"],[3,8,"KI"],[4,8,"KI"]]}]
];
KAKOI_DATA.forEach(d => addCol(d[0], "KAKOI", d[1], d[2], d[3], d[4], d[5]));

// ④ ⚡ 手筋・妙手・特殊アクション（全60種：ts_01〜ts_60）
const TESUJI_DATA = [
  ["ts_01","bronze","✨","と金誕生","「歩」を敵陣に進めて「と金」に成った！",{fn:"ts_tokin"}],
  ["ts_02","bronze","🐉","竜王（龍）誕生","「飛車」を成って最強の「龍」を誕生させた！",{fn:"ts_ryu"}],
  ["ts_03","bronze","🐴","竜馬（馬）誕生","「角」を成って攻守万能の「馬」を誕生させた！",{fn:"ts_uma"}],
  ["ts_04","silver","🌸","成銀（全）誕生","「銀」を成って「成銀」にした",{fn:"ts_narigin"}],
  ["ts_05","silver","⚡","成桂（圭）誕生","「桂馬」を成って「成桂」にした",{fn:"ts_narikei"}],
  ["ts_06","silver","🏹","成香（杏）誕生","「香車」を成って「成香」にした",{fn:"ts_narikyo"}],
  ["ts_07","gold","🔥","と金トリオ","盤上に自分の「と金」を３枚以上同時に並べた！",{fn:"ts_tokin3"}],
  ["ts_08","legend","🐉","双龍（二枚龍）","盤上に自分の「龍」を２枚同時に君臨させた！",{fn:"ts_twoRyu"}],
  ["ts_09","legend","🐴","双馬（二枚馬）","盤上に自分の「馬」を２枚同時に君臨させた！",{fn:"ts_twoUma"}],
  ["ts_10","gold","🌟","龍馬コンビ","自分の「龍」と「馬」を同時に盤上に揃えた最強タッグ！",{fn:"ts_ryuUma"}],
  ["ts_11","gold","⚡","王手飛車取り","王手をかけながら同時に相手の飛車も狙う最高の決め手！",{fn:"ts_outeBisha"}],
  ["ts_12","gold","📐","王手角取り","王手をかけながら同時に相手の角も狙う一撃！",{fn:"ts_outeKaku"}],
  ["ts_13","gold","🩲","ふんどしの桂","桂馬１枚で相手の２枚の駒を同時に両取りにかけた！",{fn:"ts_fundoshiKei"}],
  ["ts_14","gold","➕","十字飛車","飛車の縦と横の利きで相手の駒を両取りにかけた！",{fn:"ts_jujiBisha"}],
  ["ts_15","silver","👑","頭金（あたまきん）","相手の王様のすぐ目の前（頭）に「金」を据えて王手！",{fn:"ts_atamaKin"}],
  ["ts_16","silver","🗡️","腹銀（はらぎん）","相手の王様のすぐ真横に「銀」を打ち込んで王手！",{fn:"ts_haraGin"}],
  ["ts_17","silver","🥇","尻金（しりきん）","相手の王様のすぐ後ろから「金」で王手をかけた！",{fn:"ts_shiriKin"}],
  ["ts_18","gold","🐉","一間龍（いっけんりゅう）","相手の王様と１マス空けた位置に龍を構えて睨みを利かせた！",{fn:"ts_ikkenRyu"}],
  ["ts_19","silver","💧","垂れ歩（たれふ）","敵陣の四段目に持ち駒の「歩」をじっと垂らした",{fn:"ts_tarefu"}],
  ["ts_20","silver","🔨","叩きの歩","相手の駒のすぐ目の前に持ち駒の「歩」を叩きつけた！",{fn:"ts_tatakiFu"}],
  ["ts_21","silver","🛡️","底歩（そこふ）","自陣の一番下（九段目）に歩を打って鉄壁の受けを見せた！",{fn:"ts_sokofu"}],
  ["ts_22","silver","⚔️","割り打ちの銀","敵陣の三段目に持ち駒の「銀」を打ち込んだ！",{fn:"ts_wariGin"}],
  ["ts_23","silver","🚀","敵陣飛車打ち","敵陣（一〜三段目）に持ち駒の「飛車」を打ち込んだ！",{fn:"ts_dropHi"}],
  ["ts_24","silver","📐","敵陣角打ち","敵陣（一〜三段目）に持ち駒の「角」を打ち込んだ！",{fn:"ts_dropKa"}],
  ["ts_25","silver","🏹","香車ロケット打","持ち駒の「香車」を盤面に打って直線レーザーを発射",{fn:"ts_dropKy"}],
  ["ts_26","silver","🐎","桂馬の跳躍打","持ち駒の「桂馬」を盤面に打って奇襲をかけた",{fn:"ts_dropKe"}],
  ["ts_27","bronze","🔥","初王手！","対局中に相手の王様に「王手」をかけた",{fn:"ts_firstOute"}],
  ["ts_28","silver","💥","大駒捕獲（飛車）","相手の「飛車（または龍）」を捕獲して持ち駒にした！",{fn:"ts_capHi"}],
  ["ts_29","silver","💥","大駒捕獲（角）","相手の「角（または馬）」を捕獲して持ち駒にした！",{fn:"ts_capKa"}],
  ["ts_30","gold","💰","持ち駒大富豪","自分の駒台に５種類以上の持ち駒をズラリと並べた！",{fn:"ts_richHand"}],
  ["ts_31","gold","🌊","歩兵大行進","持ち駒に「歩」を５枚以上貯め込んだ歩兵長者！",{fn:"ts_pawnRich"}],
  ["ts_32","gold","👑","入玉（敵陣突入）","自分の「王様」が三段目以内の敵陣に堂々と突入した！",{fn:"ts_nyugyoku"}],
  ["ts_33","silver","🚶","王様の散歩","自分の王様が中段（五段目・六段目）まで勇敢に前進した",{fn:"ts_kingWalk"}],
  ["ts_34","silver","🗡️","端攻め突破","１筋または９筋の三段目以内に自分の駒を突入させた",{fn:"ts_edgeBreak"}],
  ["ts_35","silver","🎯","中央突破","５筋の三段目以内に自分の駒を突入させた",{fn:"ts_centerBreak"}],
  ["ts_36","gold","⚡","遠距離王手","飛車・角・香車の長い利きで遠くから王手をかけた！",{fn:"ts_longOute"}],
  ["ts_37","gold","🐎","桂馬の王手","桂馬のジャンプで相手の王様に王手をかけた！",{fn:"ts_knightOute"}],
  ["ts_38","silver","🛡️","金銀スクラム","自陣に金と銀を４枚すべて密集させた鉄壁陣",{fn:"ts_scrum"}],
  ["ts_39","gold","🔥","成り駒軍団","盤上に自分の成り駒を４枚以上並べた！",{fn:"ts_promoArmy"}],
  ["ts_40","legend","👑","王手ラッシュ","１回の対局中に合計５回以上王手をかけた猛攻！",{fn:"ts_outeRush"}],
  ["ts_41","silver","⚔️","ダンスの歩（連打）","持ち駒の歩を敵陣三段以内に打ち込んだ",{fn:"ts_dropFuDeep"}],
  ["ts_42","silver","🥇","金打ちの寄せ","持ち駒の「金」を敵陣三段以内に打ち込んで迫った",{fn:"ts_dropKiDeep"}],
  ["ts_43","gold","🐉","龍の敵陣侵入","一番奥の一段目に自分の「龍」を侵入させた！",{fn:"ts_ryuRank1"}],
  ["ts_44","gold","🐴","馬の自陣引きつけ","自陣（七〜九段目）に自分の「馬」を引きつけて攻守に効かせた",{fn:"ts_umaHome"}],
  ["ts_45","silver","🔥","成らずの妙手","成れる場面であえて「成らない」を選択した玄人の一手",{fn:"ts_unpromoteChoice"}],
  ["ts_46","gold","💥","金捕獲","相手の守りの要である「金」を捕獲した",{fn:"ts_capKi"}],
  ["ts_47","silver","💥","銀捕獲","相手の「銀」を捕獲した",{fn:"ts_capGi"}],
  ["ts_48","silver","💥","桂馬捕獲","相手の「桂馬」を捕獲した",{fn:"ts_capKe"}],
  ["ts_49","silver","💥","香車捕獲","相手の「香車」を捕獲した",{fn:"ts_capKy"}],
  ["ts_50","gold","👑","と金で王手","「と金」で相手の王様に王手をかけた！",{fn:"ts_tokinOute"}],
  ["ts_51","gold","🐉","龍で王手","最強の「龍」で相手の王様に王手をかけた！",{fn:"ts_ryuOute"}],
  ["ts_52","gold","🐴","馬で王手","万能の「馬」で相手の王様に王手をかけた！",{fn:"ts_umaOute"}],
  ["ts_53","silver","歩","歩で王手（突き歩王手）","盤上の「歩」を前進させて王手をかけた！",{fn:"ts_fuPushOute"}],
  ["ts_54","silver","歩","打ち歩王手","持ち駒の「歩」を打って王手をかけた！",{fn:"ts_fuDropOute"}],
  ["ts_55","gold","🔥","金銀４枚持ち","持ち駒に金と銀を合わせて４枚以上保有した！",{fn:"ts_goldSilverRich"}],
  ["ts_56","gold","🦅","大駒両方持ち","持ち駒に「飛車」と「角」の両方を同時に保有した！",{fn:"ts_bothMajorHand"}],
  ["ts_57","silver","🛡️","自陣底金","自陣の一番下（九段目）に金を打って守りを固めた",{fn:"ts_sokoKin"}],
  ["ts_58","gold","⚡","王手金取り","王手をかけながら相手の金も同時に狙った！",{fn:"ts_outeKin"}],
  ["ts_59","gold","🌊","歩兵10枚長者","持ち駒に「歩」を10枚以上集めた大記録！",{fn:"ts_pawn10"}],
  ["ts_60","legend","🌟","成り駒６枚大軍団","盤上に自分の成り駒を６枚以上同時に並べた伝説の盤面！",{fn:"ts_promo6"}]
];
TESUJI_DATA.forEach(d => addCol(d[0], "TESUJI", d[1], d[2], d[3], d[4], d[5]));

// ⑤ 🏆 道場勲章・全30段階撃破・3勝達成・詰将棋・特別実績（全100種：合計320種）
// 1. Lv.1〜Lv.30 撃破杯（rc_lv_1〜rc_lv_30：30種）
for (let lv = 1; lv <= 30; lv++) {
  const info = AI_LEVELS[lv];
  const r = lv <= 5 ? "bronze" : (lv <= 15 ? "silver" : (lv <= 24 ? "gold" : "legend"));
  addCol(`rc_lv_${lv}`, "RECORD", r, info.icon, `Lv.${lv} ${info.name} 撃破杯`, `${info.rank}（Lv.${lv} ${info.name}）に勝利した証`, null);
}

// 2. Lv.1〜Lv.30 3勝達成（rc_lv3w_1〜rc_lv3w_30：30種）
for (let lv = 1; lv <= 30; lv++) {
  const info = AI_LEVELS[lv];
  const r = lv <= 5 ? "silver" : (lv <= 18 ? "gold" : "legend");
  addCol(`rc_lv3w_${lv}`, "RECORD", r, "🏅", `Lv.${lv} ${info.name} ３勝達成`, `Lv.${lv} ${info.name}に通算３勝した道場破りの証`, null);
}

// 3. 詰将棋 第1問〜第10問クリア（rc_pz_1〜rc_pz_10：10種）
for (let p = 1; p <= 10; p++) {
  const r = p <= 3 ? "bronze" : (p <= 7 ? "silver" : "gold");
  addCol(`rc_pz_${p}`, "RECORD", r, "🧩", `詰将棋 第${p}問クリア`, `詰将棋パズルの第${p}問をみごと解き明かした！`, null);
}

// 4. 特別実績 EXTRA_RECORDS（rc_ex_01〜rc_ex_30：30種）
const EXTRA_RECORDS = [
  ["rc_ex_01","bronze","🥉","はじめの一歩杯","記念すべき初勝利を達成した"],
  ["rc_ex_02","gold","⚔️","待った無し真剣勝利","「待った」を１回も使わずに勝利した"],
  ["rc_ex_03","gold","🌟","電光石火（40手以内）","40手以内のスピード決着で勝利した"],
  ["rc_ex_04","legend","⚡","神速の棋士（25手以内）","25手以内の超スピード決着で勝利した"],
  ["rc_ex_05","gold","🔥","大熱戦の覇者（80手以上）","80手を超える大激戦を制して勝利した"],
  ["rc_ex_06","legend","🛡️","無傷の完封勝利","自分の駒を１枚も取られずに完全勝利した！"],
  ["rc_ex_07","gold","🦅","飛車角温存勝利","自分の飛車と角を１度も取られずに勝利した"],
  ["rc_ex_08","silver","🎖️","成り駒マスター勝利","対局中に駒を「成る」ことに成功して勝利した"],
  ["rc_ex_09","silver","⚡","持ち駒の名手勝利","取った持ち駒を盤面に打って勝利した"],
  ["rc_ex_10","silver","🔥","道場３連勝","負けなしで３連勝を達成した"],
  ["rc_ex_11","gold","🔥🔥","道場５連勝","負けなしで５連勝を達成した"],
  ["rc_ex_12","legend","👑","無敗の10連勝帝王","負けなしで10連勝を達成した大記録"],
  ["rc_ex_13","bronze","🏅","通算３勝メダル","通算３勝を達成した"],
  ["rc_ex_14","silver","🏅","通算５勝メダル","通算５勝を達成した"],
  ["rc_ex_15","gold","🏆","通算10勝カップ","通算10勝を達成した"],
  ["rc_ex_16","gold","🏆","通算20勝シルバー王座","通算20勝を達成した"],
  ["rc_ex_17","gold","🏆","通算30勝ゴールド王座","通算30勝を達成した"],
  ["rc_ex_18","legend","👑","通算50勝・大名人杯","通算50勝を達成した伝説の棋士"],
  ["rc_ex_19","legend","🌌","通算100勝・永世名人杯","通算100勝を達成した不滅の金字塔！"],
  ["rc_ex_20","silver","⚖️","平手真剣勝利","ハンデなし（平手）で対局に勝利した"],
  ["rc_ex_21","bronze","📚","コレクション10種突破","図鑑を10種類以上解放した"],
  ["rc_ex_22","silver","📚","コレクション30種突破","図鑑を30種類以上解放した"],
  ["rc_ex_23","gold","📚","コレクション50種突破","図鑑を50種類以上解放した"],
  ["rc_ex_24","gold","📚","コレクション100種突破","図鑑を100種類以上解放した大コレクター"],
  ["rc_ex_25","legend","📚","コレクション200種突破","図鑑を200種類以上解放した将棋博士！"],
  ["rc_ex_26","gold","🎯","お手本ナビ達成","お手本ナビを使って戦法・囲いを完成させた！"],
  ["rc_ex_27","legend","🧩","詰将棋・全10問完全制覇","詰将棋パズル全10問をすべてクリアした！"],
  ["rc_ex_28","gold","🌱","入門帯（Lv.1〜5）完全制覇","Lv.1〜Lv.5のすべての相手に勝利した"],
  ["rc_ex_29","gold","🦊","級位〜初段帯完全制覇","Lv.6〜Lv.17のすべての相手に勝利した"],
  ["rc_ex_30","legend","👑","全30段階・天下統一王冠","Lv.1〜Lv.30のすべての相手に勝利した最高峰の証！"]
];
EXTRA_RECORDS.forEach(d => addCol(d[0], "RECORD", d[1], d[2], d[3], d[4], null));

/* =========================================================
   4. アセットパス・ストレージキー定義
   ========================================================= */
const ASSET_PATHS = Object.freeze({
  images: Object.freeze({
    bgDojoNormal: 'assets/images/bg_dojo_normal.png',
    bgDojoDan: 'assets/images/bg_dojo_dan.png',
    bgDojoBoss: 'assets/images/bg_dojo_boss.png',
    texKayaBoard: 'assets/images/tex_kaya_board.png',
    texTsugePiece: 'assets/images/tex_tsuge_piece.png',
    portraitsSheet: 'assets/images/portraits_sheet.png',
    medalsSheet: 'assets/images/medals_sheet.png'
  }),
  audio: Object.freeze({
    normal: 'assets/audio/bgm_normal.mp3',
    tense: 'assets/audio/bgm_tense.mp3',
    boss: 'assets/audio/bgm_boss.mp3',
    victory: 'assets/audio/bgm_victory.mp3'
  })
});

const STORAGE_KEYS = Object.freeze({
  SAVE_DATA: 'SHOGI_DOJO_STATE_V2',
  LEGACY_SAVE_DATA: 'SHOGI_DOJO_STATE',
  AUDIO_SETTINGS: 'SHOGI_DOJO_AUDIO_V1'
});

/* =========================================================
   5. 道場ステージ背景定義 (DOJO_STAGES: 全3ステージ)
   ========================================================= */
const DOJO_STAGES = Object.freeze({
  normal: Object.freeze({
    id: 'normal',
    name: '木造将棋道場・陽だまりの間',
    subtitle: '入門〜1級（Lv.1〜15）',
    levelRange: Object.freeze([1, 15]),
    bgImage: ASSET_PATHS.images.bgDojoNormal,
    ambientTheme: 'normal',
    accentColor: '#ffd27d',
    overlayGradient: 'radial-gradient(circle at 50% 45%, rgba(255,230,170,0.08) 0%, rgba(20,12,6,0.68) 100%)',
    bgmDefault: 'normal'
  }),
  dan: Object.freeze({
    id: 'dan',
    name: '名人の間・格式和室',
    subtitle: '初段〜四段（Lv.16〜24）',
    levelRange: Object.freeze([16, 24]),
    bgImage: ASSET_PATHS.images.bgDojoDan,
    ambientTheme: 'dan',
    accentColor: '#d9a7ff',
    overlayGradient: 'radial-gradient(circle at 50% 45%, rgba(255,190,120,0.08) 0%, rgba(16,8,18,0.74) 100%)',
    bgmDefault: 'boss'
  }),
  boss: Object.freeze({
    id: 'boss',
    name: '将棋鬼神の霊殿・金屏風の間',
    subtitle: '四段上位〜アマ五段極（Lv.25〜30）',
    levelRange: Object.freeze([25, 30]),
    bgImage: ASSET_PATHS.images.bgDojoBoss,
    ambientTheme: 'boss',
    accentColor: '#ffd700',
    overlayGradient: 'radial-gradient(circle at 50% 45%, rgba(255,90,60,0.10) 0%, rgba(12,6,22,0.80) 100%)',
    bgmDefault: 'boss'
  })
});

/* =========================================================
   6. ポートレートスプライト定義 (portraits_sheet.png: 4列×2行=8枠)
   CSS background-size: 400% 200%
   ========================================================= */
const PORTRAIT_SPRITES = Object.freeze([
  Object.freeze({ idx: 0, col: 0, row: 0, bgPos: '0% 0%',         sheet: ASSET_PATHS.images.portraitsSheet, title: '入門の仲間たち',   role: '入門帯（Lv.1〜5）',   levelRange: Object.freeze([1, 5]),   auraColor: '#88e070', frameStyle: 'wood' }),
  Object.freeze({ idx: 1, col: 1, row: 0, bgPos: '33.3333% 0%',   sheet: ASSET_PATHS.images.portraitsSheet, title: '初級の和服剣士',   role: '初級帯（Lv.6〜10）',  levelRange: Object.freeze([6, 10]),  auraColor: '#58c4ff', frameStyle: 'bronze' }),
  Object.freeze({ idx: 2, col: 2, row: 0, bgPos: '66.6667% 0%',   sheet: ASSET_PATHS.images.portraitsSheet, title: '中級の猛獣道場生', role: '中級帯（Lv.11〜15）', levelRange: Object.freeze([11, 15]), auraColor: '#ffae42', frameStyle: 'silver' }),
  Object.freeze({ idx: 3, col: 3, row: 0, bgPos: '100% 0%',       sheet: ASSET_PATHS.images.portraitsSheet, title: '有段の精鋭棋士',   role: '有段帯（Lv.16〜19）', levelRange: Object.freeze([16, 19]), auraColor: '#c084fc', frameStyle: 'gold' }),
  Object.freeze({ idx: 4, col: 0, row: 1, bgPos: '0% 100%',       sheet: ASSET_PATHS.images.portraitsSheet, title: '天狗・鳳凰の達人', role: '高段帯（Lv.20〜23）', levelRange: Object.freeze([20, 23]), auraColor: '#c084fc', frameStyle: 'gold' }),
  Object.freeze({ idx: 5, col: 1, row: 1, bgPos: '33.3333% 100%', sheet: ASSET_PATHS.images.portraitsSheet, title: '四神の守護者',     role: '四神帯（Lv.24〜27）', levelRange: Object.freeze([24, 27]), auraColor: '#ff5252', frameStyle: 'crimson' }),
  Object.freeze({ idx: 6, col: 2, row: 1, bgPos: '66.6667% 100%', sheet: ASSET_PATHS.images.portraitsSheet, title: '将棋鬼神',         role: '最高峰（Lv.28〜30）', levelRange: Object.freeze([28, 30]), auraColor: '#ffd700', frameStyle: 'legend' }),
  Object.freeze({ idx: 7, col: 3, row: 1, bgPos: '100% 100%',     sheet: ASSET_PATHS.images.portraitsSheet, title: '道場師範',         role: '詰将棋・指南担当',    levelRange: Object.freeze([0, 0]),   auraColor: '#ffd700', frameStyle: 'gold' })
]);

/* =========================================================
   7. 新トロフィー＆メダルシステム定義 (medals_sheet.png: 4列×2行=8枠)
   CSS background-size: 400% 200%
   ========================================================= */
const MEDAL_SPRITES = Object.freeze([
  Object.freeze({ idx: 0, key: 'bronze',    col: 0, row: 0, bgPos: '0% 0%',         sheet: ASSET_PATHS.images.medalsSheet, label: '銅メダル' }),
  Object.freeze({ idx: 1, key: 'silver',    col: 1, row: 0, bgPos: '33.3333% 0%',   sheet: ASSET_PATHS.images.medalsSheet, label: '銀メダル' }),
  Object.freeze({ idx: 2, key: 'gold',      col: 2, row: 0, bgPos: '66.6667% 0%',   sheet: ASSET_PATHS.images.medalsSheet, label: '金メダル' }),
  Object.freeze({ idx: 3, key: 'legend',    col: 3, row: 0, bgPos: '100% 0%',       sheet: ASSET_PATHS.images.medalsSheet, label: '極・王冠メダル' }),
  Object.freeze({ idx: 4, key: 'IBISHA',    col: 0, row: 1, bgPos: '0% 100%',       sheet: ASSET_PATHS.images.medalsSheet, label: '居飛車・双剣紋章' }),
  Object.freeze({ idx: 5, key: 'FURIBISHA', col: 1, row: 1, bgPos: '33.3333% 100%', sheet: ASSET_PATHS.images.medalsSheet, label: '振飛車・疾風扇子紋章' }),
  Object.freeze({ idx: 6, key: 'KAKOI',     col: 2, row: 1, bgPos: '66.6667% 100%', sheet: ASSET_PATHS.images.medalsSheet, label: '囲い・黄金城郭紋章' }),
  Object.freeze({ idx: 7, key: 'TESUJI',    col: 3, row: 1, bgPos: '100% 100%',     sheet: ASSET_PATHS.images.medalsSheet, label: '手筋・雷光勾玉紋章' })
]);

const MEDAL_TIERS = Object.freeze({
  bronze: Object.freeze({
    id: 'bronze',
    label: 'BRONZE',
    name: '銅メダル',
    shortName: '銅',
    emoji: '🥉',
    points: 1,
    spriteIdx: 0,
    spriteCol: 0,
    spriteRow: 0,
    bgPos: '0% 0%',
    color: '#cd7f32',
    glowColor: 'rgba(205, 127, 50, 0.55)',
    borderColor: '#b87333',
    shimmer: false,
    desc: '基本の戦法・囲い・入門勲章の証'
  }),
  silver: Object.freeze({
    id: 'silver',
    label: 'SILVER',
    name: '銀メダル',
    shortName: '銀',
    emoji: '🥈',
    points: 3,
    spriteIdx: 1,
    spriteCol: 1,
    spriteRow: 0,
    bgPos: '33.3333% 0%',
    color: '#d8e2ec',
    glowColor: 'rgba(216, 226, 236, 0.65)',
    borderColor: '#c0ccd8',
    shimmer: false,
    desc: '実戦で輝く本格戦術・中級勲章の証'
  }),
  gold: Object.freeze({
    id: 'gold',
    label: 'GOLD',
    name: '金メダル',
    shortName: '金',
    emoji: '🥇',
    points: 5,
    spriteIdx: 2,
    spriteCol: 2,
    spriteRow: 0,
    bgPos: '66.6667% 0%',
    color: '#ffd700',
    glowColor: 'rgba(255, 215, 0, 0.78)',
    borderColor: '#ffcf40',
    shimmer: true,
    desc: '熟練の高度な戦法・堅城・有段勲章の証'
  }),
  legend: Object.freeze({
    id: 'legend',
    label: 'LEGEND',
    name: '極・王冠メダル',
    shortName: '極',
    emoji: '👑',
    points: 10,
    spriteIdx: 3,
    spriteCol: 3,
    spriteRow: 0,
    bgPos: '100% 0%',
    color: '#ff7ae5',
    glowColor: 'rgba(255, 122, 229, 0.85)',
    borderColor: '#ff98ee',
    shimmer: true,
    desc: '伝説の妙手・鬼神撃破・最高峰の栄誉'
  })
});

const CATEGORY_EMBLEMS = Object.freeze({
  IBISHA: Object.freeze({
    cat: 'IBISHA',
    name: '居飛車・急戦',
    icon: '⚔️',
    spriteIdx: 4,
    bgPos: '0% 100%',
    useRaritySprite: false,
    accentColor: '#ff6b6b'
  }),
  FURIBISHA: Object.freeze({
    cat: 'FURIBISHA',
    name: '振飛車・奇襲',
    icon: '🌪️',
    spriteIdx: 5,
    bgPos: '33.3333% 100%',
    useRaritySprite: false,
    accentColor: '#4cc9f0'
  }),
  KAKOI: Object.freeze({
    cat: 'KAKOI',
    name: '囲い・陣形',
    icon: '🏯',
    spriteIdx: 6,
    bgPos: '66.6667% 100%',
    useRaritySprite: false,
    accentColor: '#ffd166'
  }),
  TESUJI: Object.freeze({
    cat: 'TESUJI',
    name: '手筋・妙手',
    icon: '⚡',
    spriteIdx: 7,
    bgPos: '100% 100%',
    useRaritySprite: false,
    accentColor: '#c084fc'
  }),
  RECORD: Object.freeze({
    cat: 'RECORD',
    name: '道場勲章',
    icon: '🏆',
    spriteIdx: 2,
    bgPos: '66.6667% 0%',
    useRaritySprite: true,
    accentColor: '#ffd700'
  })
});

const MEDAL_COLLECTOR_RANKS = Object.freeze([
  Object.freeze({ minPoints: 0,    title: '入門コレクター',     icon: '🥉' }),
  Object.freeze({ minPoints: 30,   title: '銅メダル蒐集家',     icon: '🥉' }),
  Object.freeze({ minPoints: 100,  title: '銀メダル道場生',     icon: '🥈' }),
  Object.freeze({ minPoints: 250,  title: '金メダル有段者',     icon: '🥇' }),
  Object.freeze({ minPoints: 500,  title: '大図鑑の賢者',       icon: '🏆' }),
  Object.freeze({ minPoints: 900,  title: '伝説のメダル師範',   icon: '👑' }),
  Object.freeze({ minPoints: 1300, title: '極・将棋大図鑑覇王', icon: '🌌' })
]);

/* =========================================================
   8. BGMトラック定義＆自動切替ルール (全4曲)
   ========================================================= */
const BGM_TRACKS = Object.freeze({
  normal: Object.freeze({
    id: 'normal',
    name: '陽だまりの将棋道場',
    src: ASSET_PATHS.audio.normal,
    loop: true,
    defaultVolume: 0.72,
    scene: '通常対局（Lv.1〜15 序盤・中盤）・詰将棋'
  }),
  tense: Object.freeze({
    id: 'tense',
    name: '白熱の終盤戦',
    src: ASSET_PATHS.audio.tense,
    loop: true,
    defaultVolume: 0.78,
    scene: '終盤戦（45手以降かつ形勢差±500以上・王手発生時）'
  }),
  boss: Object.freeze({
    id: 'boss',
    name: '将棋鬼神の霊殿',
    src: ASSET_PATHS.audio.boss,
    loop: true,
    defaultVolume: 0.80,
    scene: '高段・強敵対局（Lv.16〜30 有段・四神・将棋鬼神）'
  }),
  victory: Object.freeze({
    id: 'victory',
    name: '凱旋と栄誉の図鑑',
    src: ASSET_PATHS.audio.victory,
    loop: true,
    defaultVolume: 0.74,
    scene: '勝利・昇段モーダル・大コレクション図鑑閲覧時'
  })
});

const BGM_RULES = Object.freeze({
  bossMinLevel: 16,
  bossKeepMinLevel: 25,
  tenseMoveThreshold: 45,
  tenseEvalThreshold: 500,
  crossfadeMs: 900
});

/* =========================================================
   9. 既存 AI_LEVELS / TROPHY_CATALOG へのビジュアル＆メダル属性統合
   ========================================================= */
function resolveAiVisualMeta(lv) {
  let stageId = 'normal';
  if (lv >= 25) stageId = 'boss';
  else if (lv >= 16) stageId = 'dan';

  let portraitIdx = 0;
  if (lv <= 5) portraitIdx = 0;
  else if (lv <= 10) portraitIdx = 1;
  else if (lv <= 15) portraitIdx = 2;
  else if (lv <= 19) portraitIdx = 3;
  else if (lv <= 23) portraitIdx = 4;
  else if (lv <= 27) portraitIdx = 5;
  else portraitIdx = 6;

  let auraColor = '#88e070';
  let frameStyle = 'wood';
  if (lv <= 5) { auraColor = '#88e070'; frameStyle = 'wood'; }
  else if (lv <= 10) { auraColor = '#58c4ff'; frameStyle = 'bronze'; }
  else if (lv <= 15) { auraColor = '#ffae42'; frameStyle = 'silver'; }
  else if (lv <= 23) { auraColor = '#c084fc'; frameStyle = 'gold'; }
  else if (lv <= 27) { auraColor = '#ff5252'; frameStyle = 'crimson'; }
  else { auraColor = '#ffd700'; frameStyle = 'legend'; }

  const bgmTrack = lv >= BGM_RULES.bossMinLevel ? 'boss' : 'normal';
  return { stageId, portraitIdx, auraColor, frameStyle, bgmTrack };
}

for (let lv = 1; lv <= 30; lv++) {
  if (AI_LEVELS[lv]) {
    const meta = resolveAiVisualMeta(lv);
    AI_LEVELS[lv].stageId = meta.stageId;
    AI_LEVELS[lv].portraitIdx = meta.portraitIdx;
    AI_LEVELS[lv].auraColor = meta.auraColor;
    AI_LEVELS[lv].frameStyle = meta.frameStyle;
    AI_LEVELS[lv].bgmTrack = meta.bgmTrack;
  }
}

TROPHY_CATALOG.forEach(function (item) {
  const tier = MEDAL_TIERS[item.rarity] || MEDAL_TIERS.bronze;
  const emblem = CATEGORY_EMBLEMS[item.cat] || CATEGORY_EMBLEMS.RECORD;
  item.medalPoints = tier.points;
  item.medalSpriteIdx = tier.spriteIdx;
  item.emblemSpriteIdx = emblem.useRaritySprite ? tier.spriteIdx : emblem.spriteIdx;
});

// ID検索用マップ（O(1)参照用）
const TROPHY_BY_ID = Object.freeze(
  TROPHY_CATALOG.reduce(function (acc, item) {
    acc[item.id] = item;
    return acc;
  }, {})
);

/* =========================================================
   10. グローバル名前空間公開 (SHOGI_DATA) + 後方互換エクスポート
   ========================================================= */
const SHOGI_DATA = Object.freeze({
  AI_LEVELS: AI_LEVELS,
  AI_OPENING_BOOKS: AI_OPENING_BOOKS,
  PIECE_DEFS: PIECE_DEFS,
  PIECE_PST: PIECE_PST,
  TSUME_PUZZLES: TSUME_PUZZLES,
  TROPHY_CATALOG: TROPHY_CATALOG,
  TROPHY_BY_ID: TROPHY_BY_ID,
  MEDAL_TIERS: MEDAL_TIERS,
  MEDAL_SPRITES: MEDAL_SPRITES,
  CATEGORY_EMBLEMS: CATEGORY_EMBLEMS,
  MEDAL_COLLECTOR_RANKS: MEDAL_COLLECTOR_RANKS,
  DOJO_STAGES: DOJO_STAGES,
  PORTRAIT_SPRITES: PORTRAIT_SPRITES,
  AVATAR_OPTIONS: AVATAR_OPTIONS,
  BGM_TRACKS: BGM_TRACKS,
  BGM_RULES: BGM_RULES,
  ASSET_PATHS: ASSET_PATHS,
  STORAGE_KEYS: STORAGE_KEYS
});

root.SHOGI_DATA = SHOGI_DATA;

// レガシー互換（旧定数名での直接参照も安全に動作）
root.AI_LEVELS = AI_LEVELS;
root.AI_OPENING_BOOKS = AI_OPENING_BOOKS;
root.PIECE_DEFS = PIECE_DEFS;
root.PIECE_PST = PIECE_PST;
root.TSUME_PUZZLES = TSUME_PUZZLES;
root.TROPHY_CATALOG = TROPHY_CATALOG;
root.AVATAR_OPTIONS = AVATAR_OPTIONS;

})(typeof globalThis !== 'undefined' ? globalThis : (typeof self !== 'undefined' ? self : window));
