export type ScreenView = 'home' | 'editor' | 'studio';

export type FontCategory = 'en' | 'zh';

export interface FontOption {
  id: string;
  name: string;
  nativeName: string;
  category: FontCategory;
  family: string;
  previewText: string;
  letterSpacing: string;
  lineHeight: number;
  fontSizePx: number;
  fontWeight: number;
  cjkWidthFactor: number;
  latinWidthFactor: number;
}

export type PaperThemeId = 'blush' | 'cream' | 'kraft' | 'mist' | 'lavender';
export type PaperTextureType = 'cotton' | 'linen' | 'kraft' | 'grid' | 'ruled';

export interface PaperTheme {
  id: PaperThemeId;
  name: string;
  enName: string;
  texture: PaperTextureType;
  textureLabel: string;
  paperBg: string;
  paperGradient: string;
  paperInk: string;
  paperMuted: string;
  carriageTop: string;
  carriageBottom: string;
  carriageBorder: string;
  keyboardBg: string;
  keyBg: string;
  keySpecialBg: string;
  keyText: string;
  toolbarBg: string;
  speckleColor: string;
  navBg: string;
}

export type InkColorId =
  | 'carbon'
  | 'prussian'
  | 'burgundy'
  | 'forest'
  | 'sepia'
  | 'violet'
  | 'rainbow';

export interface InkOption {
  id: InkColorId;
  name: string;
  enName: string;
  color: string;
  nightColor: string;
  dotColors: [string, string, string];
  isRainbow?: boolean;
}

export type SoundProfileId = 'typewriter' | 'creamy' | 'clicky' | 'silent';

export interface SoundProfile {
  id: SoundProfileId;
  name: string;
  enName: string;
  description: string;
}

export interface StampItem {
  id: string;
  symbol: string;
  label: string;
}

export interface InlineEmojiItem {
  id: string;
  emoji: string;
  name: string;
}

export interface TypewriterNote {
  id: string;
  content: string;
  createdAt: number;
  updatedAt: number;
  fontId: string;
  paperId: PaperThemeId;
  inkId: InkColorId;
  nightLamp: boolean;
}

export interface TypewriterSettings {
  fontId: string;
  paperId: PaperThemeId;
  inkId: InkColorId;
  soundProfile: SoundProfileId;
  soundVolume: number;
  nightLamp: boolean;
  hapticsEnabled: boolean;
  keyboardLang: 'zh' | 'en';
}

export interface VisualLine {
  text: string;
  startIndex: number;
  endIndex: number;
  widthPx: number;
}

export interface CaretVisualPosition {
  lineIndex: number;
  xPx: number;
  totalLines: number;
}

export interface CharPhysicalInk {
  color: string;
  opacity: number;
  offsetY: number;
  rotateDeg: number;
  scale: number;
  bleedAlpha: number;
}
