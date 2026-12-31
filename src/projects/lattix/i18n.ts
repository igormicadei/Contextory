import portuguese from "./pt-br";
import type { Metadata } from "./model";

export const locales = ["en", "pt-BR"] as const;
export type Locale = (typeof locales)[number];
export type Localized<T> = Partial<Record<Locale, T>>;
export type Bilingual<T> = Record<Locale, T>;

let language: Locale = "en";
export function localeFor(value = ""): Locale {
  return /^pt(?:-|$)/i.test(value) ? "pt-BR" : "en";
}
export function useLocale(value: string): void {
  language = localeFor(value);
}
export function locale(): Locale {
  return language;
}
export function t(message: string, ...values: (string | number)[]): string {
  const translated =
    language === "pt-BR" && Object.hasOwn(portuguese, message)
      ? portuguese[message]
      : message;
  return translated.replace(
    /\{(\d+)\}/g,
    (original, index) => values[Number(index)]?.toString() ?? original,
  );
}

export function projectText(
  metadata: Metadata,
  field: "title" | "description",
  preferred = language,
): string {
  return (
    metadata.translations?.[preferred]?.[field] ??
    metadata.translations?.[preferred === "en" ? "pt-BR" : "en"]?.[field] ??
    metadata[field]
  );
}

export function projectMatches(metadata: Metadata, query: string): boolean {
  return [
    metadata.slug,
    metadata.title,
    metadata.description,
    ...locales.flatMap((key) => [
      metadata.translations?.[key]?.title,
      metadata.translations?.[key]?.description,
    ]),
  ].some((value) => value?.toLocaleLowerCase().includes(query));
}
