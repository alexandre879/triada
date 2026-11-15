"""Compile backend/locale/*/LC_MESSAGES/*.po → .mo without needing GNU gettext installed."""
import ast
import struct
from pathlib import Path

from django.conf import settings
from django.core.management.base import BaseCommand


def parse_po(text: str) -> dict[str, str]:
    """Minimal .po reader: msgid/msgstr pairs with multi-line strings (no plurals/contexts)."""
    entries, key, buf = {}, None, {'msgid': [], 'msgstr': []}

    def flush():
        msgid, msgstr = ''.join(buf['msgid']), ''.join(buf['msgstr'])
        if buf['msgid'] or msgid == '':
            if msgstr:
                entries[msgid] = msgstr
        buf['msgid'], buf['msgstr'] = [], []

    for raw in text.splitlines():
        line = raw.strip()
        if not line or line.startswith('#'):
            continue
        if line.startswith('msgid '):
            if key == 'msgstr':
                flush()
            key, line = 'msgid', line[6:]
        elif line.startswith('msgstr '):
            key, line = 'msgstr', line[7:]
        if key and line.startswith('"'):
            buf[key].append(ast.literal_eval(line))
    flush()
    return entries


def write_mo(entries: dict[str, str], path: Path) -> None:
    keys = sorted(entries)
    ids = [k.encode() for k in keys]
    strs = [entries[k].encode() for k in keys]
    header = 7 * 4
    key_table = header
    value_table = key_table + len(keys) * 8
    data_start = value_table + len(keys) * 8
    offsets, data = [], b''
    for s in ids:
        offsets.append((len(s), data_start + len(data)))
        data += s + b'\0'
    for s in strs:
        offsets.append((len(s), data_start + len(data)))
        data += s + b'\0'
    out = struct.pack('<7I', 0x950412DE, 0, len(keys), key_table, value_table, 0, 0)
    for length, offset in offsets:
        out += struct.pack('<2I', length, offset)
    path.write_bytes(out + data)


class Command(BaseCommand):
    help = 'Compile the project .po translation files to .mo (pure Python).'

    def handle(self, *args, **opts):
        for base in settings.LOCALE_PATHS:
            for po in Path(base).glob('*/LC_MESSAGES/*.po'):
                entries = parse_po(po.read_text(encoding='utf-8'))
                write_mo(entries, po.with_suffix('.mo'))
                self.stdout.write(self.style.SUCCESS(f'{po.relative_to(settings.BASE_DIR)}: {len(entries) - 1} strings'))
