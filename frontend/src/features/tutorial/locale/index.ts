import { uiBn } from "./ui-bn";

export type QuestLanguage = "en" | "bn";

const formats = { en: new Intl.NumberFormat("en-BD"), bn: new Intl.NumberFormat("bn-BD") };

export function questCopy(language: QuestLanguage) {
  const bn = language === "bn";
  return {
    bn,
    t: (english: keyof typeof uiBn) => (bn ? uiBn[english] : english),
    number: (value: number) => formats[language].format(value),
  };
}

export function normalizeQuestDigits(value: string) {
  return value.replace(/[০-৯]/g, (digit) => String(digit.charCodeAt(0) - 0x09e6));
}
