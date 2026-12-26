import type { Object3DBlueprint, Object3DHotspot } from './types';

export interface CuratedObjectMeta {
  slug: string;
  aliases: string[];
  objectName: string;
  japaneseLabel: string;
  reading: string;
  romaji: string;
  meaning: string;
  culturalNote: string;
  etiquetteTip: string;
  /** Optional verified open-license CC0 GLB source candidate (proxied & validated server-side). */
  cc0GlbCandidate?: {
    url: string;
    author: string;
    license: string;
    sourceUrl: string;
  };
  hotspots: Object3DHotspot[];
}

/**
 * Curated cultural catalog for Tier 1 (CC0 GLB allowlisted candidates) & Tier 2
 * (high-craft multi-part procedural Japanese Three.js models).
 * External GLB fetches run strictly through the SSRF-safe server proxy and fall
 * back seamlessly to the matching Tier 2 artisan model whenever unavailable.
 */
export const CURATED_OBJECTS: CuratedObjectMeta[] = [
  {
    slug: 'ramen',
    aliases: ['ramen', 'ramen bowl', 'noodles', 'soba', 'udon', 'ラーメン'],
    objectName: 'Ramen Bowl',
    japaneseLabel: 'ラーメン',
    reading: 'らーめん',
    romaji: 'rāmen',
    meaning: 'Savory Japanese noodle soup',
    culturalNote:
      'Ramen shops are everyday comfort spaces where fast, warm hospitality is valued. Saying 「ごちそうさまでした」 while returning your bowl to the counter shows genuine respect.',
    etiquetteTip:
      'Slurping noodles (susuru) is completely natural and even expected—it cools the noodles and releases the broth aroma. Never leave chopsticks standing upright in the bowl.',
    hotspots: [
      {
        id: 'bowl',
        labelJp: '丼',
        reading: 'どんぶり',
        romaji: 'donburi',
        meaning: 'Deep ceramic noodle bowl',
        tip: 'Hold the warm ceramic rim gently if drinking the last sips of soup.',
        position: [0.52, 0.25, 0.25],
      },
      {
        id: 'broth',
        labelJp: 'スープ',
        reading: 'すーぷ',
        romaji: 'sūpu',
        meaning: 'Rich tare & dashi broth',
        tip: 'Try the broth with the renge spoon first before mixing toppings.',
        position: [0, 0.36, 0.2],
      },
      {
        id: 'egg',
        labelJp: '味玉',
        reading: 'あじたま',
        romaji: 'ajitama',
        meaning: 'Soft-boiled marinated egg',
        tip: 'Often ordered as an extra topping (トッピング) via the ticket machine.',
        position: [-0.26, 0.44, -0.08],
      },
      {
        id: 'chopsticks',
        labelJp: '箸',
        reading: 'はし',
        romaji: 'hashi',
        meaning: 'Chopsticks',
        tip: 'Rest chopsticks horizontally across the rim or on a chopstick rest (箸置き).',
        position: [0.35, 0.56, -0.15],
      },
    ],
  },
  {
    slug: 'yunomi',
    aliases: ['teacup', 'tea cup', 'tea', 'matcha', 'green tea', 'yunomi', '湯呑み', 'お茶'],
    objectName: 'Yunomi Teacup',
    japaneseLabel: '湯呑み',
    reading: 'ゆのみ',
    romaji: 'yunomi',
    meaning: 'Handleless ceramic green tea cup',
    culturalNote:
      'Unlike Western mugs, yunomi cups encourage you to feel the warmth of the tea directly with both hands—a quiet cue of attentiveness in homes and offices alike.',
    etiquetteTip:
      'When offered tea at a client meeting, wait until your host invites you with 「どうぞ」 before taking the first sip, and cradle the cup gently with both hands.',
    hotspots: [
      {
        id: 'body',
        labelJp: '陶器',
        reading: 'とうき',
        romaji: 'tōki',
        meaning: 'Glazed stoneware body',
        tip: 'Seasonal glazes often change to match autumn, winter, or spring.',
        position: [0.34, 0.35, 0.1],
      },
      {
        id: 'tea',
        labelJp: '緑茶',
        reading: 'りょくちゃ',
        romaji: 'ryokucha',
        meaning: 'Freshly brewed green tea',
        tip: 'In restaurants, free refillable tea is commonly called 「お冷・お茶」.',
        position: [0, 0.56, 0],
      },
    ],
  },
  {
    slug: 'kyusu',
    aliases: ['teapot', 'kyusu', '急須'],
    objectName: 'Kyūsu Teapot',
    japaneseLabel: '急須',
    reading: 'きゅうす',
    romaji: 'kyūsu',
    meaning: 'Side-handled Japanese clay teapot',
    culturalNote:
      'The signature side handle lets hosts pour smoothly using a gentle wrist tilt—even evenly dividing tea across several cups so everyone gets identical strength.',
    etiquetteTip:
      'Pour back and forth in small passes (まわし注ぎ) until the very last golden drop (ゴールデンドロップ).',
    hotspots: [
      {
        id: 'handle',
        labelJp: '持ち手',
        reading: 'もちて',
        romaji: 'mochite',
        meaning: 'Side clay handle',
        tip: 'Held firmly with your dominant hand while steadying the lid with the thumb.',
        position: [0.55, 0.28, 0],
      },
      {
        id: 'spout',
        labelJp: '注ぎ口',
        reading: 'そそぎぐち',
        romaji: 'sosogiguchi',
        meaning: 'Tapered pouring spout',
        tip: 'Never point the spout directly toward guests when resting it on the tray.',
        position: [-0.45, 0.3, 0],
      },
    ],
  },
  {
    slug: 'sushi',
    aliases: ['sushi', 'nigiri', 'maguro', 'salmon sushi', '寿司', 'すし'],
    objectName: 'Nigiri Sushi',
    japaneseLabel: '寿司',
    reading: 'すし',
    romaji: 'sushi',
    meaning: 'Hand-pressed vinegared rice & fish',
    culturalNote:
      'Great sushi balances lightly warm shari (vinegared rice) with cool topping. At counter shops, chatting briefly with the itamae chef builds warmth and trust.',
    etiquetteTip:
      'Dip the fish side—not the rice—lightly into soy sauce so the rice stays intact. Eating nigiri in a single bite is traditional and easy using either hands or chopsticks.',
    hotspots: [
      {
        id: 'neta',
        labelJp: 'ネタ',
        reading: 'ねた',
        romaji: 'neta',
        meaning: 'Fresh fish topping',
        tip: 'Turn gently on its side to kiss only the fish edge in soy sauce.',
        position: [0, 0.34, 0],
      },
      {
        id: 'shari',
        labelJp: 'シャリ',
        reading: 'しゃり',
        romaji: 'shari',
        meaning: 'Seasoned sushi rice',
        tip: 'In sushi counters, rice is called シャリ rather than ごはん.',
        position: [0.22, 0.16, 0.1],
      },
    ],
  },
  {
    slug: 'onigiri',
    aliases: ['onigiri', 'rice ball', 'omusubi', 'おにぎり', 'おむすび'],
    objectName: 'Onigiri Rice Ball',
    japaneseLabel: 'おにぎり',
    reading: 'おにぎり',
    romaji: 'onigiri',
    meaning: 'Triangular rice ball wrapped in nori',
    culturalNote:
      'Konbini onigiri wrappers use a clever numbered pull-tab system (1–2–3) that keeps the crispy nori sheet separate until the exact second you unwrap it.',
    etiquetteTip:
      'Ask the cashier 「温めますか？」 (Would you like it warmed?)—usually said for bentō, while chilled tuna-mayo onigiri is normally eaten unheated.',
    hotspots: [
      {
        id: 'nori',
        labelJp: '海苔',
        reading: 'のり',
        romaji: 'nori',
        meaning: 'Crisp roasted seaweed wrap',
        tip: 'Pull tab 1 down the center first, then slide sides 2 and 3 off cleanly.',
        position: [0, 0.2, 0.22],
      },
      {
        id: 'rice',
        labelJp: '白米',
        reading: 'はくまい',
        romaji: 'hakumai',
        meaning: 'Lightly salted short-grain rice',
        tip: 'Classic fillings include 鮭 (salmon), 梅 (ume plum), and ツナマヨ (tuna mayo).',
        position: [0, 0.45, 0],
      },
    ],
  },
  {
    slug: 'bento',
    aliases: ['bento', 'bento box', 'lunch box', 'lunchbox', '弁当', 'お弁当'],
    objectName: 'Bentō Box',
    japaneseLabel: 'お弁当',
    reading: 'おべんとう',
    romaji: 'obentō',
    meaning: 'Compartmentalized lacquered meal box',
    culturalNote:
      'Bentō aesthetics prize color balance, seasonal contrast, and thoughtful portioning—turning an everyday train or office lunch into a small gesture of care.',
    etiquetteTip:
      'Always say 「いただきます」 before lifting the lid and 「ごちそうさまでした」 after replacing the lid neatly.',
    hotspots: [
      {
        id: 'rice_slot',
        labelJp: 'ご飯',
        reading: 'ごはん',
        romaji: 'gohan',
        meaning: 'Steamed rice compartment',
        tip: 'A single umeboshi plum in the center resembles the Hinomaru flag.',
        position: [-0.26, 0.24, 0],
      },
      {
        id: 'okazu',
        labelJp: 'おかず',
        reading: 'おかず',
        romaji: 'okazu',
        meaning: 'Savory side dishes',
        tip: 'Often pairs rolled omelet (玉子焼き), grilled fish, and seasonal greens.',
        position: [0.25, 0.24, 0],
      },
    ],
  },
  {
    slug: 'chopsticks',
    aliases: ['chopsticks', 'hashi', 'waribashi', '箸', '割り箸'],
    objectName: 'Chopsticks (Hashi)',
    japaneseLabel: '箸',
    reading: 'はし',
    romaji: 'hashi',
    meaning: 'Tapered wooden dining chopsticks',
    culturalNote:
      'Chopsticks are central to shared-plate etiquette in Japan. Using the opposite clean ends (逆さ箸) when transferring food from a shared dish used to be common, though asking for serving tongs (取り箸) is even politer today.',
    etiquetteTip:
      'Avoid passing food directly from chopsticks to chopsticks (箸渡し) and never stab food or plant chopsticks vertically in rice—both echo funeral rites.',
    hotspots: [
      {
        id: 'tip',
        labelJp: '箸先',
        reading: 'はしさき',
        romaji: 'hashisaki',
        meaning: 'Tapered tips',
        tip: 'Japanese chopsticks taper more sharply than Chinese ones to pick delicate fish bones.',
        position: [-0.36, 0.12, 0.08],
      },
      {
        id: 'rest',
        labelJp: '箸置き',
        reading: 'はしおき',
        romaji: 'hashioki',
        meaning: 'Ceramic chopstick rest',
        tip: 'Place tips facing left along the front edge of your tray when pausing.',
        position: [0.05, 0.06, 0],
      },
    ],
  },
  {
    slug: 'hanko',
    aliases: ['hanko', 'inkan', 'stamp', 'seal', '判子', 'ハンコ', '印鑑'],
    objectName: 'Hanko Seal',
    japaneseLabel: '印鑑',
    reading: 'いんかん',
    romaji: 'inkan / hanko',
    meaning: 'Personal vermilion signature stamp',
    culturalNote:
      'Though digital approvals are growing in Tokyo offices, hanko stamps remain deeply woven into banking, apartment leases, and daily document confirmations (認印).',
    etiquetteTip:
      'In formal business papers, stamping slightly tilted to the left (お辞儀ハンコ) is an old polite custom symbolizing a slight bow toward your manager’s seal.',
    hotspots: [
      {
        id: 'seal',
        labelJp: '印面',
        reading: 'いんめん',
        romaji: 'inmen',
        meaning: 'Carved seal face',
        tip: 'Press gently in a circular motion so every edge inks evenly.',
        position: [0, 0.08, 0.14],
      },
      {
        id: 'pad',
        labelJp: '朱肉',
        reading: 'しゅにく',
        romaji: 'shuniku',
        meaning: 'Vermilion oil ink pad',
        tip: 'Dab lightly twice rather than grinding the stamp into the cushion.',
        position: [0.35, 0.1, 0],
      },
    ],
  },
  {
    slug: 'sensu',
    aliases: ['fan', 'folding fan', 'sensu', '扇子'],
    objectName: 'Sensu Folding Fan',
    japaneseLabel: '扇子',
    reading: 'せんす',
    romaji: 'sensu',
    meaning: 'Bamboo and washi folding fan',
    culturalNote:
      'A sensu symbolizes widening fortune (末広がり — expanding toward the future) and is a timeless seasonal gift as humid summer arrives.',
    etiquetteTip:
      'Close the fan cleanly with a gentle wrist motion—never snap it shut forcefully in a quiet meeting or tea room.',
    hotspots: [
      {
        id: 'ribs',
        labelJp: '骨',
        reading: 'ほね',
        romaji: 'hone',
        meaning: 'Carved bamboo ribs',
        tip: 'Crafted from aged Kyoto bamboo for lightness and spring resilience.',
        position: [0.1, 0.16, 0.08],
      },
      {
        id: 'paper',
        labelJp: '扇面',
        reading: 'せんめん',
        romaji: 'senmen',
        meaning: 'Painted washi leaf',
        tip: 'Traditional patterns shift with the season (sakura, waves, autumn maples).',
        position: [0, 0.42, 0.04],
      },
    ],
  },
  {
    slug: 'daruma',
    aliases: ['daruma', 'doll', 'goal doll', 'だるま', '達磨'],
    objectName: 'Daruma Goal Doll',
    japaneseLabel: 'だるま',
    reading: 'だるま',
    romaji: 'daruma',
    meaning: 'Weighted papier-mâché perseverance charm',
    culturalNote:
      'Rooted in the proverb 「七転び八起き」 (fall seven times, stand up eight), daruma dolls inspire steady commitment toward big milestones like passing JLPT.',
    etiquetteTip:
      'Paint the left eye (viewer’s left) when setting your study goal, and fill in the right eye once you pass your exam or achieve your goal.',
    hotspots: [
      {
        id: 'eye',
        labelJp: '片目',
        reading: 'かため',
        romaji: 'katame',
        meaning: 'Goal-setting eye',
        tip: 'Left eye first for the wish; right eye filled in when fulfilled.',
        position: [-0.14, 0.48, 0.3],
      },
      {
        id: 'base',
        labelJp: '重り',
        reading: 'おもり',
        romaji: 'omori',
        meaning: 'Weighted rounded base',
        tip: 'Always pops back upright—a daily reminder of steady resilience.',
        position: [0, 0.12, 0.28],
      },
    ],
  },
  {
    slug: 'lantern',
    aliases: ['lantern', 'chochin', 'akachochin', 'izakaya lantern', '提灯', '赤提灯'],
    objectName: 'Chōchin Paper Lantern',
    japaneseLabel: '提灯',
    reading: 'ちょうちん',
    romaji: 'chōchin',
    meaning: 'Bamboo-ribbed warm paper lantern',
    culturalNote:
      'A glowing red lantern (赤提灯) outside a cozy alley signals an approachable neighborhood izakaya where coworkers unwind and speak far more openly (*nomunication*).',
    etiquetteTip:
      'Wait for everyone’s first drink to arrive before raising your glass together with 「乾杯！」 (kampai).',
    hotspots: [
      {
        id: 'shade',
        labelJp: '和紙',
        reading: 'わし',
        romaji: 'washi',
        meaning: 'Hand-laid translucent paper',
        tip: 'Diffuses candlelight or warm LED bulbs into a calm amber evening glow.',
        position: [0.3, 0.45, 0.12],
      },
    ],
  },
  {
    slug: 'meishi',
    aliases: ['business card', 'meishi', 'card', 'name card', '名刺', '名刺交換'],
    objectName: 'Meishi Business Card',
    japaneseLabel: '名刺',
    reading: 'めいし',
    romaji: 'meishi',
    meaning: 'Formal Japanese business card',
    culturalNote:
      'In Japanese business culture, a meishi is treated as an extension of the person’s identity and reputation—never tossed casually into a back pocket.',
    etiquetteTip:
      'Offer and receive with both hands at chest height, text facing the recipient, and say 「頂戴いたします」. Place received cards neatly beside you on the table throughout the meeting.',
    hotspots: [
      {
        id: 'card',
        labelJp: '肩書き',
        reading: 'かたがき',
        romaji: 'katagaki',
        meaning: 'Company & job title line',
        tip: 'Remember to read the person’s title and name softly without covering text with your thumbs.',
        position: [0, 0.22, 0.1],
      },
      {
        id: 'case',
        labelJp: '名刺入れ',
        reading: 'めいしいれ',
        romaji: 'meishi-ire',
        meaning: 'Leather card holder',
        tip: 'Rest received cards neatly on top of your open card holder during meetings.',
        position: [-0.26, 0.08, -0.05],
      },
    ],
  },
  {
    slug: 'ic_card',
    aliases: ['ic card', 'suica', 'pasmo', 'transit card', 'ticket', 'train card', '交通系IC'],
    objectName: 'Transit IC Card',
    japaneseLabel: '交通系IC',
    reading: 'こうつうけいあいしー',
    romaji: 'kōtsūkei IC',
    meaning: 'Tap-to-ride train & konbini card',
    culturalNote:
      'IC cards (like Suica, Pasmo, or ICOCA) work far beyond trains—tapping seamlessly at vending machines, convenience stores, and lockers.',
    etiquetteTip:
      'Prepare your card *before* reaching the ticket gate (改札口) so commuter flow keeps moving smoothly during rush hour.',
    hotspots: [
      {
        id: 'tap',
        labelJp: 'タッチ面',
        reading: 'たっちめん',
        romaji: 'tacchimen',
        meaning: 'Contactless tap zone',
        tip: 'Hold flat on the glowing reader for half a second until it chirps.',
        position: [0.16, 0.12, 0.1],
      },
    ],
  },
  {
    slug: 'shinkansen',
    aliases: ['train', 'shinkansen', 'bullet train', 'subway', '新幹線', '電車'],
    objectName: 'Shinkansen Bullet Train',
    japaneseLabel: '新幹線',
    reading: 'しんかんせん',
    romaji: 'shinkansen',
    meaning: 'High-speed Japanese rail network',
    culturalNote:
      'Punctuality down to the second and quiet carriages define rail etiquette across Japan. Eating an ekiben is encouraged on Shinkansen, though avoided on crowded commuter lines.',
    etiquetteTip:
      'Switch phones to Manner Mode (マナーモード) and step into the deck area between cars for phone calls. Always ask 「倒してよろしいですか？」 before reclining your seat.',
    hotspots: [
      {
        id: 'nose',
        labelJp: '先頭車両',
        reading: 'せんとうしゃりょう',
        romaji: 'sentō sharyō',
        meaning: 'Aerodynamic nose car',
        tip: 'Shaped after a kingfisher beak to reduce tunnel sonic booms.',
        position: [-0.52, 0.24, 0.14],
      },
    ],
  },
  {
    slug: 'umbrella',
    aliases: ['umbrella', 'kasa', 'rain', '傘'],
    objectName: 'Kasa Umbrella',
    japaneseLabel: '傘',
    reading: 'かさ',
    romaji: 'kasa',
    meaning: 'Everyday rain umbrella',
    culturalNote:
      'During rainy season (梅雨), entryways provide umbrella stands (傘立て) or plastic sleeves so floors remain dry and polite indoors.',
    etiquetteTip:
      'Shake rainwater off gently outdoors before stepping inside, and hold your umbrella vertically against your side when walking through crowded stations.',
    hotspots: [
      {
        id: 'canopy',
        labelJp: '傘布',
        reading: 'かさぬの',
        romaji: 'kasanuno',
        meaning: 'Water-shedding canopy',
        tip: 'Clear vinyl umbrellas (ビニール傘) are ubiquitous at konbini on rainy days.',
        position: [0.15, 0.54, 0.12],
      },
    ],
  },
  {
    slug: 'ema',
    aliases: ['ema', 'plaque', 'wish plaque', '絵馬'],
    objectName: 'Ema Wishing Plaque',
    japaneseLabel: '絵馬',
    reading: 'えま',
    romaji: 'ema',
    meaning: 'Wooden shrine wishing plaque',
    culturalNote:
      'Students across Japan hang ema at shrines before university exams or JLPT test days—writing clear goals and expressing gratitude in polite phrasing.',
    etiquetteTip:
      'Write your wish concisely on the back wooden side with a calm marker and hang it neatly without obscuring older plaques.',
    hotspots: [
      {
        id: 'board',
        labelJp: '願掛け',
        reading: 'がんかけ',
        romaji: 'gankake',
        meaning: 'Inscribed wish face',
        tip: 'Short, positive intentions are customary—e.g. 「JLPT N3 合格」.',
        position: [0, 0.36, 0.08],
      },
    ],
  },
  {
    slug: 'torii',
    aliases: ['torii', 'gate', 'shrine gate', 'shrine', '鳥居'],
    objectName: 'Torii Shrine Gate',
    japaneseLabel: '鳥居',
    reading: 'とりい',
    romaji: 'torii',
    meaning: 'Traditional Shinto threshold gate',
    culturalNote:
      'A torii marks the quiet boundary between busy everyday streets and sacred shrine grounds.',
    etiquetteTip:
      'Pause briefly and give a light bow before crossing under the gate, and walk slightly to either side—the center path (正中) is reserved for the kami.',
    hotspots: [
      {
        id: 'kasagi',
        labelJp: '笠木',
        reading: 'かさぎ',
        romaji: 'kasagi',
        meaning: 'Curved upper lintel beam',
        tip: 'Painted vermilion historically to protect wood and symbolize renewal.',
        position: [0, 0.72, 0.06],
      },
    ],
  },
  {
    slug: 'notebook',
    aliases: ['notebook', 'book', 'journal', 'diary', 'textbook', 'ノート', '本'],
    objectName: 'Study Notebook',
    japaneseLabel: 'ノート',
    reading: 'のーと',
    romaji: 'nōto',
    meaning: 'Grid-ruled study notebook',
    culturalNote:
      'Japanese stationery prizes calm grid spacing (方眼紙) that aligns kanji radicals cleanly and keeps margin notes crisp beside dialogue lines.',
    etiquetteTip:
      'Keep your own handwritten register column: Casual · Polite · Keigo side by side.',
    hotspots: [
      {
        id: 'pages',
        labelJp: '方眼紙',
        reading: 'ほうがんし',
        romaji: 'hōganshi',
        meaning: 'Fine dot-grid paper',
        tip: 'Ideal for practicing balanced kanji proportions and ruby readings.',
        position: [0.16, 0.14, 0.08],
      },
    ],
  },
  {
    slug: 'smartphone',
    aliases: ['phone', 'smartphone', 'mobile', 'スマホ', '携帯'],
    objectName: 'Smartphone',
    japaneseLabel: 'スマホ',
    reading: 'すまほ',
    romaji: 'sumaho',
    meaning: 'Everyday smartphone',
    culturalNote:
      'Younger speakers frequently use short LINE messages with stickers (スタンプ) to soften tone and avoid sounding abrupt or overly stiff.',
    etiquetteTip:
      'In meetings, keep phones face down on silent mode; on trains, avoid talking on calls completely.',
    hotspots: [
      {
        id: 'screen',
        labelJp: '画面',
        reading: 'がめん',
        romaji: 'gamen',
        meaning: 'Display screen',
        tip: 'Avoid walking while staring at your screen (歩きスマホ) inside stations.',
        position: [0, 0.34, 0.08],
      },
    ],
  },
  {
    slug: 'briefcase',
    aliases: ['briefcase', 'bag', 'work bag', 'business bag', 'かばん', '鞄'],
    objectName: 'Business Briefcase',
    japaneseLabel: 'ビジネス鞄',
    reading: 'びじねすかばん',
    romaji: 'bijinesu kaban',
    meaning: 'Structured commuter briefcase',
    culturalNote:
      'Classic commuter bags stand upright beside your chair leg during client meetings—never placed on top of the conference table.',
    etiquetteTip:
      'In job interviews, set your bag neatly on the floor right beside your chair after you are invited to sit.',
    hotspots: [
      {
        id: 'body',
        labelJp: '自立型',
        reading: 'じりつがた',
        romaji: 'jiritsugata',
        meaning: 'Self-standing base design',
        tip: 'Designed so your bag stays upright and tidy during formal visits.',
        position: [0, 0.25, 0.12],
      },
    ],
  },
];

export function normalizeObjectSlug(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9\u3040-\u30ff\u4e00-\u9faf]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 60);
}

export function findCuratedObject(query: string): CuratedObjectMeta | undefined {
  const q = query.trim().toLowerCase();
  if (!q) return undefined;
  return CURATED_OBJECTS.find(
    (obj) =>
      obj.slug === q ||
      obj.objectName.toLowerCase() === q ||
      obj.japaneseLabel === query.trim() ||
      obj.aliases.some((alias) => alias.toLowerCase() === q || q.includes(alias.toLowerCase()))
  );
}

export function curatedMetaToBlueprint(meta: CuratedObjectMeta): Object3DBlueprint {
  return {
    slug: meta.slug,
    objectName: meta.objectName,
    japaneseLabel: meta.japaneseLabel,
    reading: meta.reading,
    romaji: meta.romaji,
    meaning: meta.meaning,
    culturalNote: meta.culturalNote,
    etiquetteTip: meta.etiquetteTip,
    sourceTier: 'curated',
    parts: [],
    hotspots: meta.hotspots,
  };
}
