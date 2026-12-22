/// <reference lib="deno.ns" />
import { assertEquals } from "jsr:@std/assert@1";
import { inloggningsfel, internAdress } from "../src/lib/inloggningsfel.ts";

Deno.test("fel lösenord sägs på besökarens språk, inte Supabases engelska", () => {
  const fel = { code: "invalid_credentials", message: "Invalid login credentials" };
  assertEquals(inloggningsfel(fel, "sv"), "Fel e-post eller lösenord.");
  assertEquals(inloggningsfel(fel, "de"), "E-Mail-Adresse oder Passwort ist falsch.");
});

Deno.test("ett okänt fel visar aldrig bibliotekets text", () => {
  assertEquals(inloggningsfel({ message: "AuthApiError: xyz" }, "en"), "That did not work. Try again or email info@maskinval.se.");
});

Deno.test("redirect får bara gå till en sida på sajten", () => {
  assertEquals(internAdress("/sv/orders"), "/sv/orders");
  assertEquals(internAdress("//ond.se"), null);
  assertEquals(internAdress("/\\ond.se"), null);
  assertEquals(internAdress("https://ond.se"), null);
  assertEquals(internAdress(undefined), null);
});
