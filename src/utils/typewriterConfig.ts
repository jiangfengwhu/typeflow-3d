import type {
  FontOption,
  InkColorId,
  InkOption,
  InlineEmojiItem,
  PaperTheme,
  SoundProfile,
  StampItem,
  TypewriterNote,
  TypewriterSettings,
} from '../types/typewriter';

export const MAX_CHAR_LIMIT = 3000;

export const RAINBOW_RIBBON_COLORS: string[] = [
  '#8e142e', // deep vintage crimson
  '#9a3b0c', // rich burnt sienna
  '#725204', // deep antique ochre
  '#0f4f38', // deep botanical teal
  '#10326b', // deep cobalt ink
  '#421c68', // deep mulberry indigo
  '#7d1649', // deep rose magenta
];

export const NIGHT_CARD_RAINBOW_COLORS: string[] = [
  '#ff8fa3',
  '#ffb570',
  '#f5d47a',
  '#7cd9b6',
  '#8ab8ff',
  '#c9a0ff',
  '#f79ad3',
];

export const INK_OPTIONS: InkOption[] = [
  {
    id: 'rainbow',
    name: '彩虹色带',
    enName: 'Rainbow',
    color: '#7d1649',
    nightColor: '#66113b',
    dotColors: ['#7ec845', '#2a2127', '#c2434c'],
    isRainbow: true,
  },
  {
    id: 'carbon',
    name: '炭黑经典',
    enName: 'Carbon Ink',
    color: '#140e12',
    nightColor: '#0f0a0e',
    dotColors: ['#7ec845', '#2a2127', '#b9444c'],
  },
  {
    id: 'prussian',
    name: '普鲁士蓝',
    enName: 'Prussian Blue',
    color: '#0f2854',
    nightColor: '#0b1e42',
    dotColors: ['#2b60a8', '#1d457d', '#163561'],
  },
  {
    id: 'burgundy',
    name: '勃艮第红',
    enName: 'Burgundy',
    color: '#6b1228',
    nightColor: '#540c1e',
    dotColors: ['#bd3554', '#982540', '#781b31'],
  },
  {
    id: 'forest',
    name: '松烟墨绿',
    enName: 'Forest Moss',
    color: '#113d2c',
    nightColor: '#0b2c1f',
    dotColors: ['#2f7a5c', '#236047', '#1a4936'],
  },
  {
    id: 'sepia',
    name: '焦糖胡桃',
    enName: 'Sepia Walnut',
    color: '#4e2a10',
    nightColor: '#3a1d09',
    dotColors: ['#9f6037', '#7f4a28', '#63381c'],
  },
  {
    id: 'violet',
    name: '暮色紫罗',
    enName: 'Plum Violet',
    color: '#3f1c59',
    nightColor: '#2e1244',
    dotColors: ['#8852ad', '#6c3b8e', '#522a6e'],
  },
];

export const FONT_OPTIONS: FontOption[] = [
  {
    id: 'courier-type',
    name: 'Courier Type',
    nativeName: '经典打字机',
    category: 'en',
    family: '"Courier New", Courier, "Songti SC", "STSong", "SimSun", monospace',
    previewText: 'This App is so cool! 纸间落墨',
    letterSpacing: '0.02em',
    lineHeight: 1.56,
    fontSizePx: 17,
    fontWeight: 500,
    cjkWidthFactor: 1.04,
    latinWidthFactor: 0.61,
  },
  {
    id: 'monaco-mono',
    name: 'Studio Mono',
    nativeName: '现代等宽体',
    category: 'en',
    family: '"SF Mono", Menlo, Monaco, Consolas, "PingFang SC", "Microsoft YaHei", monospace',
    previewText: 'Write & save notes · 灵感便签',
    letterSpacing: '0.01em',
    lineHeight: 1.58,
    fontSizePx: 16,
    fontWeight: 500,
    cjkWidthFactor: 1.02,
    latinWidthFactor: 0.6,
  },
  {
    id: 'editorial-serif',
    name: 'Editorial Serif',
    nativeName: '优雅衬线体',
    category: 'en',
    family: 'Georgia, Baskerville, "Times New Roman", "Songti SC", serif',
    previewText: 'Begin a quiet letter · 见字如面',
    letterSpacing: '0.015em',
    lineHeight: 1.62,
    fontSizePx: 17.5,
    fontWeight: 400,
    cjkWidthFactor: 1.0,
    latinWidthFactor: 0.52,
  },
  {
    id: 'swiss-sans',
    name: 'Swiss Clean',
    nativeName: '极简无衬线',
    category: 'en',
    family: '-apple-system, BlinkMacSystemFont, "Helvetica Neue", "PingFang SC", sans-serif',
    previewText: 'Clean modern notes · 轻盈记录',
    letterSpacing: '0.01em',
    lineHeight: 1.6,
    fontSizePx: 16.5,
    fontWeight: 400,
    cjkWidthFactor: 1.0,
    latinWidthFactor: 0.53,
  },
  {
    id: 'zh-fangsong',
    name: 'FangSong Type',
    nativeName: '复古仿宋体',
    category: 'zh',
    family: '"FangSong", "STFangsong", "仿宋", "Songti SC", "Courier New", serif',
    previewText: '春风十里，不如在纸上敲下一行字。',
    letterSpacing: '0.06em',
    lineHeight: 1.68,
    fontSizePx: 18,
    fontWeight: 500,
    cjkWidthFactor: 1.06,
    latinWidthFactor: 0.56,
  },
  {
    id: 'zh-songti',
    name: 'Songti Literary',
    nativeName: '书卷宋体',
    category: 'zh',
    family: '"Songti SC", "STSong", "Noto Serif CJK SC", "SimSun", Georgia, serif',
    previewText: '一盏孤灯，一页素纸，字字有回响。',
    letterSpacing: '0.04em',
    lineHeight: 1.68,
    fontSizePx: 17.5,
    fontWeight: 500,
    cjkWidthFactor: 1.04,
    latinWidthFactor: 0.54,
  },
  {
    id: 'zh-kaiti',
    name: 'Kaiti Brush',
    nativeName: '手写楷体',
    category: 'zh',
    family: '"Kaiti SC", "STKaiti", "KaiTi", "楷体", "BiauKai", Georgia, serif',
    previewText: '慢下来，听每一次敲击落纸的声音。',
    letterSpacing: '0.05em',
    lineHeight: 1.72,
    fontSizePx: 19,
    fontWeight: 400,
    cjkWidthFactor: 1.05,
    latinWidthFactor: 0.54,
  },
  {
    id: 'zh-heiti',
    name: 'Heiti Crisp',
    nativeName: '俐落黑体',
    category: 'zh',
    family: '"PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", "Noto Sans CJK SC", sans-serif',
    previewText: '今天也要把好点子好好存下来。',
    letterSpacing: '0.03em',
    lineHeight: 1.64,
    fontSizePx: 16.5,
    fontWeight: 500,
    cjkWidthFactor: 1.03,
    latinWidthFactor: 0.55,
  },
];

export const PAPER_THEMES: PaperTheme[] = [
  {
    id: 'blush',
    name: '樱雾棉纸',
    enName: 'Cotton Blush',
    texture: 'cotton',
    textureLabel: '手工棉浆肌理',
    paperBg: '#dab6ca',
    paperGradient: 'linear-gradient(180deg, #e5c6d8 0%, #dab6ca 55%, #cea4bc 100%)',
    paperInk: '#251e23',
    paperMuted: '#725f6a',
    carriageTop: '#f5e4ee',
    carriageBottom: '#d4b8c8',
    carriageBorder: '#c1a1b4',
    keyboardBg: '#e3e4e7',
    keyBg: '#252629',
    keySpecialBg: '#1f2023',
    keyText: '#ecebe7',
    toolbarBg: '#dedce0',
    speckleColor: 'rgba(62, 42, 54, 0.24)',
    navBg: '#cea4bc',
  },
  {
    id: 'cream',
    name: '莱妮纹纸',
    enName: 'Linen Cream',
    texture: 'linen',
    textureLabel: '复古水彩压纹',
    paperBg: '#ede4d2',
    paperGradient: 'linear-gradient(180deg, #f3ecdc 0%, #ebe1cd 55%, #e1d5bc 100%)',
    paperInk: '#26211a',
    paperMuted: '#7f7465',
    carriageTop: '#f8f3e8',
    carriageBottom: '#dbd1bd',
    carriageBorder: '#c5baa3',
    keyboardBg: '#e5e3de',
    keyBg: '#252629',
    keySpecialBg: '#1f2023',
    keyText: '#ecebe7',
    toolbarBg: '#e0ddd7',
    speckleColor: 'rgba(72, 56, 36, 0.18)',
    navBg: '#e1d5bc',
  },
  {
    id: 'kraft',
    name: '牛皮纤维',
    enName: 'Fibrous Kraft',
    texture: 'kraft',
    textureLabel: '粗犷植物纤维',
    paperBg: '#d8c0a3',
    paperGradient: 'linear-gradient(180deg, #dfc9ae 0%, #d4bb9b 55%, #c7ab88 100%)',
    paperInk: '#2b2016',
    paperMuted: '#6f5942',
    carriageTop: '#e9d8c4',
    carriageBottom: '#c7ad8f',
    carriageBorder: '#b09576',
    keyboardBg: '#dfd9d0',
    keyBg: '#252629',
    keySpecialBg: '#1f2023',
    keyText: '#ecebe7',
    toolbarBg: '#d9d2c8',
    speckleColor: 'rgba(76, 48, 22, 0.24)',
    navBg: '#c7ab88',
  },
  {
    id: 'mist',
    name: '方格手账',
    enName: 'Mist Grid',
    texture: 'grid',
    textureLabel: '精细方格纸纹',
    paperBg: '#d5dfe4',
    paperGradient: 'linear-gradient(180deg, #e0e8ec 0%, #d3dde2 55%, #c6d2d9 100%)',
    paperInk: '#1c2429',
    paperMuted: '#5f707a',
    carriageTop: '#ecf1f4',
    carriageBottom: '#c1cdd4',
    carriageBorder: '#aab9c2',
    keyboardBg: '#dde2e5',
    keyBg: '#252629',
    keySpecialBg: '#1f2023',
    keyText: '#ecebe7',
    toolbarBg: '#d6dce0',
    speckleColor: 'rgba(30, 48, 60, 0.16)',
    navBg: '#c6d2d9',
  },
  {
    id: 'lavender',
    name: '信笺横纹',
    enName: 'Ruled Lilac',
    texture: 'ruled',
    textureLabel: '古典横线信笺',
    paperBg: '#dcd5e8',
    paperGradient: 'linear-gradient(180deg, #e6e0f1 0%, #d9d1e7 55%, #ccc2de 100%)',
    paperInk: '#221d2d',
    paperMuted: '#6f6484',
    carriageTop: '#f2eef9',
    carriageBottom: '#c9bfda',
    carriageBorder: '#b3a7c9',
    keyboardBg: '#e1dfe6',
    keyBg: '#252629',
    keySpecialBg: '#1f2023',
    keyText: '#ecebe7',
    toolbarBg: '#dad7e0',
    speckleColor: 'rgba(52, 40, 78, 0.16)',
    navBg: '#ccc2de',
  },
];

export const INLINE_EMOJIS: InlineEmojiItem[] = [
  { id: 'sparkle', emoji: '✨', name: '星光' },
  { id: 'sakura', emoji: '🌸', name: '樱花' },
  { id: 'moon', emoji: '🌙', name: '弯月' },
  { id: 'butterfly', emoji: '🦋', name: '蓝蝶' },
  { id: 'ribbon', emoji: '🎀', name: '蝴蝶结' },
  { id: 'strawberry', emoji: '🍓', name: '草莓' },
  { id: 'bear', emoji: '🧸', name: '小熊' },
  { id: 'clover', emoji: '🍀', name: '幸运草' },
  { id: 'letter', emoji: '💌', name: '情书' },
  { id: 'coffee', emoji: '☕', name: '咖啡' },
  { id: 'cat', emoji: '🐱', name: '猫咪' },
  { id: 'tulip', emoji: '🌷', name: '郁金香' },
  { id: 'heart', emoji: '🤍', name: '白心' },
  { id: 'fire', emoji: '🔥', name: '灵感' },
  { id: 'wave', emoji: '🌊', name: '海浪' },
  { id: 'leaf', emoji: '🍂', name: '落叶' },
  { id: 'music', emoji: '🎵', name: '音符' },
  { id: 'camera', emoji: '📷', name: '胶片' },
  { id: 'dizzy', emoji: '💫', name: '流星' },
  { id: 'bubbles', emoji: '🫧', name: '气泡' },
  { id: 'cake', emoji: '🍰', name: '蛋糕' },
  { id: 'herb', emoji: '🌿', name: '绿叶' },
  { id: 'sunflower', emoji: '🌻', name: '向日葵' },
  { id: 'rainbow', emoji: '🌈', name: '彩虹' },
];

export const SOUND_PROFILES: SoundProfile[] = [
  {
    id: 'typewriter',
    name: '复古机械打字机',
    enName: 'Vintage Typewriter',
    description: '金属撞针清脆撞击 + 卷轴回弹 + 行末铜铃叮声',
  },
  {
    id: 'creamy',
    name: '客制化麻将音',
    enName: 'Creamy Thock',
    description: '低沉温润的麻将轴体敲击，适合深夜沉浸写作',
  },
  {
    id: 'clicky',
    name: '清脆机械青轴',
    enName: 'Crisp Clicky',
    description: '干脆利落的双段式清脆反馈，节奏感极强',
  },
  {
    id: 'silent',
    name: '静音模式',
    enName: 'Silent',
    description: '关闭按键声效，保留视觉机械反馈',
  },
];

export const INLINE_STAMPS: StampItem[] = [
  { id: 'sparkle', symbol: '✨', label: '星光' },
  { id: 'flower', symbol: '🌸', label: '樱花' },
  { id: 'moon', symbol: '🌙', label: '弯月' },
  { id: 'heart', symbol: '🤍', label: '白心' },
  { id: 'coffee', symbol: '☕', label: '咖啡' },
  { id: 'pen', symbol: '✒️', label: '钢笔' },
];

export const FIRST_LINE_PROMPTS: string[] = [
  'Need a first line?',
  '今晚想在纸上留下一句什么？',
  'Write something worth keeping.',
  '听见撞针落纸的声音了吗？',
];

export const DEMO_SCRIPT_TEXT =
  'This App is so cool! ✨\nWrite and save notes in best possible ways!\n\n机械打字机的每一次敲击，\n都像把思绪印在温热的纸页上。🌙';

export const DEFAULT_SETTINGS: TypewriterSettings = {
  fontId: 'courier-type',
  paperId: 'blush',
  inkId: 'rainbow', // Default selected: Rainbow Ribbon
  soundProfile: 'typewriter',
  soundVolume: 0.78,
  nightLamp: false,
  hapticsEnabled: true,
  keyboardLang: 'zh',
};

export const SEED_NOTES: TypewriterNote[] = [];

export function getFontById(id: string): FontOption {
  for (let i = 0; i < FONT_OPTIONS.length; i += 1) {
    if (FONT_OPTIONS[i].id === id) return FONT_OPTIONS[i];
  }
  return FONT_OPTIONS[0];
}

export function getPaperById(id: string): PaperTheme {
  for (let i = 0; i < PAPER_THEMES.length; i += 1) {
    if (PAPER_THEMES[i].id === id) return PAPER_THEMES[i];
  }
  return PAPER_THEMES[0];
}

export function getInkById(id: string): InkOption {
  for (let i = 0; i < INK_OPTIONS.length; i += 1) {
    if (INK_OPTIONS[i].id === id) return INK_OPTIONS[i];
  }
  return INK_OPTIONS[0];
}

export function getSoundById(id: string): SoundProfile {
  for (let i = 0; i < SOUND_PROFILES.length; i += 1) {
    if (SOUND_PROFILES[i].id === id) return SOUND_PROFILES[i];
  }
  return SOUND_PROFILES[0];
}

/**
 * High-contrast luminous ink color for dark Night Mode static export cards (no center halo).
 */
export function getNightCardInkColor(globalIndex: number, inkId: InkColorId): string {
  const ink = getInkById(inkId);
  if (ink.isRainbow) {
    const hash = Math.sin(globalIndex * 3.17 + 11.4) * 43758.5453;
    const pick = Math.floor((hash - Math.floor(hash)) * NIGHT_CARD_RAINBOW_COLORS.length);
    return NIGHT_CARD_RAINBOW_COLORS[Math.abs(pick) % NIGHT_CARD_RAINBOW_COLORS.length];
  }
  if (inkId === 'carbon') return '#f4ebe9';
  if (inkId === 'prussian') return '#9ac0ff';
  if (inkId === 'burgundy') return '#ff9ab0';
  if (inkId === 'forest') return '#8fe0bc';
  if (inkId === 'sepia') return '#f0c397';
  if (inkId === 'violet') return '#d4b2ff';
  return '#f4ebe9';
}
