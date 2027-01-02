#!/usr/bin/env python3
"""Kontrollerar att maskinval.se fungerar för en besökare, utan att skriva något.

Körs var tredje timme och efter varje driftsättning (.github/workflows/drift.yml).
Slutkod 1 när något är fel, så att GitHub mejlar. Varje kontroll motsvarar
något som har gått sönder eller som skulle kosta en order om det gjorde det.

Körs också mot varje ändring innan den släpps (prov.yml): en ny rubrik på
cylindersidan gav falskt larm 2027-01-02, för att kontrollen sökte den gamla.

    python3 scripts/driftkontroll.py [http://localhost:5172]
"""
import json
import re
import sys
import time
import urllib.error
import urllib.request

BAS = (sys.argv[1] if len(sys.argv) > 1 else "https://maskinval.se").rstrip("/")
fel: list[str] = []
varningar: list[str] = []


class IngenOmdirigering(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, *_):
        return None


OPPNARE = urllib.request.build_opener(IngenOmdirigering)


def hamta(sokvag: str, forsok: int = 3) -> tuple[int, str, str, float]:
    """Status, sidans text, omdirigeringens mål och tiden. Nätfel prövas om."""
    for n in range(forsok):
        start = time.time()
        try:
            req = urllib.request.Request(BAS + sokvag, headers={"User-Agent": "maskinval-driftkontroll/1.0"})
            with OPPNARE.open(req, timeout=40) as r:
                return r.status, r.read().decode("utf-8", "replace"), "", time.time() - start
        except urllib.error.HTTPError as e:
            if e.code < 500 or n == forsok - 1:
                return e.code, "", e.headers.get("location", ""), time.time() - start
        except Exception as e:  # noqa: BLE001 -- tidsgräns, avbruten anslutning
            if n == forsok - 1:
                return 0, str(e), "", time.time() - start
        time.sleep(5 * (n + 1))
    return 0, "", "", 0.0


def krav(villkor: bool, text: str) -> None:
    print(("✅ " if villkor else "❌ ") + text)
    if not villkor:
        fel.append(text)


def sida(sokvag: str, *maste_ha: str, status: int = 200) -> str:
    kod, h, _, tid = hamta(sokvag)
    saknas = [m for m in maste_ha if m not in h]
    krav(kod == status and not saknas, f"{sokvag} {kod} på {tid:.1f} s" + (f", saknar {saknas}" if saknas else ""))
    if tid > 6:
        varningar.append(f"{sokvag} tog {tid:.1f} s")
    return h


def main() -> None:
    sida("/sv", "Beskriv vad den ska göra", "application/ld+json")
    for l in ("en", "de", "es"):
        sida(f"/{l}", f'lang="{l}"')
    sida("/sv/products?category=cylinder", "Pneumatikcylindrar", "CP96SDB32")
    sida("/sv/guider", "guider/")
    sida("/sv/machine-builder")
    sida("/sv/shopping-list")
    sida("/sv/terms")

    # Köpsidan: pris, köpknapp och giltig produktdata.
    h = sida("/sv/product/CP96SDB32-100C", "inkl. moms", "Lägg i korg", "Motsvarigheter i andra fabrikat")
    data = [json.loads(x) for x in re.findall(r'<script type="application/ld\+json">(.*?)</script>', h, re.S)]
    produkt = next((d for d in data if d.get("@type") == "Product"), {})
    krav(produkt.get("mpn") == "CP96SDB32-100C", "produktdatan har tillverkarens artikelnummer")

    # Seriesidan ska vara färdig från servern (38 ord före 2027-01-01).
    h = sida("/sv/configurator/cp96", "Artiklar och priser", "CP96SDB100-125C")
    krav(h.count("/product/CP96") > 60, "seriesidan listar artiklarna")

    # Gäller bara den riktiga domänen (src/server.ts). Reglerna provas i tests/kanon.test.ts.
    for fran, till in () if BAS != "https://maskinval.se" else (("/", "/sv"), ("/sv/", "/sv"), ("/sv/product/RB1006", "/sv/product/SMC-RB1006"), ("/sv/product/RA/8032/M/100", "/sv/product/RA%2F8032%2FM%2F100")):
        kod, _, mal, _ = hamta(fran)
        krav(kod == 301 and mal.endswith(till), f"{fran} leder till {till} ({kod} {mal})")
    sida("/sv/product/FINNS-INTE-1", status=404)

    # Sajtkartan: alla delar går att läsa och innehåller adresser.
    kod, index, _, _ = hamta("/sitemap.xml")
    delar = re.findall(r"<loc>https://maskinval\.se(/sitemaps/[^<]+)</loc>", index)
    krav(kod == 200 and len(delar) >= 16, f"sajtkartan har {len(delar)} delar")
    antal = 0
    for d in delar[:5]:
        antal += hamta(d)[1].count("<url>")
    krav(antal > 1500, f"de svenska delarna har {antal} adresser")

    # Katalogen som sökningen och korgen läser.
    kod, k, _, _ = hamta("/katalog.json?sprak=sv")
    krav(kod == 200 and len(k) > 500_000, f"katalogfilen {kod}, {len(k) // 1000} kB")
    dagspris = k.count('"dagspris":true')
    print(f"ℹ️  {dagspris} artiklar har dagspris")
    if dagspris < 100:
        varningar.append(f"bara {dagspris} artiklar har dagspris: uppgiften Dagspriset har inte läst RS på tre dygn")

    for v in varningar:
        print(f"::warning::{v}")
    print(f"\n{len(fel)} fel, {len(varningar)} varningar")
    if fel:
        print("\n".join(f"::error::{f}" for f in fel))
        sys.exit(1)


if __name__ == "__main__":
    main()
