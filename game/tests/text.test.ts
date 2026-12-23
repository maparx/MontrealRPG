import { expect, test } from "vitest";
import en from "../content/text/en.json";
import fr from "../content/text/fr.json";
import { chooseLanguage } from "../src/app/text.ts";

test("French and English have the same entries, all filled in", () => {
  expect(Object.keys(fr).sort()).toEqual(Object.keys(en).sort());
  for (const entry of [...Object.values(en), ...Object.values(fr)]) expect(entry.trim()).not.toBe("");
});

test("the player's first supported language is used", () => {
  expect(chooseLanguage(["es-MX", "fr-CA", "en"])).toBe("fr");
});

test("English is used when no preferred language is supported", () => {
  expect(chooseLanguage(["es", "de"])).toBe("en");
});
