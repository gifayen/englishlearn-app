// app/reading-links/_types/unit.ts

export type KK = string;

/** 單字例句 */
export type VocabExample = {
  en: string;
  zh?: string;
};

/** 字彙項目（盡量寬鬆，避免實際資料缺欄位時爆錯） */
export type VocabItem = {
  word: string;
  translation?: string; // 中文釋義
  pos?: string;         // 詞性（n., v., adj., …）
  kk?: KK;              // KK 音標（如需顯示請保持原樣）
  examples?: VocabExample[];
};

/** 對話單句 */
export type DialogueLine = {
  speaker: string;
  en: string;
  zh?: string;
};

/** 對話區：常見是 group => lines[] 的結構 */
export type DialogueMap = Record<string, DialogueLine[]>;

/** 圖片分區 */
export type UnitImages = {
  dialogue?: string[];
  text?: string[];
  reading?: string[];
};

/** 一般的英/中雙語段 */
export type BilingualBlock = {
  en?: string;
  zh?: string;
  vocabulary?: VocabItem[];
};

/** Unit 主體資料 */
export type UnitData = {
  /** 方便 UI 顯示的標題（例如：Unit 01 My School Life） */
  title?: string;

  /** 對話（A/B/C… 段落） */
  dialogues?: DialogueMap;

  /** 課文(Text) 區 */
  text?: BilingualBlock;

  /** 閱讀(Reading) 區 */
  reading?: BilingualBlock;

  /** 額外練習或補充文字（若有） */
  exercise?: BilingualBlock;

  /** 本單元的字彙表（若 text/reading 也含 vocabulary，最終會彙整） */
  vocabulary?: VocabItem[];

  /** 單元相關圖片 */
  images?: UnitImages;

  /** 延伸檔（若後端已一次提供，可直接帶進 UI 合併使用） */
  ext1?: UnitData;
  ext2?: UnitData;

  /** 其他保險欄位，避免第三方內容進來時崩潰 */
  [key: string]: unknown;
};

/** 生字本儲存到 localStorage 的最小欄位 */
export type WordbookItem = Pick<VocabItem, "word" | "translation" | "pos" | "kk">;
