// Удаляет эмодзи (включая флаги, оттенки кожи и составные эмодзи) из текста,
// который приходит от ИИ. Вместе с эмодзи убирается один пробел после него.
const EMOJI_RE =
  /(?:[\p{Extended_Pictographic}\p{Emoji_Modifier}\p{Regional_Indicator}]|\u{FE0F}|\u{200D}|\u{20E3})+ ?/gu;

export function stripEmoji(text: string): string {
  return text.replace(EMOJI_RE, '').replace(/[ \t]+$/gm, '');
}
