/**
 * Supabases felkoder vid inloggning och registrering, på besökarens språk.
 * Förut visades bibliotekets engelska text rakt av ("Invalid login
 * credentials") för en svensk kund.
 */
import { oversatt } from "./oversatt.ts";

type Fel = { code?: string; message?: string } | null | undefined;

export function inloggningsfel(fel: Fel, locale: string): string {
  const m = `${fel?.code ?? ""} ${fel?.message ?? ""}`.toLowerCase();
  if (/invalid_credentials|invalid login/.test(m)) return oversatt(locale, "Fel e-post eller lösenord.", "Wrong email or password.");
  if (/email_not_confirmed|not confirmed/.test(m)) return oversatt(locale, "E-postadressen är inte bekräftad än. Klicka på länken i mejlet vi skickade.", "The email address is not confirmed yet. Click the link in the email we sent.");
  if (/user_already_exists|already registered/.test(m)) return oversatt(locale, "Det finns redan ett konto med den e-postadressen. Logga in i stället.", "There is already an account with that email address. Log in instead.");
  if (/weak_password|password should/.test(m)) return oversatt(locale, "Lösenordet är för enkelt. Använd minst 8 tecken.", "The password is too simple. Use at least 8 characters.");
  if (/rate_limit|too many|security purposes/.test(m)) return oversatt(locale, "För många försök. Vänta en minut och försök igen.", "Too many attempts. Wait a minute and try again.");
  if (/failed to fetch|network/.test(m)) return oversatt(locale, "Ingen kontakt med servern. Kontrollera uppkopplingen och försök igen.", "No contact with the server. Check your connection and try again.");
  return oversatt(locale, "Det gick inte. Försök igen eller mejla info@maskinval.se.", "That did not work. Try again or email info@maskinval.se.");
}

/** Bara en sida på den här sajten: ?redirect=//ond.se ska inte skicka iväg kunden. */
export function internAdress(v: string | undefined): string | null {
  return v && /^\/(?![/\\])/.test(v) ? v : null;
}
