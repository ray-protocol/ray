import { nowMs as clockNowMs } from "./clock.ts";

export const LOCALE = "en-US";

const THIS_YEAR = new Intl.DateTimeFormat(LOCALE, {
  month: "short",
  day: "numeric",
  hour: "numeric",
  minute: "2-digit",
});

const OTHER_YEAR = new Intl.DateTimeFormat(LOCALE, {
  year: "numeric",
  month: "short",
  day: "numeric",
  hour: "numeric",
  minute: "2-digit",
});

const EXACT = new Intl.DateTimeFormat(LOCALE, { dateStyle: "full", timeStyle: "long" });

const INTEGER = new Intl.NumberFormat(LOCALE, { maximumFractionDigits: 0 });

const PLURAL = new Intl.PluralRules(LOCALE);

const GRAPHEMES = new Intl.Segmenter(LOCALE, { granularity: "grapheme" });

const LIST = new Intl.ListFormat(LOCALE, { type: "conjunction" });

export function formatDateTime(ms: number, nowMs: number = clockNowMs()): string {
  const sameYear = new Date(ms).getFullYear() === new Date(nowMs).getFullYear();
  return (sameYear ? THIS_YEAR : OTHER_YEAR)
    .formatToParts(ms)
    .map((part, index, parts) =>
      part.type === "literal" && parts[index - 1]?.type === "month" ? "\u00a0" : part.value,
    )
    .join("");
}

const RELATIVE = new Intl.RelativeTimeFormat(LOCALE, { numeric: "auto" });

const MINUTE = 60_000;

const HOUR = 60 * MINUTE;

const DAY = 24 * HOUR;

const capitalize = (text: string): string =>
  `${text.charAt(0).toLocaleUpperCase(LOCALE)}${text.slice(1)}`;

export function formatWhen(ms: number, nowMs: number = clockNowMs()): string {
  const ago = nowMs - ms;
  if (ago < 0 || ago >= 7 * DAY) {
    return formatDateTime(ms, nowMs);
  }
  if (ago < 45_000) {
    return "Just now";
  }
  if (ago < 45 * MINUTE) {
    return RELATIVE.format(-Math.max(1, Math.round(ago / MINUTE)), "minute");
  }
  if (ago < 22 * HOUR) {
    return RELATIVE.format(-Math.round(ago / HOUR), "hour");
  }
  const days = Math.round(
    (new Date(nowMs).setHours(0, 0, 0, 0) - new Date(ms).setHours(0, 0, 0, 0)) / DAY,
  );
  if (days === 0) {
    return RELATIVE.format(-Math.round(ago / HOUR), "hour");
  }
  return capitalize(RELATIVE.format(-days, "day"));
}

export const exactDateTime = (ms: number): string => EXACT.format(ms);

export const formatCount = (count: number): string => INTEGER.format(count);

export function plural(
  count: number,
  forms: { readonly one: string; readonly other: string },
): string {
  const form = PLURAL.select(count) === "one" ? forms.one : forms.other;
  return `${formatCount(count)}\u00a0${form}`;
}

export const formatList = (items: ReadonlyArray<string>): string => LIST.format(items);

export const seconds = (count: number): string =>
  plural(count, { one: "second", other: "seconds" });

export const shortHash = (hash: string): string => truncateMiddle(hash, 6, 4);

export function truncateMiddle(value: string, head: number, tail: number): string {
  const characters = Array.from(GRAPHEMES.segment(value), (part) => part.segment);
  return characters.length <= head + tail + 1
    ? value
    : `${characters.slice(0, head).join("")}…${characters.slice(-tail).join("")}`;
}
