#!/usr/bin/env python3
"""Jämför två byggen av sajten sida för sida: sidjamforelse.py <före> <efter>

Hämtar samma adresser på alla fyra språk från båda, tar bort filnamn och
skript och visar vad som skiljer. Faller bara om en sida slutat svara; att
innehållet ändrats är ofta meningen, och då visar listan var.
"""
import difflib, re, sys, urllib.error, urllib.request
from concurrent.futures import ThreadPoolExecutor

SPRAK = ("sv", "en", "de", "es")
PRODUKTER = ("CP96SDB50-200C", "CD85N20-50-B", "SMC-RB1006", "0822393010", "FESTO-153160", "SMC-D-M9B", "TU0604BU-20")
GUIDER = ("cylinderkraft-tabell", "motsvarigheter-mellan-fabrikat", "iso-15552-iso-6432-iso-21287")
SIDOR = ["", "/products", "/products?category=cylinder", "/products?category=valve&brand=festo", "/products?brand=smc",
         "/products?category=fitting", "/chat", "/replace", "/configure", "/configurator", "/configurator/cp96",
         "/configurator/dsbc", "/configurator/kq2", "/configurator/mxs", "/advisor", "/guider", "/verktyg/cylinderkraft",
         "/om-oss", "/kontakt", "/privacy", "/terms", "/plc", "/compare", "/machine-builder", "/shopping-list", "/login",
         "/signup", "/finns-inte", "/motsvarighet/CP96SDB50-200C", "/motsvarighet/CD85N20-50-B",
         *(f"/product/{p}" for p in PRODUKTER), *(f"/guider/{g}" for g in GUIDER)]


def rensa(t):
    t = re.sub(r'<link[^>]*(?:modulepreload|rel="preload")[^>]*>', "", t)
    t = re.sub(r"<script(?![^>]*ld\+json)[^>]*>.*?</script>", "", t, flags=re.S)
    t = re.sub(r"/assets/([\w.$-]+?)-[\w-]{8}\.\w+", r"/assets/\1", t)
    return re.sub(r">\s*<", ">\n<", t).split("\n")


def hamta(adress):
    for _ in range(3):
        try:
            with urllib.request.urlopen(urllib.request.Request(adress, headers={"User-Agent": "prov"}), timeout=40) as r:
                return r.status, r.read().decode("utf-8", "replace")
        except urllib.error.HTTPError as e:
            return e.code, e.read().decode("utf-8", "replace")
        except Exception as e:  # nätfel: ett nytt försök
            fel = str(e)
    return 0, fel


def main():
    fore, efter = (a.rstrip("/") for a in sys.argv[1:3])
    sidor = [f"/{s}{v}" for s in SPRAK for v in SIDOR]
    with ThreadPoolExecutor(8) as pool:
        a = list(pool.map(lambda s: hamta(fore + s), sidor))
        b = list(pool.map(lambda s: hamta(efter + s), sidor))
    trasiga = [(s, x[0], y[0]) for s, x, y in zip(sidor, a, b) if y[0] in (0, *range(500, 600)) or (x[0] == 200 and y[0] != 200)]
    andrade = []
    for s, x, y in zip(sidor, a, b):
        rader = [r for r in difflib.unified_diff(rensa(x[1]), rensa(y[1]), lineterm="", n=0) if r[:1] in "+-" and r[:3] not in ("+++", "---")]
        if rader:
            andrade.append((s, rader))
    print(f"## {len(sidor)} sidor: {len(sidor) - len(andrade)} lika, {len(andrade)} ändrade, {len(trasiga)} trasiga\n")
    for s, x, y in trasiga:
        print(f"- ❌ {s}: {x} före, {y} efter")
    for s, rader in andrade[:12]:
        print(f"\n**{s}** ({len(rader)} rader)\n```diff")
        print("\n".join(r[:220] for r in rader[:6]) + "\n```")
    sys.exit(1 if trasiga else 0)


if __name__ == "__main__":
    main()
