/*
 * Search the way people in Georgia type: in Georgian, in English, or Georgian words in Latin letters —
 * keyboard style ("qamari", "safule", "Canta": the Georgian keyboard's Latin keys) or
 * phonetic style ("kamari", "chanta", "shavi"). Product text is romanised both ways and every
 * word of the query must appear in one of the forms.
 */
const KEYBOARD = {
  ა: 'a', ბ: 'b', გ: 'g', დ: 'd', ე: 'e', ვ: 'v', ზ: 'z', თ: 't', ი: 'i', კ: 'k', ლ: 'l', მ: 'm', ნ: 'n', ო: 'o',
  პ: 'p', ჟ: 'j', რ: 'r', ს: 's', ტ: 't', უ: 'u', ფ: 'f', ქ: 'q', ღ: 'r', ყ: 'y', შ: 's', ჩ: 'c', ც: 'c', ძ: 'z',
  წ: 'w', ჭ: 'w', ხ: 'x', ჯ: 'j', ჰ: 'h'
};
const PHONETIC = {
  ...KEYBOARD, თ: 't', ჟ: 'zh', ფ: 'p', ქ: 'k', ღ: 'gh', ყ: 'q', შ: 'sh', ჩ: 'ch', ც: 'ts', ძ: 'dz', წ: 'ts', ჭ: 'ch', ხ: 'kh'
};

const romanise = (text, map) => text.replace(/[ა-ჺ]/g, ch => map[ch] ?? ch);

/** Lowercased text plus its two Latin forms, joined — build once per item, then test many queries. */
export function searchIndex(parts) {
  const text = parts.filter(Boolean).join(' ').toLowerCase();
  return `${text} ${romanise(text, KEYBOARD)} ${romanise(text, PHONETIC)} ${romanise(text, { ...PHONETIC, ფ: 'f' })}`;
}

export function matchesQuery(index, query) {
  const words = query.toLowerCase().trim().split(/\s+/).filter(Boolean);
  return words.every(w => index.includes(w));
}
