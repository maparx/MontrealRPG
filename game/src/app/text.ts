import en from "../../content/text/en.json";
import fr from "../../content/text/fr.json";

export type TextKey = keyof typeof en;

const TEXTS: Record<"en" | "fr", Record<TextKey, string>> = { en, fr };

/** The first language the player prefers that the game has, or English. */
export function chooseLanguage(preferred: readonly string[]): "en" | "fr" {
  for (const tag of preferred) {
    const language = tag.toLowerCase().split("-")[0];
    if (language === "en" || language === "fr") return language;
  }
  return "en";
}

export function text(language: "en" | "fr", key: TextKey): string {
  return TEXTS[language][key];
}
