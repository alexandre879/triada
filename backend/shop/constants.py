"""Catalogue vocabularies shared with the frontend (loaded from seed/catalog.json)."""
import json
from pathlib import Path

_CATALOG = json.loads((Path(__file__).parent / 'seed' / 'catalog.json').read_text(encoding='utf-8'))

COLOR_KEYS: list[str] = list(_CATALOG['colors'])
COLOR_NAMES: dict[str, dict[str, str]] = _CATALOG['colors']
CATEGORY_CHOICES = [(c['id'], c['ka']) for c in _CATALOG['categories']]
CATEGORIES: list[dict] = _CATALOG['categories']  # [{id, ka, en}] in display order

# Illustration types drawn by the frontend (src/art.js)
ART_CHOICES = [
    ('belt', 'ქამარი'), ('beltCroc', 'ქამარი (კროკო)'), ('beltBuffalo', 'ქამარი (კამეჩის)'),
    ('wallet', 'საფულე'), ('walletCroc', 'საფულე (კროკო)'), ('walletLong', 'გრძელი საფულე'),
    ('cardholder', 'ბარათის ქეისი'), ('passport', 'პასპორტის ყდა'), ('keychain', 'ბრელოკი'),
    ('bag', 'ჩანთა'), ('nardi', 'ნარდი'), ('nardiCustom', 'ნარდი (გრავირებით)'), ('giftset', 'ნაკრები'),
]
BADGES = ['promo', 'new', 'bestseller', 'gift']
# product codes (Product.code): category prefix + a running number, e.g. BLT-1001
CODE_PREFIX = {'belts': 'BLT', 'wallets': 'WLT', 'accessories': 'ACC', 'nardi': 'NRD', 'bags': 'BAG', 'sets': 'SET'}
ENGRAVING_FONTS = ['classic', 'modern', 'block']
