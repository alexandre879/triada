"""Build the 'Triada Mtavruli' fonts used for Georgian headings and labels.

Browsers don't uppercase Georgian (text-transform has no effect on Mkhedruli), so instead of rewriting text
we ship a font in which every Mkhedruli letter (ა–ჰ, U+10D0–10FF) is drawn with its Mtavruli capital
(U+1C90–1CBF): all letters the same height. The page text stays ordinary Georgian — search engines,
copy-paste, translation and screen readers see normal words.

Source: the Georgian subsets of Noto Sans / Noto Serif Georgian in public/fonts (SIL Open Font License).
Run once after updating those files:   pip install fonttools brotli && python scripts/build-mtavruli.py

It also writes fixed-weight TTF copies for the mobile app (mobile/assets/fonts) — native apps can't use
variable WOFF2 web fonts.
"""
import shutil
from pathlib import Path

from fontTools.ttLib import TTFont
from fontTools.varLib.instancer import instantiateVariableFont

ROOT = Path(__file__).resolve().parent.parent
FONTS = ROOT / 'public' / 'fonts'
ADMIN_FONTS = ROOT / 'backend' / 'shop' / 'static' / 'shop' / 'fonts'  # the Django admin uses the same files
SOURCES = {'Sans': 'noto-sans-georgian-normal-georgian.woff2', 'Serif': 'noto-serif-georgian-normal-georgian.woff2'}
OFFSET = 0x1C90 - 0x10D0  # Mkhedruli → Mtavruli
LETTERS = list(range(0x10D0, 0x10FB)) + [0x10FD, 0x10FE, 0x10FF]

for style, filename in SOURCES.items():
    font = TTFont(FONTS / filename)
    for table in font['cmap'].tables:
        if table.isUnicode():
            for cp in LETTERS:
                if cp in table.cmap and cp + OFFSET in table.cmap:
                    table.cmap[cp] = table.cmap[cp + OFFSET]
    family = f'Triada Mtavruli {style}'
    for rec in font['name'].names:
        if rec.nameID in (1, 4, 16):
            rec.string = family
        elif rec.nameID == 6:
            rec.string = family.replace(' ', '')
    font.flavor = 'woff2'
    out = FONTS / f'triada-mtavruli-{style.lower()}.woff2'
    font.save(out)
    print('wrote', out.relative_to(ROOT))

ADMIN_FONTS.mkdir(parents=True, exist_ok=True)
for name in ['noto-sans-georgian-normal-georgian.woff2', 'triada-mtavruli-sans.woff2', 'triada-mtavruli-serif.woff2']:
    shutil.copy2(FONTS / name, ADMIN_FONTS / name)
print('copied to', ADMIN_FONTS.relative_to(ROOT))

# ---- mobile app: static TTF instances (family name = file name, which is how React Native refers to them)
APP_FONTS = ROOT / 'mobile' / 'assets' / 'fonts'
APP = [  # (source, weight, output name)
    ('triada-mtavruli-serif.woff2', 400, 'TriadaMtavruliSerif-Regular'),
    ('triada-mtavruli-sans.woff2', 600, 'TriadaMtavruliSans-SemiBold'),
    ('noto-sans-georgian-normal-georgian.woff2', 400, 'NotoSansGeorgian-Regular'),
    ('noto-sans-georgian-normal-georgian.woff2', 600, 'NotoSansGeorgian-SemiBold'),
    ('cormorant-garamond-normal-latin.woff2', 500, 'CormorantGaramond-Medium'),
]
if (ROOT / 'mobile').exists():
    APP_FONTS.mkdir(parents=True, exist_ok=True)
    for src, weight, name in APP:
        font = instantiateVariableFont(TTFont(FONTS / src), {'wght': weight})
        font.flavor = None
        font.save(APP_FONTS / f'{name}.ttf')
    print('wrote app fonts to', APP_FONTS.relative_to(ROOT))
