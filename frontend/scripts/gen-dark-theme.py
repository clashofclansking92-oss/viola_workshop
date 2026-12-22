"""Genera il blocco CSS del tema scuro dalla palette di Tailwind (theme.css)."""
# Uso (dalla cartella frontend): python scripts/gen-dark-theme.py node_modules/tailwindcss/theme.css src/theme-dark.css
import re, sys
theme, out = sys.argv[1], sys.argv[2]
vals = dict(re.findall(r"--color-([a-z]+-\d+):\s*([^;]+);", open(theme, encoding="utf-8").read()))
STEPS = [50, 100, 200, 300, 400, 500, 600, 700, 800, 900, 950]
HUES = ["blue", "red", "green", "amber", "orange", "purple", "teal", "indigo", "emerald"]
# Neutri: sfondi chiari -> scuri, testi scuri -> chiari (non una semplice inversione:
# i bordi restano visibili sulle schede).
NEUTRAL = {50: 950, 100: 800, 200: 700, 300: 600, 400: 500, 500: 400, 600: 300, 700: 200, 800: 100, 900: 50, 950: 50}
HUE = {50: 950, 100: 900, 200: 800, 300: 700, 400: 600, 500: 500, 600: 400, 700: 300, 800: 200, 900: 100, 950: 50}

def block(mapping_for):
    lines = []
    for hue, mapping in mapping_for:
        for s in STEPS:
            lines.append(f"  --color-{hue}-{s}: {vals[f'{hue}-{mapping[s]}']};")
    return lines

dark = block([("slate", NEUTRAL)] + [(h, HUE) for h in HUES])
dark.append(f"  --color-white: {vals['slate-900']};")
orig = block([("slate", {s: s for s in STEPS})] + [(h, {s: s for s in STEPS}) for h in HUES])
orig.append("  --color-white: #fff;")

css = ["/* === Tema scuro (generato da scripts/gen-dark-theme.py, non modificare a mano) ===",
       "   Con la classe .dark su <html> la scala dei colori viene rimappata: sfondi chiari",
       "   diventano scuri e testi scuri diventano chiari, senza classi dark: nei componenti.",
       "   .theme-fixed (barra laterale) e la stampa mantengono i colori originali. */",
       ".dark {", "  color-scheme: dark;", *dark, "}",
       ".dark .theme-fixed {", "  color-scheme: dark;", *orig, "}",
       "@media print {", "  .dark {", "    color-scheme: light;", *["  " + l for l in orig], "  }", "}",
       "/* === Fine tema scuro === */"]
open(out, "w", encoding="utf-8").write("\n".join(css) + "\n")
print(len(dark), "variabili")
