/**
 * 墨見立 SUMI-MITATE — Core Constants, Seeded PRNG, Daily Seed, Mitate Evaluator,
 * Coordinate Math & Compact V2 Quiz Codec.
 * Works in both Browser (window.SumiMitate) and Node.js (CommonJS) environments.
 */
(function (exports) {
  'use strict';

  const CANVAS_SIZE = 900;
  // 修正液の総容量（中筆でキャンバス約8本分、極細なら瞳や毛筋のハイライトをたっぷり描き込み可能）
  const MAX_WHITE_INK_DISTANCE = 7800;
  const CHALLENGE_TIME_SEC = 150; // 150秒（2分30秒）
  const CHALLENGE_PASS_PENALTY_SEC = 15;
  const B64_CHARS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';

  // O(1) lookup table for Base64-URL decoding
  const B64_DECODE_TABLE = new Int8Array(128).fill(-1);
  for (let i = 0; i < B64_CHARS.length; i++) {
    B64_DECODE_TABLE[B64_CHARS.charCodeAt(i)] = i;
  }

  // 140 curated challenge prompts across mythical beasts, animals, characters & comical motifs
  const CHALLENGE_WORDS = [
    // 神獣・幻想・伝説 (20)
    '龍', '鳳凰', 'ペガサス', '九尾の狐', '麒麟',
    'ユニコーン', 'グリフォン', 'ケルベロス', '死神', '魔王',
    '風神', '雷神', '不死鳥', 'クラーケン', 'リヴァイアサン',
    '天狗', '河童', '鬼', '龍神', '仙人',
    // 動物・猛獣・鳥・水生生物・昆虫 (60)
    '梟', '鷲', '豹', '虎', 'チワワ',
    'ゴリラ', 'カブトムシ', 'ティラノサウルス', '招き猫', 'タコ',
    '狼', 'ライオン', 'パンダ', 'クワガタ', 'サメ',
    'カメレオン', 'フラミンゴ', 'ペンギン', 'ハリネズミ', 'カンガルー',
    'マンモス', 'プテラノドン', 'トリケラトプス', 'ダイオウイカ', 'カマキリ',
    '蝶', '蜘蛛', 'サソリ', 'コブラ', 'ワニ',
    'カバ', 'サイ', 'キリン', 'ゾウ', '白鳥',
    '孔雀', 'カラス', '鶴', '亀', '金魚',
    '鯉', '伊勢海老', 'ヤドカリ', 'クラゲ', 'タツノオトシゴ',
    'ウサギ', 'リス', 'キツネ', 'タヌキ', 'イノシシ',
    'シカ', 'ヒツジ', 'ヤギ', 'アルパカ', 'ナマケモノ',
    'コアラ', 'ラッコ', 'アザラシ', 'シャチ', 'クジラ',
    'イルカ', 'マンボウ', 'アンコウ', 'ハシビロコウ', 'エリマキトカゲ',
    'ウーパールーパー', 'モモンガ', 'カピバラ', '柴犬', '黒猫',
    // 人物・キャラクター・職業 (20)
    '侍', '忍者', '将軍', '力士', '歌舞伎役者',
    '魔法使い', '海賊', '騎士', '宇宙飛行士', '探偵',
    '怪盗', 'リーゼントの先輩', 'マッチョ', 'バレリーナ', '指揮者',
    'ロックギタリスト', 'スケーター', 'ボクサー', '魔女', 'サンタクロース',
    // 日常・グルメ・乗り物・建造物・カオス (30)
    'エビフライ', '盆栽', '富士山', 'モアイ像', '自由の女神',
    '東京タワー', '蒸気機関車', '帆船', '戦闘機', 'UFO',
    'ロボット', '宝箱', '王冠', '日本刀', 'バイオリン',
    'グランドピアノ', 'ソフトクリーム', 'クロワッサン', 'たこ焼き', 'ラーメン',
    '焚き火', '竜巻', '稲妻', '流れ星', '打ち上げ花火',
    '砂時計', 'ランタン', '蓄音機', '埴輪', '土偶'
  ];

  const ENGLISH_DICT = {
    '龍': 'Dragon', '竜': 'Dragon', '鳳凰': 'Phoenix', 'ペガサス': 'Pegasus',
    '九尾の狐': 'Nine-Tailed Fox', '麒麟': 'Qilin', 'ユニコーン': 'Unicorn',
    'グリフォン': 'Griffin', 'ケルベロス': 'Cerberus', '死神': 'Grim Reaper',
    '魔王': 'Dark Lord', '風神': 'Wind God', '雷神': 'Thunder God',
    '不死鳥': 'Phoenix', 'クラーケン': 'Kraken', 'リヴァイアサン': 'Leviathan',
    '天狗': 'Tengu', '河童': 'Kappa', '鬼': 'Oni Demon', '龍神': 'Dragon God',
    '仙人': 'Hermit Sage', '梟': 'Owl', '鷲': 'Eagle', '鷹': 'Hawk',
    '豹': 'Leopard', '黒豹': 'Black Panther', '虎': 'Tiger', 'チワワ': 'Chihuahua',
    'ゴリラ': 'Gorilla', 'カブトムシ': 'Beetle', 'ティラノサウルス': 'T-Rex',
    '恐竜': 'Dinosaur', '招き猫': 'Lucky Cat', '猫': 'Cat', 'ねこ': 'Cat',
    '黒猫': 'Black Cat', '犬': 'Dog', 'いぬ': 'Dog', '柴犬': 'Shiba Inu',
    'タコ': 'Octopus', '狼': 'Wolf', 'ライオン': 'Lion', 'パンダ': 'Panda',
    'クワガタ': 'Stag Beetle', 'サメ': 'Shark', 'カメレオン': 'Chameleon',
    'フラミンゴ': 'Flamingo', 'ペンギン': 'Penguin', 'ハリネズミ': 'Hedgehog',
    'カンガルー': 'Kangaroo', 'マンモス': 'Mammoth', 'プテラノドン': 'Pteranodon',
    'トリケラトプス': 'Triceratops', 'ダイオウイカ': 'Giant Squid', 'カマキリ': 'Praying Mantis',
    '蝶': 'Butterfly', '蜘蛛': 'Spider', 'サソリ': 'Scorpion', 'コブラ': 'Cobra',
    '蛇': 'Snake', 'ワニ': 'Crocodile', 'カバ': 'Hippo', 'サイ': 'Rhino',
    'キリン': 'Giraffe', 'ゾウ': 'Elephant', '白鳥': 'Swan', '孔雀': 'Peacock',
    'カラス': 'Crow', '鶴': 'Crane', '亀': 'Turtle', '金魚': 'Goldfish',
    '鯉': 'Koi Carp', '伊勢海老': 'Spiny Lobster', 'ヤドカリ': 'Hermit Crab',
    'クラゲ': 'Jellyfish', 'タツノオトシゴ': 'Seahorse', 'ウサギ': 'Rabbit',
    'リス': 'Squirrel', 'キツネ': 'Fox', 'タヌキ': 'Tanuki', 'イノシシ': 'Wild Boar',
    'シカ': 'Deer', 'ヒツジ': 'Sheep', 'ヤギ': 'Goat', 'アルパカ': 'Alpaca',
    'ナマケモノ': 'Sloth', 'コアラ': 'Koala', 'ラッコ': 'Sea Otter',
    'アザラシ': 'Seal', 'シャチ': 'Orca', 'クジラ': 'Whale', 'イルカ': 'Dolphin',
    'マンボウ': 'Ocean Sunfish', 'アンコウ': 'Anglerfish', 'ハシビロコウ': 'Shoebill',
    'エリマキトカゲ': 'Frilled Lizard', 'ウーパールーパー': 'Axolotl',
    'モモンガ': 'Flying Squirrel', 'カピバラ': 'Capybara', '馬': 'Horse',
    '熊': 'Bear', '蛙': 'Frog', 'カエル': 'Frog',
    '侍': 'Samurai', '忍者': 'Ninja', '将軍': 'Shogun', '力士': 'Sumo Wrestler',
    '歌舞伎役者': 'Kabuki Actor', '魔法使い': 'Wizard', '海賊': 'Pirate',
    '騎士': 'Knight', '宇宙飛行士': 'Astronaut', '探偵': 'Detective',
    '怪盗': 'Phantom Thief', 'リーゼントの先輩': 'Pompadour Delinquent',
    'マッチョ': 'Bodybuilder', 'バレリーナ': 'Ballerina', '指揮者': 'Maestro',
    'ロックギタリスト': 'Rock Guitarist', 'スケーター': 'Skater', 'ボクサー': 'Boxer',
    '魔女': 'Witch', 'サンタクロース': 'Santa Claus', '宇宙人': 'Alien', '幽霊': 'Ghost',
    'エビフライ': 'Fried Shrimp', '盆栽': 'Bonsai Tree', '富士山': 'Mount Fuji',
    'モアイ像': 'Moai Statue', '自由の女神': 'Statue of Liberty',
    '東京タワー': 'Tokyo Tower', '蒸気機関車': 'Steam Locomotive', '帆船': 'Sailing Ship',
    '戦闘機': 'Fighter Jet', 'UFO': 'UFO', 'ロボット': 'Giant Robot',
    '宝箱': 'Treasure Chest', '王冠': 'Royal Crown', '日本刀': 'Katana',
    'バイオリン': 'Violin', 'グランドピアノ': 'Grand Piano',
    'ソフトクリーム': 'Soft Serve Ice Cream', 'クロワッサン': 'Croissant',
    'たこ焼き': 'Takoyaki', 'ラーメン': 'Bowl of Ramen', '焚き火': 'Campfire',
    '竜巻': 'Tornado', '稲妻': 'Lightning Bolt', '流れ星': 'Shooting Star',
    '打ち上げ花火': 'Fireworks', '砂時計': 'Hourglass', 'ランタン': 'Lantern',
    '蓄音機': 'Gramophone', '埴輪': 'Haniwa Clay Figure', '土偶': 'Dogu Figurine'
  };

  const SYNONYM_GROUPS = [
    ['龍', '竜', 'りゅう', 'リュウ', 'ドラゴン', 'dragon', '龍神', 'りゅうじん'],
    ['鳳凰', 'ほうおう', 'ホウオウ', 'フェニックス', '不死鳥', 'ふしちょう', '火の鳥', 'ひのとり', 'phoenix'],
    ['ペガサス', 'ぺがさす', '天馬', 'てんま', 'pegasus'],
    ['九尾の狐', 'きゅうびのきつね', '九尾', 'きゅうび', '妖狐', 'ようこ', 'キツネ', 'きつね', '狐', 'fox', 'ninetails'],
    ['麒麟', 'きりん', 'キリン', 'qilin', 'kirin', 'giraffe'],
    ['ユニコーン', 'ゆにこーん', '一角獣', 'いっかくじゅう', 'unicorn'],
    ['グリフォン', 'ぐりふぉん', 'グリフィン', 'griffin', 'gryphon'],
    ['ケルベロス', 'けるべろす', 'cerberus'],
    ['死神', 'しにがみ', 'シニガミ', 'グリムリーパー', 'grimreaper', 'reaper'],
    ['魔王', 'まおう', 'マオウ', '大魔王', 'だいまおう', 'darklord', 'demonking'],
    ['風神', 'ふうじん', 'フウジン', 'windgod'],
    ['雷神', 'らいじん', 'ライジン', '雷様', 'かみなりさま', 'thundergod'],
    ['クラーケン', 'くらーけん', 'kraken'],
    ['リヴァイアサン', 'りゔぁいあさん', 'リバイアサン', 'りばいあさん', 'leviathan'],
    ['天狗', 'てんぐ', 'テング', '大天狗', 'tengu'],
    ['河童', 'かっぱ', 'カッパ', 'kappa'],
    ['鬼', 'おに', 'オニ', '赤鬼', '青鬼', 'oni', 'demon', 'ogre'],
    ['仙人', 'せんにん', 'センニン', 'hermit', 'sage'],

    ['梟', 'ふくろう', 'フクロウ', 'owl', 'ミミズク', 'みみずく'],
    ['鷲', 'わし', 'ワシ', '鷹', 'たか', 'タカ', 'eagle', 'hawk'],
    ['豹', 'ひょう', 'ヒョウ', '黒豹', 'くろひょう', 'チーター', 'ジャガー', 'leopard', 'panther'],
    ['虎', 'とら', 'トラ', 'タイガー', 'tiger'],
    ['チワワ', 'ちわわ', '犬', 'いぬ', 'イヌ', 'わんこ', '柴犬', 'しばいぬ', 'しばけん', '子犬', 'dog', 'chihuahua', 'shiba', 'shibainu'],
    ['ゴリラ', 'ごりら', 'gorilla'],
    ['カブトムシ', 'かぶとむし', '甲虫', 'かぶと', 'beetle'],
    ['クワガタ', 'くわがた', 'くわがたむし', 'クワガタムシ', 'stagbeetle'],
    ['ティラノサウルス', 'てぃらのさうるす', 'ティラノ', '恐竜', 'きょうりゅう', 't-rex', 'trex', 'dinosaur'],
    ['招き猫', 'まねきねこ', 'マネキネコ', '猫', 'ねこ', 'ネコ', '黒猫', 'くろねこ', 'クロネコ', '子猫', 'cat', 'blackcat', 'luckycat'],
    ['タコ', 'たこ', '蛸', 'メンダコ', 'octopus'],
    ['ダイオウイカ', 'だいおういか', '大王烏賊', 'イカ', 'いか', '烏賊', 'squid', 'giantsquid'],
    ['狼', 'おおかみ', 'オオカミ', 'ウルフ', '遠吠え', 'wolf'],
    ['ライオン', 'らいおん', '獅子', 'しし', '百獣の王', 'lion'],
    ['パンダ', 'ぱんだ', 'ジャイアントパンダ', 'panda'],
    ['サメ', 'さめ', '鮫', 'シャーク', 'ホオジロザメ', 'shark'],
    ['カメレオン', 'かめれおん', 'chameleon'],
    ['フラミンゴ', 'ふらみんご', 'flamingo'],
    ['ペンギン', 'ぺんぎん', '皇帝ペンギン', 'penguin'],
    ['ハリネズミ', 'はりねずみ', '針鼠', 'モグラ', 'hedgehog'],
    ['カンガルー', 'かんがるー', 'ワラビー', 'kangaroo'],
    ['マンモス', 'まんもす', 'ゾウ', 'ぞう', '象', 'elephant', 'mammoth'],
    ['プテラノドン', 'ぷてらのどん', '翼竜', 'よくりゅう', 'pteranodon', 'pterosaur'],
    ['トリケラトプス', 'とりけらとぷす', 'triceratops'],
    ['カマキリ', 'かまきり', '蟷螂', 'mantis'],
    ['蝶', 'ちょう', 'チョウ', 'ちょうちょ', '蝶々', 'アゲハチョウ', 'butterfly'],
    ['蜘蛛', 'くも', 'クモ', 'スパイダー', 'タランチュラ', 'spider'],
    ['サソリ', 'さそり', '蠍', 'スコーピオン', 'scorpion'],
    ['コブラ', 'こぶら', 'ヘビ', 'へび', '蛇', '大蛇', 'snake', 'cobra', 'viper'],
    ['ワニ', 'わに', '鰐', 'クロコダイル', 'アリゲーター', 'crocodile', 'alligator'],
    ['カバ', 'かば', '河馬', 'hippo', 'hippopotamus'],
    ['サイ', 'さい', '犀', 'rhino', 'rhinoceros'],
    ['白鳥', 'はくちょう', 'ハクチョウ', 'スワン', 'swan'],
    ['孔雀', 'くじゃく', 'クジャク', 'peacock'],
    ['カラス', 'からす', '烏', '八咫烏', 'やたがらす', 'crow', 'raven'],
    ['鶴', 'つる', 'ツル', '丹頂鶴', 'crane'],
    ['亀', 'かめ', 'カメ', 'ウミガメ', 'うみがめ', 'リクガメ', 'turtle', 'tortoise'],
    ['金魚', 'きんぎょ', 'キンギョ', '出目金', 'でめきん', 'goldfish'],
    ['鯉', 'こい', 'コイ', '錦鯉', 'にしきごい', '滝登り', 'koi', 'carp'],
    ['伊勢海老', 'いせえび', 'イセエビ', 'エビ', 'えび', '海老', 'ロブスター', 'エビフライ', 'えびふらい', '海老フライ', 'shrimp', 'lobster'],
    ['ヤドカリ', 'やどかり', '宿借', 'カニ', 'かに', '蟹', 'hermitcrab', 'crab'],
    ['クラゲ', 'くらげ', '海月', '水母', 'ジェリーフィッシュ', 'jellyfish'],
    ['タツノオトシゴ', 'たつの落とし子', 'たつのおとしご', '竜の落とし子', 'seahorse'],
    ['ウサギ', 'うさぎ', '兎', '野兎', 'バニー', 'rabbit', 'bunny', 'hare'],
    ['リス', 'りす', '栗鼠', 'シマリス', 'squirrel'],
    ['タヌキ', 'たぬき', '狸', '信楽焼', 'tanuki', 'raccoon'],
    ['イノシシ', 'いのしし', '猪', 'ウリ坊', 'うりぼう', 'boar', 'wildboar'],
    ['シカ', 'しか', '鹿', 'トナカイ', 'となかい', '牡鹿', 'deer', 'stag', 'reindeer'],
    ['ヒツジ', 'ひつじ', '羊', '子羊', 'sheep', 'ram'],
    ['ヤギ', 'やぎ', '山羊', '黒ヤギ', 'goat'],
    ['アルパカ', 'あるぱか', 'ラマ', 'alpaca', 'llama'],
    ['ナマケモノ', 'なまけもの', '樹懶', 'sloth'],
    ['コアラ', 'こあら', '子守熊', 'koala'],
    ['ラッコ', 'らっこ', '海獺', 'カワウソ', 'かわうそ', 'otter', 'seaotter'],
    ['アザラシ', 'あざらし', '海豹', 'アシカ', 'あしか', 'オットセイ', 'セイウチ', 'seal', 'sealion'],
    ['シャチ', 'しゃち', '鯱', 'オルカ', 'orca', 'killerwhale'],
    ['クジラ', 'くじら', '鯨', 'シロナガスクジラ', 'マッコウクジラ', 'whale'],
    ['イルカ', 'いるか', '海豚', 'ドルフィン', 'dolphin'],
    ['マンボウ', 'まんぼう', '翻車魚', 'sunfish'],
    ['アンコウ', 'あんこう', '鮟鱇', 'チョウチンアンコウ', 'anglerfish'],
    ['ハシビロコウ', 'はしびろこう', '嘴広鸛', 'shoebill'],
    ['エリマキトカゲ', 'えりまきとかげ', 'トカゲ', 'とかげ', '蜥蜴', 'lizard', 'frilledlizard'],
    ['ウーパールーパー', 'うーぱーるーぱー', 'メキシコサラマンダー', 'アホロートル', 'axolotl'],
    ['モモンガ', 'ももんが', 'ムササビ', 'むささび', 'flyingsquirrel'],
    ['カピバラ', 'かぴばら', 'capybara'],
    ['馬', 'うま', 'ウマ', '駿馬', 'サラブレッド', 'horse', 'stallion'],
    ['熊', 'くま', 'クマ', 'ヒグマ', 'グリズリー', 'シロクマ', 'bear'],
    ['蛙', 'かえる', 'カエル', 'ガマガエル', 'frog', 'toad'],

    ['侍', 'さむらい', 'サムライ', '武士', 'ぶし', '剣士', 'けんし', '浪人', 'samurai'],
    ['忍者', 'にんじゃ', 'ニンジャ', 'しのび', '忍び', 'くノ一', 'ninja', 'shinobi'],
    ['将軍', 'しょうぐん', 'ショウグン', '殿様', 'とのさま', '武将', 'ぶしょう', '大名', 'shogun'],
    ['力士', 'りきし', 'お相撲さん', 'おすもうさん', '相撲取り', 'すもうとり', '相撲', 'すもう', '横綱', 'sumo'],
    ['歌舞伎役者', 'かぶきやくしゃ', '歌舞伎', 'かぶき', 'カブキ', 'kabuki'],
    ['魔法使い', 'まほうつかい', '魔導士', 'まどうし', '魔女', 'まじょ', 'マジョ', 'ウィザード', 'ウィッチ', 'wizard', 'witch', 'mage'],
    ['海賊', 'かいぞく', 'カイゾク', 'パイレーツ', '船長', 'pirate', 'pirates'],
    ['騎士', 'きし', 'キシ', 'ナイト', '聖騎士', 'パラディン', 'knight', 'paladin'],
    ['宇宙飛行士', 'うちゅうひこうし', 'アストロノーツ', '宇宙服', 'astronaut', 'spaceman'],
    ['探偵', 'たんてい', 'タンテイ', '名探偵', 'シャーロックホームズ', 'detective', 'sherlock'],
    ['怪盗', 'かいとう', 'カイトウ', '大泥棒', 'ファントムシーフ', 'phantomthief', 'thief'],
    ['リーゼントの先輩', 'りーぜんとのせんぱい', 'リーゼント', 'りーぜんと', 'ヤンキー', 'やんきー', '番長', 'ばんちょう', '不良', 'ツッパリ', 'pompadour'],
    ['マッチョ', 'まっちょ', 'ボディビルダー', 'ぼでぃびるだー', '筋肉', 'きんにく', 'ムキムキ', 'bodybuilder', 'macho', 'muscle'],
    ['バレリーナ', 'ばれりーな', 'バレエ', 'ばれえ', 'ダンサー', 'ballerina', 'ballet'],
    ['指揮者', 'しきしゃ', 'シキシャ', 'マエストロ', 'コンダクター', 'conductor', 'maestro'],
    ['ロックギタリスト', 'ろっくぎたりすと', 'ギタリスト', 'ぎたりすと', 'ギター', 'エレキギター', 'ロッカー', 'guitarist', 'rockstar'],
    ['スケーター', 'すけーたー', 'フィギュアスケート', 'スケート選手', 'スケボー', 'スケートボード', 'skater'],
    ['ボクサー', 'ぼくさー', 'ボクシング', 'ぼくしんぐ', '格闘家', 'boxer', 'boxing'],
    ['サンタクロース', 'さんたくろーす', 'サンタ', 'さんた', 'サンタさん', 'santa', 'santaclaus'],
    ['宇宙人', 'うちゅうじん', 'エイリアン', 'グレイ', 'alien'],
    ['幽霊', 'ゆうれい', 'おばけ', 'お化け', 'オバケ', 'ゴースト', 'ghost'],

    ['盆栽', 'ぼんさい', 'ボンサイ', '松', 'まつ', '松の木', '木', 'bonsai'],
    ['富士山', 'ふじさん', 'フジサン', '山', 'やま', '霊峰富士', '赤富士', 'mtfuji', 'fuji', 'mountain'],
    ['モアイ像', 'もあいぞう', 'モアイ', 'もあい', 'moai'],
    ['自由の女神', 'じゆうのめがみ', '女神像', 'めがみぞう', '女神', 'めがみ', 'statueofliberty', 'liberty'],
    ['東京タワー', 'とうきょうたわー', 'タワー', 'たわー', '電波塔', 'エッフェル塔', 'tokyotower', 'tower'],
    ['蒸気機関車', 'じょうききかんしゃ', '機関車', 'きかんしゃ', '汽車', 'きしゃ', '電車', 'SL', 'えすえる', 'locomotive', 'train'],
    ['帆船', 'はんせん', 'ハンセン', '船', 'ふね', '海賊船', 'ヨット', 'ship', 'sailingship', 'boat'],
    ['戦闘機', 'せんとうき', 'セントウキ', '飛行機', 'ひこうき', 'ジェット機', 'fighterjet', 'jet', 'airplane'],
    ['UFO', 'ゆーふぉー', 'ユーフォー', '未確認飛行物体', '空飛ぶ円盤', 'ufo'],
    ['ロボット', 'ろぼっと', 'ロボ', 'ろぼ', '巨大ロボ', 'メカ', 'robot', 'mecha'],
    ['宝箱', 'たからばこ', 'タカラバコ', 'ミミック', 'treasurechest', 'chest', 'treasure'],
    ['王冠', 'おうかん', 'オウカン', 'クラウン', 'ティアラ', 'crown'],
    ['日本刀', 'にほんとう', '刀', 'かたな', 'カタナ', '剣', 'けん', 'つるぎ', 'katana', 'sword'],
    ['バイオリン', 'ばいおりん', 'ヴァイオリン', 'ゔぁいおりん', 'チェロ', 'violin', 'fiddle'],
    ['グランドピアノ', 'ぐらんどぴあの', 'ピアノ', 'ぴあの', 'piano', 'grandpiano'],
    ['ソフトクリーム', 'そふとくりーむ', 'アイスクリーム', 'あいすくりーむ', 'アイス', 'あいす', 'icecream', 'softserve'],
    ['クロワッサン', 'くろわっさん', 'パン', '三日月パン', 'croissant'],
    ['たこ焼き', 'たこやき', 'タコヤキ', 'タコ焼き', 'takoyaki'],
    ['ラーメン', 'らーめん', '中華そば', 'らあめん', 'どんぶり', 'ramen', 'noodles'],
    ['焚き火', 'たきび', 'タキビ', 'キャンプファイヤー', '炎', 'ほのお', '火', 'campfire', 'bonfire', 'fire'],
    ['竜巻', 'たつまき', 'タツマキ', 'トルネード', 'サイクロン', 'tornado', 'twister'],
    ['稲妻', 'いなずま', 'イナズマ', 'いなづま', '雷', 'かみなり', 'カミナリ', 'サンダー', '落雷', 'lightning', 'thunder'],
    ['流れ星', 'ながれぼし', 'ナガレボシ', '流星', 'りゅうせい', '彗星', 'ほうき星', '星', 'shootingstar', 'meteor'],
    ['打ち上げ花火', 'うちあげはなび', '花火', 'はなび', 'ハナビ', 'fireworks'],
    ['砂時計', 'すなどけい', 'スナドケイ', 'hourglass'],
    ['ランタン', 'らんたん', 'ランプ', 'らんぷ', 'カンテラ', '提灯', 'ちょうちん', 'lantern', 'lamp'],
    ['蓄音機', 'ちくおんき', 'チクオンキ', 'レコードプレーヤー', 'レコード', 'gramophone', 'phonograph'],
    ['埴輪', 'はにわ', 'ハニワ', 'haniwa'],
    ['土偶', 'どぐう', 'ドグウ', '遮光器土偶', 'dogu']
  ];

  /**
   * Formats the museum brass plaque caption concisely in Japanese.
   */
  function formatPlaqueText(rawTitle) {
    const cleanTitle = (rawTitle || '').trim() || '龍';
    return `「見えたんよ、${cleanTitle}が。」`;
  }

  /**
   * Formats countdown seconds as M:SS (e.g. 300 -> "5:00", 65 -> "1:05", 9 -> "0:09").
   */
  function formatTimerDisplay(totalSeconds) {
    const safe = Math.max(0, Math.floor(Number(totalSeconds) || 0));
    const mins = Math.floor(safe / 60);
    const secs = safe % 60;
    return `${mins}:${secs < 10 ? '0' : ''}${secs}`;
  }

  function createSeededRandom(seed) {
    let a = (seed ^ 0x9e3779b9) >>> 0;
    a = Math.imul(a ^ (a >>> 16), 0x85ebca6b) >>> 0;
    a = Math.imul(a ^ (a >>> 13), 0xc2b2ae35) >>> 0;
    a = (a ^ (a >>> 16)) >>> 0;
    return function () {
      let t = (a += 0x6d2b79f5);
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function generateRandomSeed() {
    if (typeof window !== 'undefined' && window.crypto && window.crypto.getRandomValues) {
      const buf = new Uint32Array(1);
      window.crypto.getRandomValues(buf);
      return 100000 + (buf[0] % 900000);
    }
    return Math.floor(100000 + Math.random() * 900000);
  }

  /**
   * Deterministic daily ink seed ("今日の一墨") shared by all players on the same calendar day.
   */
  function getDailyInkInfo(dateInput) {
    const d = dateInput instanceof Date ? dateInput : new Date();
    const y = d.getFullYear();
    const m = d.getMonth() + 1;
    const day = d.getDate();
    const dateKey = `${y}-${m < 10 ? '0' : ''}${m}-${day < 10 ? '0' : ''}${day}`;
    const displayDate = `${m}/${day}`;
    const numericKey = y * 10000 + m * 100 + day;
    const rand = createSeededRandom(numericKey ^ 0x51a7c0de);
    const seed = 100000 + Math.floor(rand() * 900000);
    return { seed, dateKey, displayDate };
  }

  /**
   * Normalizes physical slam/swipe parameters (power: 0=繊細, 1=標準, 2=豪快; dir: 0=無指向, 1=右, 2=左, 3=上, 4=下).
   */
  function normalizeSplatOpts(opts) {
    if (!opts || typeof opts !== 'object') {
      return { power: 1, dir: 0 };
    }
    const rawPower = Number(opts.power);
    const power = Number.isFinite(rawPower) ? Math.max(0, Math.min(2, Math.round(rawPower))) : 1;
    const rawDir = Number(opts.dir);
    const dir = Number.isFinite(rawDir) ? Math.max(0, Math.min(4, Math.round(rawDir))) : 0;
    return { power, dir };
  }

  function parseSplatOptsParam(paramStr) {
    if (!paramStr || typeof paramStr !== 'string') return { power: 1, dir: 0 };
    const m = /^p([0-2])d([0-4])$/.exec(paramStr.trim());
    if (!m) return { power: 1, dir: 0 };
    return { power: Number(m[1]), dir: Number(m[2]) };
  }

  function formatSplatOptsParam(opts) {
    const norm = normalizeSplatOpts(opts);
    if (norm.power === 1 && norm.dir === 0) return '';
    return `p${norm.power}d${norm.dir}`;
  }

  /**
   * Evaluates the artwork's mitate craftsmanship — celebrating minimal-stroke magic
   * ("最小限の描き足しで別物に見せる") while warmly honoring detailed drawings too.
   */
  function evaluateMitateStyle(strokes) {
    const list = Array.isArray(strokes) ? strokes : [];
    const activeStrokes = list.filter((st) => st && st.tool !== 'eraser' && st.points && st.points.length > 0);
    const strokeCount = activeStrokes.length;

    let totalLength = 0;
    let usedGold = false;
    for (const st of activeStrokes) {
      if (st.tool === 'gold') usedGold = true;
      const pts = st.points;
      if (pts.length === 1) {
        totalLength += (st.size || 13) * 0.8;
      } else {
        for (let i = 1; i < pts.length; i++) {
          totalLength += Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y);
        }
      }
    }

    if (strokeCount === 0) {
      return {
        strokeCount: 0,
        totalLength: 0,
        inkRespectScore: 100,
        rankTitle: '無筆の境地',
        rankSub: '墨そのものを愛でる',
        tier: 'zen',
        usedGold: false
      };
    }

    // Score gently reflects how much of the original splatter was preserved without harsh penalties
    const strokePenalty = Math.max(0, strokeCount - 2) * 2.4;
    const lengthPenalty = Math.max(0, (totalLength - 420) / 140);
    const inkRespectScore = Math.max(35, Math.min(100, Math.round(100 - strokePenalty - lengthPenalty)));

    let rankTitle = '細密描き込み';
    let rankSub = '墨と筆致が響き合う力作';
    let tier = 'crafted';

    if (strokeCount <= 3 && totalLength <= 1100) {
      rankTitle = 'ひと筆見立て';
      rankSub = '閃きの線で息を吹き込む';
      tier = 'master';
    } else if (strokeCount <= 7 && totalLength <= 2200) {
      rankTitle = '余白見立て';
      rankSub = '墨の勢いと余白を活かす';
      tier = 'adept';
    } else if (strokeCount <= 16) {
      rankTitle = '自在見立て';
      rankSub = '墨の表情を豊かに広げる';
      tier = 'skilled';
    }

    return {
      strokeCount,
      totalLength: Math.round(totalLength),
      inkRespectScore,
      rankTitle,
      rankSub,
      tier,
      usedGold
    };
  }

  /**
   * Formats a quiet museum wall accession caption listing the actual mediums used
   * (e.g. "墨見立 所蔵 · 墨 #314159 · 濃墨・金泥・越前和紙風") without grading stroke count.
   */
  function formatShowcaseMediumLabel(state) {
    const strokes = Array.isArray(state && state.strokes) ? state.strokes : [];
    const mediums = ['墨'];
    const hasSumi = strokes.some((s) => s && s.tool === 'sumi');
    const hasUsuzumi = strokes.some((s) => s && s.tool === 'usuzumi');
    const hasShu = strokes.some((s) => s && s.tool === 'shu');
    const hasGold = strokes.some((s) => s && s.tool === 'gold');
    const hasWhite = strokes.some((s) => s && s.tool === 'white');
    if (state && state.pinkSplashed) mediums.push('紅しぶき');
    if (hasSumi) mediums.push('濃墨');
    if (hasUsuzumi) mediums.push('淡墨');
    if (hasShu) mediums.push('朱墨');
    if (hasGold) mediums.push('金泥');
    if (hasWhite) mediums.push('胡粉白');
    mediums.push('和紙');
    const seedPart = state && state.seed ? `墨番号 #${state.seed}` : '所蔵作品';
    return `墨見立 所蔵 · ${seedPart} · ${mediums.join('・')}`;
  }

  /**
   * Computes a natural timelapse playback duration proportional to actual stroke & segment volume.
   * Prevents 2-stroke works from dragging and 40-stroke works from rushing past.
   */
  function computeTimelapseDurationMs(strokeCount, segmentCount) {
    const sCount = Math.max(0, Number(strokeCount) || 0);
    const segCount = Math.max(0, Number(segmentCount) || 0);
    if (sCount === 0 || segCount === 0) return 0;
    if (sCount <= 3 && segCount <= 45) {
      return Math.round(Math.max(950, Math.min(1550, 720 + segCount * 18)));
    }
    const base = 1150 + sCount * 95 + segCount * 11;
    return Math.round(Math.max(1300, Math.min(5400, base)));
  }

  /**
   * Computes a suspenseful, stroke-readable timelapse duration for Early-Buzz Quiz mode
   * ("何画目でわかった？"), giving players real time (~1s per stroke) to watch and buzz in.
   */
  function computeQuizTimelapseDurationMs(strokeCount) {
    const sCount = Math.max(0, Math.round(Number(strokeCount) || 0));
    if (sCount === 0) return 0;
    if (sCount === 1) return 2400;
    const perStrokeMs = sCount <= 6 ? 1200 : (sCount <= 12 ? 980 : 760);
    return Math.round(Math.max(3600, Math.min(16500, sCount * perStrokeMs)));
  }

  /**
   * Computes celebratory speed-rank labels when a player solves an Early-Buzz timelapse quiz.
   */
  function computeQuizBuzzRank(solvedAtStroke, totalStrokes) {
    const total = Math.max(1, Math.round(Number(totalStrokes) || 1));
    const at = Math.max(1, Math.min(total, Math.round(Number(solvedAtStroke) || total)));
    if (at === 1 && total > 1) {
      return {
        tier: 'god',
        solvedAtStroke: 1,
        totalStrokes: total,
        badge: '神眼！1画目で的中',
        shortLabel: `神眼！1/${total}画目で的中！`
      };
    }
    if (at < total) {
      return {
        tier: 'early',
        solvedAtStroke: at,
        totalStrokes: total,
        badge: `早押し！${at}/${total}画目で正解`,
        shortLabel: `早押し！${at}/${total}画目で的中！`
      };
    }
    return {
      tier: 'solved',
      solvedAtStroke: total,
      totalStrokes: total,
      badge: `見事！全${total}画で正解`,
      shortLabel: `全${total}画で正解！`
    };
  }

  function getStampCharLayout(rawName) {
    const clean = (rawName || '').replace(/\s+/g, '').slice(0, 6);
    if (!clean) return [];
    const chars = Array.from(clean);
    const len = chars.length;

    if (len === 1) {
      return [{ ch: chars[0], cx: 0.5, cy: 0.52, scale: 0.66 }];
    }
    if (len === 2) {
      return [
        { ch: chars[0], cx: 0.5, cy: 0.31, scale: 0.42 },
        { ch: chars[1], cx: 0.5, cy: 0.72, scale: 0.42 }
      ];
    }
    if (len === 3) {
      return [
        { ch: chars[0], cx: 0.70, cy: 0.31, scale: 0.38 },
        { ch: chars[1], cx: 0.70, cy: 0.72, scale: 0.38 },
        { ch: chars[2], cx: 0.30, cy: 0.31, scale: 0.38 },
        { ch: '印', cx: 0.30, cy: 0.72, scale: 0.36 }
      ];
    }
    if (len === 4) {
      return [
        { ch: chars[0], cx: 0.70, cy: 0.31, scale: 0.38 },
        { ch: chars[1], cx: 0.70, cy: 0.72, scale: 0.38 },
        { ch: chars[2], cx: 0.30, cy: 0.31, scale: 0.38 },
        { ch: chars[3], cx: 0.30, cy: 0.72, scale: 0.38 }
      ];
    }
    const rightCol = chars.slice(0, 3);
    const leftCol = chars.slice(3, 6);
    const items = [];
    rightCol.forEach((ch, idx) => {
      items.push({ ch, cx: 0.70, cy: 0.24 + idx * 0.27, scale: 0.28 });
    });
    leftCol.forEach((ch, idx) => {
      items.push({ ch, cx: 0.30, cy: 0.24 + idx * 0.27, scale: 0.28 });
    });
    return items;
  }

  function encodeU12(num) {
    const clamped = Math.max(0, Math.min(4095, Math.round(num)));
    return B64_CHARS[(clamped >> 6) & 63] + B64_CHARS[clamped & 63];
  }

  function decodeU12(str, idx) {
    const c1 = str.charCodeAt(idx);
    const c2 = str.charCodeAt(idx + 1);
    const hi = c1 < 128 ? B64_DECODE_TABLE[c1] : -1;
    const lo = c2 < 128 ? B64_DECODE_TABLE[c2] : -1;
    if (hi < 0 || lo < 0) return 0;
    return (hi << 6) | lo;
  }

  // Obfuscate UTF-8 strings (title / stampText / quizHint) via XOR + Base64URL
  const XOR_KEY = [0x5a, 0xa5, 0x3c, 0xc3, 0x7e, 0xe7, 0x19, 0x91];

  function obfuscateTextToB64Url(str) {
    if (!str) return '';
    const encoder = typeof TextEncoder !== 'undefined' ? new TextEncoder() : null;
    const bytes = encoder
      ? encoder.encode(str)
      : Uint8Array.from(Buffer.from(str, 'utf8'));
    const masked = new Uint8Array(bytes.length);
    for (let i = 0; i < bytes.length; i++) {
      masked[i] = bytes[i] ^ XOR_KEY[i % XOR_KEY.length];
    }
    let out = '';
    for (let i = 0; i < masked.length; i += 3) {
      const b0 = masked[i];
      const b1 = i + 1 < masked.length ? masked[i + 1] : 0;
      const b2 = i + 2 < masked.length ? masked[i + 2] : 0;
      const triplet = (b0 << 16) | (b1 << 8) | b2;
      out += B64_CHARS[(triplet >> 18) & 63];
      out += B64_CHARS[(triplet >> 12) & 63];
      if (i + 1 < masked.length) out += B64_CHARS[(triplet >> 6) & 63];
      if (i + 2 < masked.length) out += B64_CHARS[triplet & 63];
    }
    return out;
  }

  function deobfuscateB64UrlToText(b64) {
    if (!b64) return '';
    const clean = b64.replace(/[^A-Za-z0-9\-_]/g, '');
    const byteLen = Math.floor((clean.length * 3) / 4);
    const bytes = new Uint8Array(byteLen);
    let byteIdx = 0;

    for (let i = 0; i < clean.length; i += 4) {
      const c0 = B64_DECODE_TABLE[clean.charCodeAt(i)] || 0;
      const c1 = i + 1 < clean.length ? (B64_DECODE_TABLE[clean.charCodeAt(i + 1)] || 0) : 0;
      const c2 = i + 2 < clean.length ? (B64_DECODE_TABLE[clean.charCodeAt(i + 2)] || 0) : 0;
      const c3 = i + 3 < clean.length ? (B64_DECODE_TABLE[clean.charCodeAt(i + 3)] || 0) : 0;
      const triplet = (c0 << 18) | (c1 << 12) | (c2 << 6) | c3;
      if (byteIdx < byteLen) bytes[byteIdx++] = (triplet >> 16) & 0xff;
      if (byteIdx < byteLen) bytes[byteIdx++] = (triplet >> 8) & 0xff;
      if (byteIdx < byteLen) bytes[byteIdx++] = triplet & 0xff;
    }

    for (let i = 0; i < bytes.length; i++) {
      bytes[i] = bytes[i] ^ XOR_KEY[i % XOR_KEY.length];
    }

    if (typeof TextDecoder !== 'undefined') {
      return new TextDecoder().decode(bytes);
    }
    return Buffer.from(bytes).toString('utf8');
  }

  const TOOL_CODE_MAP = { sumi: 'S', usuzumi: 'U', shu: 'R', gold: 'G', white: 'W', eraser: 'E' };
  const REV_TOOL_MAP = { S: 'sumi', U: 'usuzumi', R: 'shu', G: 'gold', W: 'white', E: 'eraser' };

  function simplifyStrokePoints(pts, epsilon = 2.0, maxPoints = 44) {
    if (!pts || pts.length <= 3) return pts ? pts.slice() : [];

    const len = pts.length;
    const keep = new Uint8Array(len);
    keep[0] = 1;
    keep[len - 1] = 1;
    if (len >= 2) keep[len - 2] = 1;

    const stack = [[0, len - 1]];
    while (stack.length > 0) {
      const [first, last] = stack.pop();
      if (last - first <= 1) continue;

      let maxDistSq = -1;
      let index = -1;
      const p1 = pts[first];
      const p2 = pts[last];
      const dx = p2.x - p1.x;
      const dy = p2.y - p1.y;
      const magSq = dx * dx + dy * dy;

      for (let i = first + 1; i < last; i++) {
        const p = pts[i];
        let dSq;
        if (magSq < 0.0001) {
          const ex = p.x - p1.x;
          const ey = p.y - p1.y;
          dSq = ex * ex + ey * ey;
        } else {
          const t = Math.max(0, Math.min(1, ((p.x - p1.x) * dx + (p.y - p1.y) * dy) / magSq));
          const projX = p1.x + t * dx;
          const projY = p1.y + t * dy;
          const ex = p.x - projX;
          const ey = p.y - projY;
          dSq = ex * ex + ey * ey;
        }
        if (dSq > maxDistSq) {
          maxDistSq = dSq;
          index = i;
        }
      }

      if (maxDistSq > epsilon * epsilon && index !== -1) {
        keep[index] = 1;
        stack.push([first, index], [index, last]);
      }
    }

    const result = [];
    for (let i = 0; i < len; i++) {
      if (keep[i]) result.push(pts[i]);
    }

    if (result.length > maxPoints) {
      const decimated = [result[0]];
      const step = (result.length - 2) / (maxPoints - 2);
      for (let i = 1; i < maxPoints - 2; i++) {
        decimated.push(result[Math.round(i * step)]);
      }
      decimated.push(result[result.length - 2], result[result.length - 1]);
      return decimated;
    }

    return result;
  }

  function encodeWidthRatioChar(pointW, baseSize) {
    const safeSize = Math.max(1, baseSize || 13);
    const ratio = (pointW !== undefined ? pointW : safeSize * 0.85) / safeSize;
    const idx = Math.max(0, Math.min(63, Math.round((ratio - 0.1) * 50)));
    return B64_CHARS[idx];
  }

  function decodeWidthRatioChar(ch, baseSize) {
    const code = ch ? ch.charCodeAt(0) : -1;
    const idx = code >= 0 && code < 128 && B64_DECODE_TABLE[code] !== -1 ? B64_DECODE_TABLE[code] : 37;
    const ratio = 0.1 + idx * 0.02;
    return Math.max(0.5, (baseSize || 13) * ratio);
  }

  const MAX_PAYLOAD_LENGTH = 100000;
  const MAX_DECODED_STROKES = 500;
  const MAX_POINTS_PER_STROKE = 2000;
  const MAX_TITLE_CHARS = 24;
  const MAX_STAMP_CHARS = 6;
  const MAX_HINT_CHARS = 18;
  const MAX_INFLATED_BYTES = 262144; // 256 KB hard ceiling against deflate decompression bombs
  const ALLOWED_TOOLS = new Set(['sumi', 'usuzumi', 'shu', 'gold', 'white', 'eraser']);
  const CONTROL_AND_BIDI_RE = /[\u0000-\u001f\u007f-\u009f\u061c\u200e\u200f\u202a-\u202e\u2066-\u2069]/g;

  function clampBrushSize(rawSize) {
    const num = Number(rawSize);
    if (!Number.isFinite(num) || num <= 0) return 13;
    return Math.max(1, Math.min(80, num));
  }

  function sanitizeSeedParam(rawSeed) {
    const num = Number(rawSeed);
    if (!Number.isFinite(num)) return 0;
    const floored = Math.floor(num);
    if (floored < 1 || floored > 999999) return 0;
    return floored;
  }

  function trimChars(str, maxLen) {
    if (typeof str !== 'string') return '';
    const cleaned = str.replace(CONTROL_AND_BIDI_RE, '').trim();
    return Array.from(cleaned).slice(0, maxLen).join('');
  }

  function isSafeImageDataUrl(value) {
    if (typeof value !== 'string') return false;
    if (value.length > 7 * 1024 * 1024) return false;
    return /^data:image\/(?:png|jpeg|jpg|webp|gif);base64,[A-Za-z0-9+/=]+$/i.test(value);
  }

  /**
   * Compact V2 URL-safe payload encoder with answer obfuscation, RDP stroke simplification,
   * dynamic brush widths, optional splat physics profile, and optional author quiz hint.
   * Format: v2.<obfTitle>.<flags>.<obfStamp>[.<splatCode>.<obfHint>]~<stroke1>.<coords>...
   */
  function encodeQuizPayload(state) {
    const serializedStrokes = [];
    const strokes = state.strokes || [];
    const maxPointsPerStroke = strokes.length > 60 ? 18 : (strokes.length > 35 ? 24 : 38);
    const rdpEpsilon = strokes.length > 60 ? 3.8 : (strokes.length > 35 ? 3.0 : 2.1);

    for (const st of strokes) {
      const pts = st.points;
      if (!pts || pts.length === 0) continue;
      const sampled = simplifyStrokePoints(pts, rdpEpsilon, maxPointsPerStroke);

      let coordStr = '';
      for (const p of sampled) {
        coordStr += encodeU12(p.x) + encodeU12(p.y) + encodeWidthRatioChar(p.w, st.size);
      }
      const tCode = TOOL_CODE_MAP[st.tool] || 'S';
      serializedStrokes.push(`${tCode}${Math.round(st.size)}.${coordStr}`);
    }

    const obfTitle = obfuscateTextToB64Url(state.artworkTitle || '龍');
    const obfStamp = state.signatureMode === 'stamp' ? obfuscateTextToB64Url(state.stampText || '') : '';
    const rotIdx = Math.floor(((state.rotation || 0) % 360) / 90) & 3;
    const flagByte =
      (state.pinkSplashed ? 1 : 0) |
      (rotIdx << 1) |
      ((state.stampStyle === 'hakubun' ? 1 : 0) << 3) |
      ((state.signaturePos === 'left' ? 1 : 0) << 4) |
      32; // Bit 5 indicates 5-char (x, y, w) tuples
    const flagChar = B64_CHARS[flagByte & 63];

    const splatCode = formatSplatOptsParam(state.splatOpts);
    const cleanHint = trimChars(state.quizAuthorHint || '', MAX_HINT_CHARS);
    const obfHint = cleanHint ? obfuscateTextToB64Url(cleanHint) : '';

    let header = `v2.${obfTitle}.${flagChar}.${obfStamp}`;
    if (splatCode || obfHint) {
      header += `.${splatCode}.${obfHint}`;
    }

    return `${header}~${serializedStrokes.join('.')}`;
  }

  /**
   * Decodes V2 compact obfuscated payloads (both extended 6-token and legacy 4-token V2)
   * as well as legacy V1 JSON payloads, enforcing strict size and count bounds.
   */
  function decodeQuizPayload(encodedStr) {
    if (!encodedStr || typeof encodedStr !== 'string' || encodedStr.length > MAX_PAYLOAD_LENGTH) {
      return null;
    }

    if (encodedStr.startsWith('v2.')) {
      try {
        const tildeIdx = encodedStr.indexOf('~');
        const headerPart = tildeIdx >= 0 ? encodedStr.slice(0, tildeIdx) : encodedStr;
        const strokesPart = tildeIdx >= 0 ? encodedStr.slice(tildeIdx + 1) : '';
        const hTokens = headerPart.split('.');
        const title = trimChars(deobfuscateB64UrlToText(hTokens[1] || ''), MAX_TITLE_CHARS) || '龍';
        const flagChar = hTokens[2] || 'A';
        const flagCode = flagChar.charCodeAt(0);
        const flagVal = flagCode < 128 && B64_DECODE_TABLE[flagCode] >= 0 ? B64_DECODE_TABLE[flagCode] : 0;
        const stampText = trimChars(deobfuscateB64UrlToText(hTokens[3] || ''), MAX_STAMP_CHARS);
        const splatOpts = parseSplatOptsParam(hTokens[4] || '');
        const quizAuthorHint = trimChars(deobfuscateB64UrlToText(hTokens[5] || ''), MAX_HINT_CHARS);

        const pink = Boolean(flagVal & 1);
        const rotation = ((flagVal >> 1) & 3) * 90;
        const stampStyle = (flagVal & 8) ? 'hakubun' : 'shubun';
        const signaturePos = (flagVal & 16) ? 'left' : 'right';
        const hasPointWidths = Boolean(flagVal & 32);
        const tupleStep = hasPointWidths ? 5 : 4;

        const decodedStrokes = [];
        if (strokesPart) {
          const sTokens = strokesPart.split('.');
          for (let i = 0; i + 1 < sTokens.length && decodedStrokes.length < MAX_DECODED_STROKES; i += 2) {
            const head = sTokens[i];
            const coords = sTokens[i + 1];
            if (!head || !coords) continue;
            const tool = REV_TOOL_MAP[head[0]] || 'sumi';
            const size = clampBrushSize(head.slice(1));
            const pts = [];
            for (let c = 0; c + tupleStep - 1 < coords.length && pts.length < MAX_POINTS_PER_STROKE; c += tupleStep) {
              const x = Math.min(CANVAS_SIZE, decodeU12(coords, c));
              const y = Math.min(CANVAS_SIZE, decodeU12(coords, c + 2));
              const w = hasPointWidths
                ? decodeWidthRatioChar(coords[c + 4], size)
                : size * 0.85;
              pts.push({ x, y, w });
            }
            if (pts.length > 0) {
              decodedStrokes.push({
                tool,
                size,
                points: pts,
                whiteBefore: 100,
                whiteAfter: 100
              });
            }
          }
        }

        return {
          title,
          pink,
          rotation,
          stampText,
          stampStyle,
          signaturePos,
          splatOpts,
          quizAuthorHint,
          strokes: decodedStrokes
        };
      } catch (_) {
        return null;
      }
    }

    // Legacy V1 JSON Format Fallback
    try {
      const obj = JSON.parse(decodeURIComponent(encodedStr));
      if (!obj || typeof obj !== 'object') return null;

      const decodedStrokes = [];
      const rawStrokes = (typeof obj.s === 'string' ? obj.s : '').split(';').filter(Boolean);

      for (const item of rawStrokes) {
        if (decodedStrokes.length >= MAX_DECODED_STROKES) break;
        const [head, coords] = item.split(':');
        if (!head || !coords) continue;
        const tool = REV_TOOL_MAP[head[0]] || 'sumi';
        const size = clampBrushSize(head.slice(1));
        const pts = [];
        for (let i = 0; i + 3 < coords.length && pts.length < MAX_POINTS_PER_STROKE; i += 4) {
          const x = Math.min(CANVAS_SIZE, decodeU12(coords, i));
          const y = Math.min(CANVAS_SIZE, decodeU12(coords, i + 2));
          pts.push({ x, y, w: size * 0.85 });
        }
        if (pts.length > 0) {
          decodedStrokes.push({
            tool,
            size,
            points: pts,
            whiteBefore: 100,
            whiteAfter: 100
          });
        }
      }

      const rawRot = Number(obj.r);
      const safeRotation = [0, 90, 180, 270].includes(rawRot) ? rawRot : 0;

      return {
        title: trimChars(typeof obj.t === 'string' ? obj.t : '', MAX_TITLE_CHARS) || '龍',
        pink: Boolean(obj.p),
        rotation: safeRotation,
        stampText: trimChars(typeof obj.g === 'string' ? obj.g : '', MAX_STAMP_CHARS),
        stampStyle: obj.y === 'hakubun' ? 'hakubun' : 'shubun',
        signaturePos: obj.o === 'left' ? 'left' : 'right',
        splatOpts: { power: 1, dir: 0 },
        quizAuthorHint: '',
        strokes: decodedStrokes
      };
    } catch (_) {
      return null;
    }
  }

  // ==================== V3 Compact Binary Delta + Deflate-Raw Quiz URL Codec ====================
  const TOOL_INDEX_LIST = ['sumi', 'usuzumi', 'shu', 'gold', 'white', 'eraser'];

  function bytesToBase64Url(bytes) {
    let out = '';
    for (let i = 0; i < bytes.length; i += 3) {
      const b0 = bytes[i];
      const b1 = i + 1 < bytes.length ? bytes[i + 1] : 0;
      const b2 = i + 2 < bytes.length ? bytes[i + 2] : 0;
      const triplet = (b0 << 16) | (b1 << 8) | b2;
      out += B64_CHARS[(triplet >> 18) & 63];
      out += B64_CHARS[(triplet >> 12) & 63];
      if (i + 1 < bytes.length) out += B64_CHARS[(triplet >> 6) & 63];
      if (i + 2 < bytes.length) out += B64_CHARS[triplet & 63];
    }
    return out;
  }

  function base64UrlToBytes(b64Str) {
    if (!b64Str || typeof b64Str !== 'string') return null;
    const len = b64Str.length;
    const rem = len % 4;
    if (rem === 1) return null;
    const byteLen = Math.floor((len * 3) / 4);
    const bytes = new Uint8Array(byteLen);
    let bi = 0;
    for (let i = 0; i < len; i += 4) {
      const v0 = b64Str.charCodeAt(i) < 128 ? B64_DECODE_TABLE[b64Str.charCodeAt(i)] : -1;
      const v1 = i + 1 < len && b64Str.charCodeAt(i + 1) < 128 ? B64_DECODE_TABLE[b64Str.charCodeAt(i + 1)] : -1;
      const v2 = i + 2 < len && b64Str.charCodeAt(i + 2) < 128 ? B64_DECODE_TABLE[b64Str.charCodeAt(i + 2)] : 0;
      const v3 = i + 3 < len && b64Str.charCodeAt(i + 3) < 128 ? B64_DECODE_TABLE[b64Str.charCodeAt(i + 3)] : 0;
      if (v0 < 0 || v1 < 0 || v2 < 0 || v3 < 0) return null;
      const triplet = (v0 << 18) | (v1 << 12) | (v2 << 6) | v3;
      if (bi < byteLen) bytes[bi++] = (triplet >> 16) & 0xff;
      if (bi < byteLen) bytes[bi++] = (triplet >> 8) & 0xff;
      if (bi < byteLen) bytes[bi++] = triplet & 0xff;
    }
    return bytes;
  }

  function encodeUtf8Bytes(str) {
    if (!str) return new Uint8Array(0);
    if (typeof TextEncoder !== 'undefined') return new TextEncoder().encode(str);
    return Uint8Array.from(Buffer.from(str, 'utf8'));
  }

  function decodeUtf8Bytes(bytes) {
    if (!bytes || bytes.length === 0) return '';
    if (typeof TextDecoder !== 'undefined') return new TextDecoder().decode(bytes);
    return Buffer.from(bytes).toString('utf8');
  }

  function writeVarint(arr, val) {
    let v = val >>> 0;
    while (v >= 0x80) {
      arr.push((v & 0x7f) | 0x80);
      v >>>= 7;
    }
    arr.push(v & 0x7f);
  }

  function writeZigzagVarint(arr, signedVal) {
    const n = Math.round(signedVal);
    const zz = (n << 1) ^ (n >> 31);
    writeVarint(arr, zz >>> 0);
  }

  function readVarint(bytes, cursor) {
    let shift = 0;
    let result = 0;
    while (cursor.i < bytes.length && shift <= 28) {
      const b = bytes[cursor.i++];
      result |= (b & 0x7f) << shift;
      if ((b & 0x80) === 0) return result >>> 0;
      shift += 7;
    }
    return 0;
  }

  function readZigzagVarint(bytes, cursor) {
    const zz = readVarint(bytes, cursor);
    return (zz >>> 1) ^ -(zz & 1);
  }

  function packQuizStateToBinary(state) {
    const out = [];
    const strokes = state.strokes || [];
    const maxPointsPerStroke = strokes.length > 60 ? 22 : (strokes.length > 35 ? 30 : 42);
    const rdpEpsilon = strokes.length > 60 ? 3.2 : (strokes.length > 35 ? 2.5 : 1.7);

    const rotIdx = Math.floor(((state.rotation || 0) % 360) / 90) & 3;
    const opts = normalizeSplatOpts(state.splatOpts);
    const flagByte =
      (state.pinkSplashed ? 1 : 0) |
      (rotIdx << 1) |
      ((state.stampStyle === 'hakubun' ? 1 : 0) << 3) |
      ((state.signaturePos === 'left' ? 1 : 0) << 4);
    const splatByte = ((opts.power & 3) << 3) | (opts.dir & 7);

    out.push(flagByte, splatByte);

    const pushString = (text) => {
      const raw = encodeUtf8Bytes(text);
      writeVarint(out, raw.length);
      for (let i = 0; i < raw.length; i++) {
        out.push(raw[i] ^ XOR_KEY[i % XOR_KEY.length]);
      }
    };

    pushString(trimChars(state.artworkTitle || '龍', MAX_TITLE_CHARS) || '龍');
    pushString(state.signatureMode === 'stamp' ? trimChars(state.stampText || '', MAX_STAMP_CHARS) : '');
    pushString(trimChars(state.quizAuthorHint || '', MAX_HINT_CHARS));

    const validStrokes = strokes.filter((s) => s && s.points && s.points.length > 0).slice(0, MAX_DECODED_STROKES);
    writeVarint(out, validStrokes.length);

    for (const st of validStrokes) {
      const sampled = simplifyStrokePoints(st.points, rdpEpsilon, maxPointsPerStroke);
      const tIdx = Math.max(0, TOOL_INDEX_LIST.indexOf(st.tool || 'sumi'));
      const sizeInt = Math.max(1, Math.min(80, Math.round(st.size || 13)));

      // Check if stroke uses steady width (matches sizeInt within tolerance) to save ~33% point bytes
      const hasVarWidth = sampled.some((p) => p.w !== undefined && Math.abs(p.w - sizeInt) > 1.2);
      out.push((tIdx & 7) | (hasVarWidth ? 8 : 0));
      out.push(sizeInt);
      writeVarint(out, sampled.length);

      let prevX = 0;
      let prevY = 0;
      for (let idx = 0; idx < sampled.length; idx++) {
        const px = Math.max(0, Math.min(CANVAS_SIZE, Math.round(sampled[idx].x)));
        const py = Math.max(0, Math.min(CANVAS_SIZE, Math.round(sampled[idx].y)));
        if (idx === 0) {
          writeVarint(out, px);
          writeVarint(out, py);
        } else {
          writeZigzagVarint(out, px - prevX);
          writeZigzagVarint(out, py - prevY);
        }
        if (hasVarWidth) {
          const wVal = Math.max(1, Math.min(255, Math.round((sampled[idx].w !== undefined ? sampled[idx].w : sizeInt) * 2)));
          out.push(wVal);
        }
        prevX = px;
        prevY = py;
      }
    }

    return new Uint8Array(out);
  }

  function unpackQuizBinaryToState(bytes) {
    if (!bytes || bytes.length < 5) return null;
    const cursor = { i: 0 };
    const flagByte = bytes[cursor.i++];
    const splatByte = bytes[cursor.i++];

    const readString = (maxChars) => {
      const len = readVarint(bytes, cursor);
      if (len > 512 || cursor.i + len > bytes.length) return '';
      const slice = new Uint8Array(len);
      for (let j = 0; j < len; j++) {
        slice[j] = bytes[cursor.i++] ^ XOR_KEY[j % XOR_KEY.length];
      }
      return trimChars(decodeUtf8Bytes(slice), maxChars);
    };

    const title = readString(MAX_TITLE_CHARS) || '龍';
    const stampText = readString(MAX_STAMP_CHARS);
    const quizAuthorHint = readString(MAX_HINT_CHARS);

    const pink = Boolean(flagByte & 1);
    const rotation = ((flagByte >> 1) & 3) * 90;
    const stampStyle = (flagByte & 8) ? 'hakubun' : 'shubun';
    const signaturePos = (flagByte & 16) ? 'left' : 'right';
    const splatOpts = normalizeSplatOpts({
      power: (splatByte >> 3) & 3,
      dir: splatByte & 7
    });

    const strokeCount = Math.min(MAX_DECODED_STROKES, readVarint(bytes, cursor));
    const decodedStrokes = [];

    for (let s = 0; s < strokeCount && cursor.i < bytes.length; s++) {
      const meta = bytes[cursor.i++];
      const tool = TOOL_INDEX_LIST[meta & 7] || 'sumi';
      const hasVarWidth = Boolean(meta & 8);
      const size = clampBrushSize(bytes[cursor.i++]);
      const ptCount = Math.min(MAX_POINTS_PER_STROKE, readVarint(bytes, cursor));

      const pts = [];
      let prevX = 0;
      let prevY = 0;
      for (let p = 0; p < ptCount && cursor.i < bytes.length; p++) {
        let px;
        let py;
        if (p === 0) {
          px = Math.min(CANVAS_SIZE, readVarint(bytes, cursor));
          py = Math.min(CANVAS_SIZE, readVarint(bytes, cursor));
        } else {
          px = Math.max(0, Math.min(CANVAS_SIZE, prevX + readZigzagVarint(bytes, cursor)));
          py = Math.max(0, Math.min(CANVAS_SIZE, prevY + readZigzagVarint(bytes, cursor)));
        }
        let w = size;
        if (hasVarWidth && cursor.i < bytes.length) {
          w = Math.max(0.5, bytes[cursor.i++] / 2);
        }
        pts.push({ x: px, y: py, w });
        prevX = px;
        prevY = py;
      }

      if (pts.length > 0) {
        decodedStrokes.push({
          tool,
          size,
          points: pts,
          whiteBefore: 100,
          whiteAfter: 100
        });
      }
    }

    return {
      title,
      pink,
      rotation,
      stampText,
      stampStyle,
      signaturePos,
      splatOpts,
      quizAuthorHint,
      strokes: decodedStrokes
    };
  }

  async function deflateRawBytesAsync(inputBytes) {
    if (typeof CompressionStream === 'function') {
      const cs = new CompressionStream('deflate-raw');
      const writer = cs.writable.getWriter();
      writer.write(inputBytes);
      writer.close();
      const buf = await new Response(cs.readable).arrayBuffer();
      return new Uint8Array(buf);
    }
    if (typeof require === 'function') {
      const zlib = require('zlib');
      return new Uint8Array(zlib.deflateRawSync(Buffer.from(inputBytes)));
    }
    return null;
  }

  async function inflateRawBytesAsync(compressedBytes) {
    if (!compressedBytes || compressedBytes.length === 0 || compressedBytes.length > MAX_INFLATED_BYTES) {
      return null;
    }
    if (typeof DecompressionStream === 'function') {
      const ds = new DecompressionStream('deflate-raw');
      const writer = ds.writable.getWriter();
      const writePromise = writer.write(compressedBytes)
        .then(() => writer.close())
        .catch(() => {});
      const reader = ds.readable.getReader();
      const chunks = [];
      let totalBytes = 0;
      try {
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          if (!value || value.byteLength === 0) continue;
          totalBytes += value.byteLength;
          if (totalBytes > MAX_INFLATED_BYTES) {
            await reader.cancel().catch(() => {});
            await writer.abort().catch(() => {});
            return null;
          }
          chunks.push(value);
        }
      } catch (_) {
        await reader.cancel().catch(() => {});
        return null;
      } finally {
        await writePromise;
      }
      const merged = new Uint8Array(totalBytes);
      let offset = 0;
      for (const ch of chunks) {
        merged.set(ch, offset);
        offset += ch.byteLength;
      }
      return merged;
    }
    if (typeof require === 'function') {
      const zlib = require('zlib');
      try {
        return new Uint8Array(
          zlib.inflateRawSync(Buffer.from(compressedBytes), { maxOutputLength: MAX_INFLATED_BYTES })
        );
      } catch (_) {
        return null;
      }
    }
    return null;
  }

  /**
   * Async ultra-compact V3 quiz URL encoder (delta-varint binary + deflate-raw).
   * Falls back seamlessly to V2 if CompressionStream is unavailable or if V2 is shorter.
   */
  async function encodeQuizPayloadV3Async(state) {
    const v2 = encodeQuizPayload(state);
    try {
      const packed = packQuizStateToBinary(state);
      const compressed = await deflateRawBytesAsync(packed);
      if (!compressed) return v2;
      const v3 = `v3.${bytesToBase64Url(compressed)}`;
      return v3.length < v2.length ? v3 : v2;
    } catch (_) {
      return v2;
    }
  }

  /**
   * Async universal decoder supporting V3 (deflate-raw binary), V2, and legacy V1 payloads.
   */
  async function decodeQuizPayloadAnyAsync(encodedStr) {
    if (!encodedStr || typeof encodedStr !== 'string' || encodedStr.length > MAX_PAYLOAD_LENGTH) {
      return null;
    }
    if (encodedStr.startsWith('v3.')) {
      try {
        const compBytes = base64UrlToBytes(encodedStr.slice(3));
        if (!compBytes) return null;
        const rawBytes = await inflateRawBytesAsync(compBytes);
        if (!rawBytes) return null;
        return unpackQuizBinaryToState(rawBytes);
      } catch (_) {
        return null;
      }
    }
    return decodeQuizPayload(encodedStr);
  }

  function toHiraganaNormalized(str) {
    return (str || '')
      .trim()
      .toLowerCase()
      .replace(/[\s　「」『』！!？?。、・ー\-]/g, '')
      .replace(/[\u30a1-\u30f6]/g, (m) => String.fromCharCode(m.charCodeAt(0) - 0x60));
  }

  const NORMALIZED_SYNONYM_SETS = SYNONYM_GROUPS.map(
    (group) => new Set(group.map(toHiraganaNormalized))
  );

  /**
   * Evaluates a quiz guess with exact, synonym, and free-form partial keyword matching.
   * Returns { matched: boolean, kind: 'exact' | 'synonym' | 'partial_accept' | 'partial_close' | 'miss', matchedKeyword?: string }
   */
  function evaluateQuizGuess(guessRaw, answerRaw) {
    const gNorm = toHiraganaNormalized(guessRaw);
    const aNorm = toHiraganaNormalized(answerRaw);
    if (!gNorm || !aNorm) return { matched: false, kind: 'miss' };

    if (gNorm === aNorm) {
      return { matched: true, kind: 'exact' };
    }

    for (const normSet of NORMALIZED_SYNONYM_SETS) {
      if (normSet.has(aNorm) && normSet.has(gNorm)) {
        return { matched: true, kind: 'synonym' };
      }
    }

    // Free-form compound title support (e.g., Answer: "湯気立つラーメン", Guess: "ラーメン")
    const acceptRatio = gNorm.length >= 3 ? 0.42 : 0.55;
    if (aNorm.length >= 3 && gNorm.length >= 2) {
      if (aNorm.includes(gNorm)) {
        if (gNorm.length / aNorm.length >= acceptRatio) {
          return { matched: true, kind: 'partial_accept', matchedKeyword: guessRaw.trim() };
        }
        return { matched: false, kind: 'partial_close', matchedKeyword: guessRaw.trim() };
      }
      if (gNorm.includes(aNorm) && aNorm.length >= 2) {
        return { matched: true, kind: 'partial_accept', matchedKeyword: answerRaw.trim() };
      }
    }

    // Check if guess belongs to a synonym group whose keyword appears inside a longer free-form answer
    if (aNorm.length >= 3) {
      for (const normSet of NORMALIZED_SYNONYM_SETS) {
        if (!normSet.has(gNorm)) continue;
        for (const alias of normSet) {
          if (alias.length >= 1 && aNorm.includes(alias)) {
            const aliasRatio = alias.length >= 3 ? 0.42 : 0.55;
            if (alias.length / aNorm.length >= aliasRatio) {
              return { matched: true, kind: 'partial_accept', matchedKeyword: guessRaw.trim() };
            }
            return { matched: false, kind: 'partial_close', matchedKeyword: guessRaw.trim() };
          }
        }
      }
    }

    return { matched: false, kind: 'miss' };
  }

  function checkQuizAnswerMatch(guessRaw, answerRaw) {
    return evaluateQuizGuess(guessRaw, answerRaw).matched;
  }

  /**
   * Maps normalized viewport coordinates (u, v in [0, 1]) to internal canvas coordinates,
   * accounting for continuous zoom scale (1.0x–3.5x) and 0°/90°/180°/270° rotation.
   */
  function mapNormalizedToCanvasPoint(u, v, zoomScaleOrActive, zoomPanX, zoomPanY, rotation) {
    const scale = typeof zoomScaleOrActive === 'number'
      ? Math.max(1, zoomScaleOrActive)
      : (zoomScaleOrActive ? 2 : 1);

    let xr = u;
    let yr = v;
    if (scale > 1.001) {
      const invS = 1 / scale;
      xr = u * invS + zoomPanX * (1 - invS);
      yr = v * invS + zoomPanY * (1 - invS);
    }

    let xc = xr;
    let yc = yr;
    if (rotation === 90) {
      xc = yr;
      yc = 1 - xr;
    } else if (rotation === 180) {
      xc = 1 - xr;
      yc = 1 - yr;
    } else if (rotation === 270) {
      xc = 1 - yr;
      yc = xr;
    }

    return {
      x: Math.max(0, Math.min(CANVAS_SIZE, xc * CANVAS_SIZE)),
      y: Math.max(0, Math.min(CANVAS_SIZE, yc * CANVAS_SIZE))
    };
  }

  // Gallery & Draft Auto-Save Persistence
  const GALLERY_STORAGE_KEY = 'sumi_mitate_gallery_v1';
  const DRAFT_STORAGE_KEY = 'sumi_mitate_draft_v1';
  const MAX_GALLERY_ITEMS = 16;

  function getSafeLocalStorage(override) {
    if (override) return override;
    try {
      return typeof localStorage !== 'undefined' ? localStorage : null;
    } catch (_) {
      return null;
    }
  }

  function getSafeSessionStorage(override) {
    if (override) return override;
    try {
      return typeof sessionStorage !== 'undefined' ? sessionStorage : null;
    } catch (_) {
      return null;
    }
  }

  function sanitizePersistedStrokes(rawStrokes) {
    if (!Array.isArray(rawStrokes)) return [];
    const safeStrokes = [];
    for (let s = 0; s < rawStrokes.length && safeStrokes.length < MAX_DECODED_STROKES; s++) {
      const st = rawStrokes[s];
      if (!st || typeof st !== 'object' || !Array.isArray(st.points)) continue;
      const tool = ALLOWED_TOOLS.has(st.tool) ? st.tool : 'sumi';
      const size = clampBrushSize(st.size);
      const pts = [];
      for (let p = 0; p < st.points.length && pts.length < MAX_POINTS_PER_STROKE; p++) {
        const pt = st.points[p];
        if (!pt || typeof pt !== 'object') continue;
        const x = Number(pt.x);
        const y = Number(pt.y);
        if (!Number.isFinite(x) || !Number.isFinite(y)) continue;
        const rawW = Number(pt.w);
        const w = Number.isFinite(rawW) && rawW > 0 ? Math.max(0.5, Math.min(120, rawW)) : size * 0.85;
        pts.push({
          x: Math.max(0, Math.min(CANVAS_SIZE, x)),
          y: Math.max(0, Math.min(CANVAS_SIZE, y)),
          w
        });
      }
      if (pts.length > 0) {
        safeStrokes.push({
          tool,
          size,
          points: pts,
          whiteBefore: 100,
          whiteAfter: 100
        });
      }
    }
    return safeStrokes;
  }

  function loadGalleryFromStorage(storage) {
    const store = getSafeLocalStorage(storage);
    if (!store) return [];
    try {
      const raw = store.getItem(GALLERY_STORAGE_KEY);
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      if (!Array.isArray(parsed)) return [];
      const safeItems = [];
      for (let i = 0; i < parsed.length && safeItems.length < MAX_GALLERY_ITEMS; i++) {
        const item = parsed[i];
        if (!item || typeof item !== 'object') continue;
        const seed = sanitizeSeedParam(item.seed);
        if (!seed || typeof item.payload !== 'string' || item.payload.length > MAX_PAYLOAD_LENGTH) continue;
        const rawRot = Number(item.rotation);
        const rotation = [0, 90, 180, 270].includes(rawRot) ? rawRot : 0;
        const mode = (item.mode === 'daily' || item.mode === 'challenge' || item.mode === 'free') ? item.mode : 'free';
        safeItems.push({
          id: typeof item.id === 'string' ? trimChars(item.id, 64) : `${seed}_${rotation}`,
          seed,
          rotation,
          pinkSplashed: Boolean(item.pinkSplashed),
          splatOpts: normalizeSplatOpts(item.splatOpts),
          title: trimChars(typeof item.title === 'string' ? item.title : '', MAX_TITLE_CHARS) || '龍',
          mode,
          strokeCount: Math.max(0, Math.min(MAX_DECODED_STROKES, Math.floor(Number(item.strokeCount) || 0))),
          rankTitle: typeof item.rankTitle === 'string' ? trimChars(item.rankTitle, 24) : '',
          signatureMode: (item.signatureMode === 'stamp' || item.signatureMode === 'image') ? item.signatureMode : 'none',
          stampText: trimChars(typeof item.stampText === 'string' ? item.stampText : '', MAX_STAMP_CHARS),
          stampStyle: item.stampStyle === 'hakubun' ? 'hakubun' : 'shubun',
          signaturePos: item.signaturePos === 'left' ? 'left' : 'right',
          payload: item.payload,
          thumb: isSafeImageDataUrl(item.thumb) ? item.thumb : '',
          createdAt: Number.isFinite(Number(item.createdAt)) ? Number(item.createdAt) : 0
        });
      }
      return safeItems;
    } catch (_) {
      return [];
    }
  }

  /**
   * Saves completed artwork to gallery with automatic QuotaExceeded recovery
   * (gracefully trims oldest items or drops oldest thumbnails rather than failing silently).
   */
  function saveArtworkToGalleryWithStatus(state, thumbnailDataUrl = '', storage = null, replaceId = null) {
    const store = getSafeLocalStorage(storage);
    if (!store || !state || !state.seed) {
      return { items: [], saved: false, trimmed: false, quotaError: false, entryId: null };
    }

    const list = loadGalleryFromStorage(store);
    const payload = encodeQuizPayload(state);
    const id = `${state.seed}_${state.rotation || 0}_${state.artworkTitle || '龍'}`;
    const mitate = evaluateMitateStyle(state.strokes);
    const entry = {
      id,
      seed: state.seed,
      rotation: state.rotation || 0,
      pinkSplashed: Boolean(state.pinkSplashed),
      splatOpts: normalizeSplatOpts(state.splatOpts),
      title: state.artworkTitle || '龍',
      mode: state.mode || 'free',
      strokeCount: mitate.strokeCount,
      rankTitle: mitate.rankTitle,
      signatureMode: state.signatureMode || 'none',
      stampText: state.stampText || '',
      stampStyle: state.stampStyle || 'shubun',
      signaturePos: state.signaturePos || 'right',
      payload,
      thumb: thumbnailDataUrl || '',
      createdAt: Date.now()
    };

    // Remove matching entry or prior entry being renamed/updated so Showcase edits never duplicate gallery cards
    for (let i = list.length - 1; i >= 0; i--) {
      if (list[i].id === id || (replaceId && list[i].id === replaceId)) {
        list.splice(i, 1);
      }
    }
    list.unshift(entry);
    while (list.length > MAX_GALLERY_ITEMS) {
      list.pop();
    }

    let trimmed = false;
    while (list.length > 0) {
      try {
        store.setItem(GALLERY_STORAGE_KEY, JSON.stringify(list));
        return { items: list, saved: true, trimmed, quotaError: false, entryId: id };
      } catch (_) {
        trimmed = true;
        if (list.length > 1) {
          list.pop();
        } else if (list[0].thumb) {
          list[0].thumb = '';
        } else {
          return { items: loadGalleryFromStorage(store), saved: false, trimmed: true, quotaError: true, entryId: null };
        }
      }
    }
    return { items: [], saved: false, trimmed: true, quotaError: true, entryId: null };
  }

  function saveArtworkToGallery(state, thumbnailDataUrl = '', storage = null, replaceId = null) {
    return saveArtworkToGalleryWithStatus(state, thumbnailDataUrl, storage, replaceId).items;
  }

  function deleteArtworkFromGallery(id, storage = null) {
    const store = getSafeLocalStorage(storage);
    if (!store) return [];
    try {
      const list = loadGalleryFromStorage(store).filter((item) => item.id !== id);
      store.setItem(GALLERY_STORAGE_KEY, JSON.stringify(list));
      return list;
    } catch (_) {
      return [];
    }
  }

  function saveDraftToStorage(state, storage = null) {
    const store = getSafeSessionStorage(storage);
    if (!store || !state || state.phase !== 'drawing') return;
    try {
      const hasStrokes = Boolean(state.strokes && state.strokes.length > 0);
      const hasChallengeProgress =
        state.mode === 'challenge' &&
        typeof state.timerRemaining === 'number' &&
        state.timerRemaining < CHALLENGE_TIME_SEC;

      if (!hasStrokes && !hasChallengeProgress) {
        store.removeItem(DRAFT_STORAGE_KEY);
        return;
      }

      const compactLosslessStrokes = (state.strokes || []).map((st) => ({
        tool: st.tool || 'sumi',
        size: st.size || 13,
        whiteBefore: typeof st.whiteBefore === 'number' ? Math.round(st.whiteBefore * 10) / 10 : 100,
        whiteAfter: typeof st.whiteAfter === 'number' ? Math.round(st.whiteAfter * 10) / 10 : 100,
        points: (st.points || []).map((p) => ({
          x: Math.round(p.x * 10) / 10,
          y: Math.round(p.y * 10) / 10,
          w: Math.round((p.w !== undefined ? p.w : (st.size || 13) * 0.85) * 10) / 10
        }))
      }));

      const draft = {
        seed: state.seed,
        rotation: state.rotation || 0,
        mode: state.mode || 'free',
        splatOpts: normalizeSplatOpts(state.splatOpts),
        challengeWord: state.challengeWord || '龍',
        timerRemaining: typeof state.timerRemaining === 'number' ? state.timerRemaining : CHALLENGE_TIME_SEC,
        pinkSplashed: Boolean(state.pinkSplashed),
        whiteRemaining: state.whiteRemaining,
        strokes: compactLosslessStrokes,
        updatedAt: Date.now()
      };
      store.setItem(DRAFT_STORAGE_KEY, JSON.stringify(draft));
    } catch (_) {}
  }

  function loadDraftFromStorage(storage = null) {
    const store = getSafeSessionStorage(storage);
    if (!store) return null;
    try {
      const raw = store.getItem(DRAFT_STORAGE_KEY);
      if (!raw) return null;
      const draft = JSON.parse(raw);
      if (!draft || typeof draft !== 'object') return null;
      const safeSeed = sanitizeSeedParam(draft.seed);
      if (!safeSeed) return null;

      let restoredStrokes = null;
      if (Array.isArray(draft.strokes)) {
        restoredStrokes = sanitizePersistedStrokes(draft.strokes);
      } else if (typeof draft.payload === 'string') {
        const decoded = decodeQuizPayload(draft.payload);
        restoredStrokes = decoded && Array.isArray(decoded.strokes) ? decoded.strokes : null;
      }

      const mode = (draft.mode === 'daily' || draft.mode === 'challenge' || draft.mode === 'free') ? draft.mode : 'free';
      const rawTimer = Number(draft.timerRemaining);
      const timerRemaining = Number.isFinite(rawTimer)
        ? Math.max(1, Math.min(CHALLENGE_TIME_SEC, Math.round(rawTimer)))
        : CHALLENGE_TIME_SEC;
      const hasChallengeProgress = mode === 'challenge' && timerRemaining < CHALLENGE_TIME_SEC;

      if (!restoredStrokes || (restoredStrokes.length === 0 && !hasChallengeProgress)) {
        return null;
      }

      const rawRot = Number(draft.rotation);
      const safeRotation = [0, 90, 180, 270].includes(rawRot) ? rawRot : 0;

      return {
        seed: safeSeed,
        rotation: safeRotation,
        mode,
        splatOpts: normalizeSplatOpts(draft.splatOpts),
        challengeWord: trimChars(typeof draft.challengeWord === 'string' ? draft.challengeWord : '', MAX_TITLE_CHARS) || '龍',
        timerRemaining,
        pinkSplashed: Boolean(draft.pinkSplashed),
        whiteRemaining: Number.isFinite(Number(draft.whiteRemaining))
          ? Math.max(0, Math.min(100, Number(draft.whiteRemaining)))
          : 100,
        strokes: restoredStrokes
      };
    } catch (_) {
      return null;
    }
  }

  function clearDraftFromStorage(storage = null) {
    const store = getSafeSessionStorage(storage);
    if (!store) return;
    try {
      store.removeItem(DRAFT_STORAGE_KEY);
    } catch (_) {}
  }

  const BRUSH_SIZE_STEPS = [3, 6, 13, 26];
  const TOOL_SHORTCUT_KEYS = {
    '1': 'sumi',
    '2': 'usuzumi',
    '3': 'shu',
    '4': 'gold',
    '5': 'white',
    '6': 'eraser'
  };

  function resolveDrawingKeyboardShortcut(key, code, currentSize = 13) {
    if (typeof key === 'string' && TOOL_SHORTCUT_KEYS[key]) {
      return { type: 'tool', tool: TOOL_SHORTCUT_KEYS[key] };
    }
    if (key === '0' || code === 'Digit0' || code === 'Numpad0') {
      return { type: 'resetZoom' };
    }
    const isSmaller = key === '[' || code === 'BracketLeft' || key === '-';
    const isLarger = key === ']' || code === 'BracketRight' || key === '+' || key === '=';
    if (!isSmaller && !isLarger) return null;

    let nearestIdx = 0;
    let bestDist = Infinity;
    for (let i = 0; i < BRUSH_SIZE_STEPS.length; i++) {
      const d = Math.abs(BRUSH_SIZE_STEPS[i] - Number(currentSize));
      if (d < bestDist) {
        bestDist = d;
        nearestIdx = i;
      }
    }
    const nextIdx = isSmaller
      ? Math.max(0, nearestIdx - 1)
      : Math.min(BRUSH_SIZE_STEPS.length - 1, nearestIdx + 1);
    return { type: 'size', size: BRUSH_SIZE_STEPS[nextIdx] };
  }

  /**
   * Hybrid compare button behavior:
   * - Crisp short tap (< tapThresholdMs) toggles locked compare ON/OFF for one-handed mobile viewing.
   * - Press-and-hold (>= tapThresholdMs) releases compare preview cleanly upon lifting.
   */
  function evaluateComparePointerRelease(holdDurationMs, wasLockedBeforeDown, tapThresholdMs = 260) {
    const elapsed = Math.max(0, Number(holdDurationMs) || 0);
    if (elapsed < tapThresholdMs) {
      return !Boolean(wasLockedBeforeDown);
    }
    return false;
  }

  exports.CANVAS_SIZE = CANVAS_SIZE;
  exports.BRUSH_SIZE_STEPS = BRUSH_SIZE_STEPS;
  exports.resolveDrawingKeyboardShortcut = resolveDrawingKeyboardShortcut;
  exports.evaluateComparePointerRelease = evaluateComparePointerRelease;
  exports.MAX_WHITE_INK_DISTANCE = MAX_WHITE_INK_DISTANCE;
  exports.CHALLENGE_TIME_SEC = CHALLENGE_TIME_SEC;
  exports.CHALLENGE_PASS_PENALTY_SEC = CHALLENGE_PASS_PENALTY_SEC;
  exports.B64_CHARS = B64_CHARS;
  exports.CHALLENGE_WORDS = CHALLENGE_WORDS;
  exports.ENGLISH_DICT = ENGLISH_DICT;
  exports.SYNONYM_GROUPS = SYNONYM_GROUPS;
  exports.formatPlaqueText = formatPlaqueText;
  exports.formatTimerDisplay = formatTimerDisplay;
  exports.createSeededRandom = createSeededRandom;
  exports.generateRandomSeed = generateRandomSeed;
  exports.getDailyInkInfo = getDailyInkInfo;
  exports.normalizeSplatOpts = normalizeSplatOpts;
  exports.parseSplatOptsParam = parseSplatOptsParam;
  exports.formatSplatOptsParam = formatSplatOptsParam;
  exports.evaluateMitateStyle = evaluateMitateStyle;
  exports.formatShowcaseMediumLabel = formatShowcaseMediumLabel;
  exports.computeTimelapseDurationMs = computeTimelapseDurationMs;
  exports.computeQuizTimelapseDurationMs = computeQuizTimelapseDurationMs;
  exports.computeQuizBuzzRank = computeQuizBuzzRank;
  exports.getStampCharLayout = getStampCharLayout;
  exports.encodeU12 = encodeU12;
  exports.decodeU12 = decodeU12;
  exports.obfuscateTextToB64Url = obfuscateTextToB64Url;
  exports.deobfuscateB64UrlToText = deobfuscateB64UrlToText;
  exports.simplifyStrokePoints = simplifyStrokePoints;
  exports.encodeQuizPayload = encodeQuizPayload;
  exports.decodeQuizPayload = decodeQuizPayload;
  exports.encodeQuizPayloadV3Async = encodeQuizPayloadV3Async;
  exports.decodeQuizPayloadAnyAsync = decodeQuizPayloadAnyAsync;
  exports.toHiraganaNormalized = toHiraganaNormalized;
  exports.evaluateQuizGuess = evaluateQuizGuess;
  exports.checkQuizAnswerMatch = checkQuizAnswerMatch;
  exports.mapNormalizedToCanvasPoint = mapNormalizedToCanvasPoint;
  exports.loadGalleryFromStorage = loadGalleryFromStorage;
  exports.saveArtworkToGallery = saveArtworkToGallery;
  exports.saveArtworkToGalleryWithStatus = saveArtworkToGalleryWithStatus;
  exports.deleteArtworkFromGallery = deleteArtworkFromGallery;
  exports.saveDraftToStorage = saveDraftToStorage;
  exports.loadDraftFromStorage = loadDraftFromStorage;
  exports.clearDraftFromStorage = clearDraftFromStorage;
  exports.isSafeImageDataUrl = isSafeImageDataUrl;
  exports.sanitizeSeedParam = sanitizeSeedParam;
  exports.MAX_INFLATED_BYTES = MAX_INFLATED_BYTES;
})(typeof module !== 'undefined' && module.exports ? module.exports : (window.SumiMitate = window.SumiMitate || {}));
