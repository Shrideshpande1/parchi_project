/**
 * Forgiving search over the shop's own catalogue.
 *
 * The person typing may not spell well, may not be typing in the script the
 * item was named in, and may be hunting for a size rather than a thing. So
 * nothing here is an exact match:
 *
 *   "faresen"   finds  Farsan            (sounds the same)
 *   "glas"      finds  Paper Glass       (one letter short)
 *   "tamatar"   finds  टमाटर             (same word, other script)
 *   "20 litre"  finds  20 Litre Bottle, and the 500 ml and 1 Litre ones under it
 *
 * It runs on the list already in the browser, so it answers on every keystroke
 * and keeps working offline. Catalogues here are tens of items, not millions.
 */

/** Lowercase, drop punctuation, keep Devanagari combining marks and digits. */
export const normalise = (s) =>
  String(s || '')
    .toLowerCase()
    // \p{M} matters: Devanagari vowel signs are combining marks, and dropping
    // them turns "दो" into "द" and every Hindi name into nonsense
    .replace(/[^\p{L}\p{M}\p{N}]+/gu, ' ')
    .trim();

/**
 * Words, with a number split off from the letters stuck to it.
 * "500ml" is a size and a unit, and someone searching "500" means to find it.
 */
export function tokens(s) {
  const out = [];
  for (const word of normalise(s).split(/\s+/)) {
    if (!word) continue;
    const parts = word.match(/\d+(?:\.\d+)?|[^\d]+/g) || [word];
    for (const p of parts) if (p) out.push(p);
  }
  return out;
}

export const isNumeric = (t) => /^\d+(?:\.\d+)?$/.test(t);

/* ---------- Devanagari written out in Latin letters ---------- */

const DEVA = {
  अ: 'a', आ: 'aa', इ: 'i', ई: 'ee', उ: 'u', ऊ: 'oo', ऋ: 'ri', ए: 'e', ऐ: 'ai', ओ: 'o', औ: 'au',
  क: 'k', ख: 'kh', ग: 'g', घ: 'gh', ङ: 'n',
  च: 'ch', छ: 'chh', ज: 'j', झ: 'jh', ञ: 'n',
  ट: 't', ठ: 'th', ड: 'd', ढ: 'dh', ण: 'n',
  त: 't', थ: 'th', द: 'd', ध: 'dh', न: 'n',
  प: 'p', फ: 'ph', ब: 'b', भ: 'bh', म: 'm',
  य: 'y', र: 'r', ल: 'l', व: 'v', ळ: 'l',
  श: 'sh', ष: 'sh', स: 's', ह: 'h',
  क़: 'k', ख़: 'kh', ग़: 'g', ज़: 'z', ड़: 'r', ढ़: 'rh', फ़: 'f',
  // matras
  'ा': 'aa', 'ि': 'i', 'ी': 'ee', 'ु': 'u', 'ू': 'oo', 'ृ': 'ri', 'े': 'e', 'ै': 'ai',
  'ो': 'o', 'ौ': 'au', 'ं': 'n', 'ँ': 'n', 'ः': 'h', '्': '', '़': '',
  '०': '0', '१': '1', '२': '2', '३': '3', '४': '4', '५': '5', '६': '6', '७': '7', '८': '8', '९': '9',
};

/**
 * "टमाटर" -> "tmaatr". The inherent "a" after a consonant is left out on
 * purpose: `phonetic` throws vowels away anyway, and guessing them wrong is
 * worse than leaving them out.
 */
export function romanise(s) {
  let out = '';
  let touched = false;
  for (const ch of String(s || '')) {
    const mapped = DEVA[ch];
    if (mapped !== undefined) {
      out += mapped;
      touched = true;
    } else {
      out += ch;
    }
  }
  return touched ? out : '';
}

/* ---------- how a word sounds, roughly ---------- */

const DIGRAPHS = [
  [/chh/g, 'c'], [/ch/g, 'c'], [/sh/g, 's'], [/ph/g, 'f'], [/th/g, 't'], [/dh/g, 'd'],
  [/bh/g, 'b'], [/gh/g, 'g'], [/kh/g, 'k'], [/jh/g, 'j'], [/zh/g, 'j'], [/ck/g, 'k'],
];

/**
 * A key two spellings of the same sound share. "farsan" and "faresen" both
 * come out "frsn", which is the whole point: the vowels are where people
 * disagree, so the vowels go.
 */
export function phonetic(word) {
  let s = String(word || '').toLowerCase().replace(/[^a-z0-9]/g, '');
  if (!s) return '';
  if (/^\d/.test(s)) return s; // a number is not a sound; never fold it
  for (const [re, to] of DIGRAPHS) s = s.replace(re, to);
  s = s.replace(/z/g, 'j').replace(/w/g, 'v').replace(/q/g, 'k').replace(/x/g, 'ks').replace(/c/g, 'k');
  s = s.replace(/y/g, 'i');
  // keep the first letter even when it is a vowel: "aam" and "am" should still
  // meet, but "idli" and "dal" should not
  s = s[0] + s.slice(1).replace(/[aeiou]/g, '');
  return s.replace(/(.)\1+/g, '$1');
}

/* ---------- edit distance, given up on early ---------- */

export function editDistance(a, b, max = 2) {
  if (a === b) return 0;
  if (Math.abs(a.length - b.length) > max) return max + 1;
  if (!a.length || !b.length) return Math.max(a.length, b.length);

  let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i += 1) {
    const row = [i];
    let best = i;
    for (let j = 1; j <= b.length; j += 1) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      const v = Math.min(prev[j] + 1, row[j - 1] + 1, prev[j - 1] + cost);
      row[j] = v;
      if (v < best) best = v;
    }
    if (best > max) return max + 1; // no cell in this row can still win
    prev = row;
  }
  return prev[b.length];
}

const tolerance = (len) => (len <= 3 ? 0 : len <= 5 ? 1 : 2);

/* ---------- one typed word against one word of a name ---------- */

/** 0..1. How well `q` stands for `n`. */
export function wordScore(q, n) {
  if (!q || !n) return 0;
  if (q === n) return 1;

  const qNum = isNumeric(q);
  const nNum = isNumeric(n);
  // 50 and 60 are not near-misses of each other, whatever the edit distance
  // says. Only a prefix counts, which is what shows every 200-something size
  // to someone who has typed "20".
  if (qNum || nNum) {
    if (!qNum || !nNum) return 0;
    return n.startsWith(q) ? 0.9 : 0;
  }

  if (q.length >= 2 && n.startsWith(q)) return 0.92;
  if (n.length >= 2 && q.startsWith(n)) return 0.86;
  if (q.length >= 3 && n.includes(q)) return 0.78;

  if (q.length >= 3 && n.length >= 3) {
    const pq = phonetic(q);
    const pn = phonetic(n);
    if (pq && pn && pq.length >= 2) {
      if (pq === pn) return 0.8;
      if (pn.startsWith(pq) || pq.startsWith(pn)) return 0.72;
    }
  }

  const tol = tolerance(Math.max(q.length, n.length));
  if (tol > 0) {
    const d = editDistance(q, n, tol);
    if (d <= tol) return 0.76 - 0.08 * d;
  }
  return 0;
}

/* ---------- a whole query against one field ---------- */

function fieldScore(queryTokens, fieldTokens) {
  if (!queryTokens.length || !fieldTokens.length) return 0;

  let sum = 0;
  const hit = new Array(fieldTokens.length).fill(0);
  for (const q of queryTokens) {
    let best = 0;
    for (let i = 0; i < fieldTokens.length; i += 1) {
      const s = wordScore(q, fieldTokens[i]);
      if (s > hit[i]) hit[i] = s;
      if (s > best) best = s;
    }
    sum += best;
  }

  const coverQuery = sum / queryTokens.length; // how much of what was typed is accounted for
  const coverName = hit.filter((s) => s >= 0.7).length / fieldTokens.length; // and how much of the name
  return coverQuery * 0.8 + coverName * 0.2;
}

const fieldsOf = (item) => {
  const out = [];
  for (const v of [item.name, item.localName]) {
    if (!v) continue;
    out.push(tokens(v));
    const roman = romanise(v);
    if (roman) out.push(tokens(roman));
  }
  if (item.barcode) out.push([String(item.barcode).toLowerCase()]);
  return out;
};

const best = (queryTokens, fields) => {
  let top = 0;
  for (const f of fields) {
    const s = fieldScore(queryTokens, f);
    if (s > top) top = s;
  }
  return top;
};

/** Words that say how much, not what. A size family is the name without them. */
const UNIT_WORDS = new Set([
  'ml', 'l', 'ltr', 'lt', 'litre', 'liter', 'litres', 'liters',
  'kg', 'kgs', 'g', 'gm', 'gms', 'gram', 'grams',
  'pack', 'packet', 'pc', 'pcs', 'piece', 'pieces', 'nos', 'no', 'box', 'dozen',
  'मिली', 'लीटर', 'किलो', 'ग्राम', 'पॅक', 'पैकेट', 'नग', 'डझन',
]);

/** The name with the size taken out: "Water Bottle 20 Litre" -> ["water","bottle"]. */
const family = (item) => {
  const out = [];
  for (const v of [item.name, item.localName]) {
    if (!v) continue;
    const t = tokens(v).filter((w) => !isNumeric(w) && !UNIT_WORDS.has(w));
    if (t.length) out.push(t);
  }
  return out;
};

export const MATCH_THRESHOLD = 0.42;
/** Below this nothing is shown; between the two, only when there is no better. */
export const NEAR_THRESHOLD = 0.3;

/**
 * Ranks `items` against `query`. Returns the items themselves, best first.
 *
 * An empty or one-character query returns the list untouched: a single letter
 * matches too much to be worth filtering on.
 */
export function rankItems(query, items = [], { limit = 120 } = {}) {
  const qTokens = tokens(query);
  if (!qTokens.length || normalise(query).length < 2) return items;

  // "20 litre bottle" should also bring up the 500 ml one. So every item is
  // scored a second time with the numbers taken out of the query, and that
  // score is allowed to carry it into the results -- below the real matches.
  const wordsOnly = qTokens.filter((t) => !isNumeric(t));
  const alsoBase = wordsOnly.length > 0 && wordsOnly.length < qTokens.length;

  const scored = [];
  for (const item of items) {
    const fields = fieldsOf(item);
    const score = best(qTokens, fields);
    const base = alsoBase ? best(wordsOnly, fields) : 0;
    const rank = Math.max(score, base * 0.9); // a sibling size never outranks a real hit
    if (rank > 0) scored.push({ item, score, base, rank });
  }

  scored.sort((a, b) => b.rank - a.rank || a.item.name.localeCompare(b.item.name));

  let keep = scored.filter((s) => s.rank >= MATCH_THRESHOLD);
  // nothing confident: offer the near misses rather than an empty screen,
  // because a misspelling should not look like an empty shop
  if (!keep.length) keep = scored.filter((s) => s.rank >= NEAR_THRESHOLD).slice(0, 8);

  const out = keep.map((s) => s.item);

  // Someone searching a size is choosing between sizes. "20 litre" puts the
  // 20 litre bottle first and then offers the 1 litre and the 500 ml, taken
  // from the best match's own name rather than from what was typed -- the
  // word they share ("bottle") is often not the word that was typed at all.
  const top = out[0];
  const wantsFamily =
    top && (qTokens.some(isNumeric) || tokens(top.name).some(isNumeric));
  if (wantsFamily) {
    const base = family(top);
    if (base.length) {
      const seen = new Set(out);
      const siblings = [];
      for (const item of items) {
        if (seen.has(item)) continue;
        if (best(base[0], fieldsOf(item)) >= 0.6) siblings.push(item);
      }
      siblings.sort((a, b) => a.name.localeCompare(b.name));
      out.push(...siblings);
    }
  }

  return out.slice(0, limit);
}

/** The same ranking for anything with a name and a local name. */
export function rankNamed(query, list = [], { limit = 120 } = {}) {
  return rankItems(query, list, { limit });
}

/** Does this query match this one item at all? Used for keeping a tile shown. */
export const matchesItem = (query, item) => rankItems(query, [item]).length > 0;

/**
 * A last resort for a word that was misheard, not mistyped.
 *
 * Speech recognition does not return a near-miss of the word that was said;
 * it returns a different real word that sounds like it. "Pens" comes back as
 * "Pace". The letters are three edits apart, so rankItems scores that at
 * nothing, but the sounds are one consonant apart: "pk" against "pn".
 *
 * So this compares the phonetic codes rather than the spellings, and insists
 * on the same opening sound, which is the part a recogniser almost never gets
 * wrong. Without that guard "Bags" would drift onto "Pen" as readily.
 *
 * Only for suggesting a correction the user then taps. Never for filtering a
 * search: it is deliberately loose, and loose is wrong for a shop screen.
 */
export function soundsLike(query, items = [], { limit = 3 } = {}) {
  const qWords = tokens(query).filter((w) => !isNumeric(w) && w.length >= 3);
  if (!qWords.length) return [];
  const qCodes = qWords.map(phonetic).filter((c) => c.length >= 2);
  if (!qCodes.length) return [];

  const scored = [];
  for (const item of items) {
    let top = 0;
    for (const field of fieldsOf(item)) {
      for (const word of field) {
        if (isNumeric(word) || word.length < 3) continue;
        const nCode = phonetic(word);
        if (nCode.length < 2) continue;
        for (const qCode of qCodes) {
          if (qCode[0] !== nCode[0]) continue; // the first sound has to hold
          // a two-sound code has no room to be two edits wrong and still be
          // the same word, so the shorter the code the stricter the limit
          const tol = Math.min(qCode.length, nCode.length) <= 3 ? 1 : 2;
          const d = editDistance(qCode, nCode, tol);
          if (d > tol) continue;
          const s = 1 - d / (tol + 1);
          if (s > top) top = s;
        }
      }
    }
    if (top > 0) scored.push({ item, score: top });
  }

  scored.sort((a, b) => b.score - a.score || a.item.name.localeCompare(b.item.name));
  return scored.slice(0, limit).map((s) => s.item);
}
