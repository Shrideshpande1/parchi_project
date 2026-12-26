/**
 * "do pack paper glass" -> add 2 Paper Glass to the bill.
 *
 * Built on the browser's own speech recognition, which exists in Chrome and
 * on Android and nowhere else worth relying on. Everything here degrades to
 * nothing when it is missing: the caller hides the microphone.
 *
 * Nothing is sent anywhere by us. Chrome does the recognition on Google's
 * servers, which is how the Web Speech API works on that browser -- so this
 * is off until the shopkeeper taps the microphone, never listening on its own.
 */

const SR =
  typeof window !== 'undefined'
    ? window.SpeechRecognition || window.webkitSpeechRecognition
    : null;

export const voiceSupported = () => Boolean(SR);

const LANGS = { en: 'en-IN', hi: 'hi-IN', mr: 'mr-IN' };

/**
 * Listens until the speaker stops, not until the recogniser gets bored.
 *
 * Chrome's default behaviour ends the session at the first pause, which is
 * exactly how someone reading an order out loud speaks: "char paper glass"
 * ... "do steel plate". So this keeps the session open, restarts it if Chrome
 * closes it anyway, and only finishes when the speaker has been quiet for
 * `silenceMs`, when they tap the button, or at `maxMs`.
 *
 * It resolves with whole sentences, not fragments. Chrome hands back each
 * pause-separated phrase on its own; those are joined back together, because
 * an order split into pieces loses every item but one.
 *
 * Returns { promise, stop(), abort() }.
 */
export function startListening({
  locale = 'en',
  onPartial,
  onState,
  // how long to wait before giving up when nothing has been said yet. It has
  // to be generous: on the first use Chrome puts a permission prompt on screen
  // and no audio reaches us until it is answered
  graceMs = 15000,
  // how long a pause ends the order, once speaking has started
  silenceMs = 2500,
  maxMs = 60000,
} = {}) {
  if (!SR) return { promise: Promise.reject(new Error('unsupported')), stop() {}, abort() {} };

  // Each pause-separated phrase, with the alternatives the recogniser offered.
  const segments = [];
  let interim = '';
  let settled = false;
  let stopping = false;
  let rec = null;
  let silenceTimer = null;
  let graceTimer = null;
  let hardTimer = null;
  let speaking = false;
  // Chrome's continuous mode ends by itself constantly, and on a shop's 4G it
  // also drops the recognition socket. Both are picked back up, but a restart
  // that is itself failing must not spin: these bound it.
  let restarts = 0;
  let restartTimer = null;
  // assigned inside the promise, called from stop() -- without this, tapping
  // the button would leave the promise hanging for ever
  let finish = () => {};

  const sentences = () => {
    if (!segments.length) return [];
    // the best reading of the whole order, then second and third choices
    const out = [];
    for (let alt = 0; alt < 3; alt += 1) {
      const joined = segments
        .map((seg) => seg[Math.min(alt, seg.length - 1)] || seg[0] || '')
        .join(' ')
        .trim();
      if (joined && !out.includes(joined)) out.push(joined);
    }
    return out;
  };

  const heardSoFar = () =>
    [...segments.map((seg) => seg[0] || ''), interim].filter(Boolean).join(' ').trim();

  const promise = new Promise((resolve, reject) => {
    finish = (err) => {
      if (settled) return;
      settled = true;
      clearTimeout(silenceTimer);
      clearTimeout(graceTimer);
      clearTimeout(hardTimer);
      clearTimeout(restartTimer);
      stopping = true;
      try {
        rec?.abort();
      } catch {
        /* already gone */
      }
      const said = sentences();
      if (said.length) resolve(said);
      else reject(err || new Error('no_speech'));
    };

    /**
     * The silence fuse only exists once the microphone has actually heard
     * something. Arming it at start() was the bug that made the sheet close
     * while the speaker was still drawing breath -- or still reading Chrome's
     * permission prompt.
     */
    const armSilence = () => {
      clearTimeout(silenceTimer);
      silenceTimer = setTimeout(() => finish(), silenceMs);
    };

    const beganSpeaking = () => {
      if (speaking) return;
      speaking = true;
      clearTimeout(graceTimer);
      onState?.('speaking');
      armSilence();
    };

    const build = () => {
      const r = new SR();
      r.lang = LANGS[locale] || 'en-IN';
      r.interimResults = true;
      r.maxAlternatives = 3;
      r.continuous = true;

      r.onresult = (e) => {
        for (let i = e.resultIndex; i < e.results.length; i += 1) {
          const res = e.results[i];
          if (res.isFinal) {
            const alts = [];
            for (let a = 0; a < res.length; a += 1) alts.push(res[a].transcript.trim());
            if (alts[0]) segments.push(alts);
            interim = '';
          } else {
            interim = res[0].transcript;
          }
        }
        beganSpeaking();
        onPartial?.(heardSoFar());
        armSilence();
      };

      // Chrome tells us when sound and then speech start. Either one means
      // the microphone is live, which is the moment the grace period ends.
      r.onaudiostart = () => onState?.('open');
      r.onsoundstart = () => beganSpeaking();
      r.onspeechstart = () => beganSpeaking();

      r.onerror = (e) => {
        // a pause is not a failure, and Chrome fires no-speech freely
        if (e.error === 'no-speech' || e.error === 'aborted') return;
        // these two are final: no amount of restarting fixes them
        if (e.error === 'not-allowed' || e.error === 'service-not-allowed') {
          finish(new Error('not_allowed'));
          return;
        }
        if (e.error === 'audio-capture') {
          finish(new Error('no_microphone'));
          return;
        }
        // Chrome does the recognition on Google's servers, so a shop on a weak
        // mobile signal gets 'network' in the middle of an order. Ending there
        // is what made the microphone switch itself off mid-sentence. Let the
        // restart in onend handle it; the restart cap stops it spinning when
        // the connection is genuinely gone.
        if (e.error === 'network') {
          onState?.('reconnecting');
          return;
        }
        finish(new Error(e.error || 'voice_failed'));
      };

      r.onend = () => {
        if (settled || stopping) return;
        // Chrome ends a continuous session on its own; pick it straight back up.
        // The gap is deliberate: starting the instant the old session ends is
        // refused as 'already started' on some Android builds.
        restarts += 1;
        if (restarts > 40) {
          finish(new Error('voice_failed'));
          return;
        }
        clearTimeout(restartTimer);
        restartTimer = setTimeout(() => {
          if (settled || stopping) return;
          try {
            rec = build();
            rec.start();
            if (speaking) onState?.('speaking');
          } catch {
            finish();
          }
        }, 120);
      };

      return r;
    };

    try {
      rec = build();
      rec.start();
      onState?.('starting');
      // nothing said yet: wait out the grace period, not the silence fuse
      graceTimer = setTimeout(() => finish(), graceMs);
      hardTimer = setTimeout(() => finish(), maxMs);
    } catch (err) {
      finish(err);
    }
  });

  return {
    promise,
    /** Finish and use what was heard. */
    stop: () => {
      stopping = true;
      try {
        rec?.stop();
      } catch {
        /* already stopped */
      }
      // give the recogniser a moment to hand over the last phrase it heard
      setTimeout(() => finish(), 450);
    },
    /** Throw away what was heard. */
    abort: () => {
      stopping = true;
      segments.length = 0;
      try {
        rec?.abort();
      } catch {
        /* ignore */
      }
    },
  };
}

/** Older name, kept so nothing that imports it breaks. */
export const listenOnce = startListening;

/* ---------- turning what was heard into a line ---------- */

// Spoken numbers worth knowing in the three languages the app speaks. Only
// small ones: nobody says "one hundred and forty seven" at a counter.
const WORD_NUMBERS = {
  // English
  one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10,
  eleven: 11, twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16,
  seventeen: 17, eighteen: 18, nineteen: 19, twenty: 20, twentyfive: 25, fifty: 50,
  half: 0.5, quarter: 0.25,

  // Hindi / Marathi in Devanagari
  'एक': 1, 'दो': 2, 'दोन': 2, 'तीन': 3, 'चार': 4, 'पांच': 5, 'पाँच': 5, 'पाच': 5,
  'छह': 6, 'छे': 6, 'सहा': 6, 'सात': 7, 'आठ': 8, 'नौ': 9, 'नऊ': 9, 'दस': 10, 'दहा': 10,
  'ग्यारह': 11, 'अकरा': 11, 'बारह': 12, 'बारा': 12, 'तेरह': 13, 'तेरा': 13,
  'चौदह': 14, 'चौदा': 14, 'पंद्रह': 15, 'पंधरा': 15, 'सोलह': 16, 'सोळा': 16,
  'बीस': 20, 'वीस': 20, 'पच्चीस': 25, 'पंचवीस': 25, 'पचास': 50, 'पन्नास': 50,
  'आधा': 0.5, 'आधी': 0.5, 'अर्धा': 0.5, 'अर्धी': 0.5, 'पाव': 0.25,
  'डेढ़': 1.5, 'दीड': 1.5, 'सवा': 1.25, 'पौना': 0.75, 'पाऊण': 0.75,
  'ढाई': 2.5, 'अडीच': 2.5, 'साढ़े': 0.5, 'साडे': 0.5,

  // The same words the way Chrome writes them when it is listening in English
  // but the shopkeeper is speaking Hindi or Marathi. This is the common case:
  // "char paper glass" reaches us in Latin script, not Devanagari.
  ek: 1, aik: 1,
  do: 2, don: 2, doh: 2,
  teen: 3, tin: 3,
  char: 4, chaar: 4, chār: 4,
  panch: 5, paanch: 5, paach: 5, pach: 5,
  chhah: 6, chhe: 6, che: 6, saha: 6, chah: 6,
  saat: 7, sat: 7,
  aath: 8, ath: 8,
  nau: 9, nav: 9, nou: 9,
  das: 10, dus: 10, daha: 10,
  gyarah: 11, akara: 11, akra: 11,
  barah: 12, bara: 12, baara: 12,
  terah: 13, tera: 13,
  chaudah: 14, chauda: 14,
  pandrah: 15, pandhara: 15, pandra: 15,
  solah: 16, sola: 16, solha: 16,
  bees: 20, bis: 20, vees: 20, vis: 20,
  pachchis: 25, pachis: 25, panchvis: 25,
  pachas: 50, pannas: 50,

  // market fractions, said far more often than "0.25"
  aadha: 0.5, adha: 0.5, aadhi: 0.5, adhi: 0.5, ardha: 0.5, ardhi: 0.5,
  paav: 0.25, pao: 0.25,
  dedh: 1.5, derh: 1.5, deed: 1.5, did: 1.5,
  sava: 1.25, sawa: 1.25,
  pauna: 0.75, paune: 0.75, paun: 0.75,
  dhai: 2.5, adhai: 2.5, adeech: 2.5, adich: 2.5,
  sadhe: 0.5, sade: 0.5,
};


// words that carry no meaning for matching
const NOISE = new Set([
  'the', 'a', 'an', 'of', 'and', 'please', 'add', 'give', 'me', 'kg', 'kilo', 'kilos',
  'gram', 'grams', 'litre', 'liter', 'ml', 'piece', 'pieces', 'pack', 'packs', 'packet',
  'box', 'dozen', 'bundle',
  'का', 'के', 'की', 'दे', 'दो', 'देना', 'चा', 'ची', 'चे', 'किलो', 'ग्राम', 'पॅक', 'पैकेट', 'नग',
]);

const normalise = (s) =>
  String(s || '')
    .toLowerCase()
    // \p{M} matters: Devanagari vowel signs are combining marks, and dropping
    // them turns "दो" into "द" and every Hindi name into nonsense
    .replace(/[^\p{L}\p{M}\p{N}\s.]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();

/**
 * Pulls a quantity out of the words and returns the rest.
 *
 * `protectedWords` are words that are part of an item's name. Several number
 * words are also things a shop sells -- "pav" is a quarter and also bread,
 * "do" is two -- so a word that names something in this shop is never eaten
 * as a count. Without that, "do pav" would ask for 2 of nothing.
 */
export function splitQuantity(text, protectedWords = new Set()) {
  const words = normalise(text).split(' ').filter(Boolean);
  let qty = null;
  const rest = [];

  for (const w of words) {
    if (qty === null && !protectedWords.has(w)) {
      if (/^\d+(\.\d+)?$/.test(w)) {
        qty = Number(w);
        continue;
      }
      if (WORD_NUMBERS[w] !== undefined) {
        qty = WORD_NUMBERS[w];
        continue;
      }
    }
    rest.push(w);
  }

  // "sade teen" / "sadhe 3" is three and a half: the half comes first in
  // speech, so fold a following whole number into it
  if (qty === 0.5 && rest.length) {
    const next = rest[0];
    const n = /^\d+$/.test(next) ? Number(next) : WORD_NUMBERS[next];
    if (typeof n === 'number' && Number.isInteger(n) && n > 0) {
      qty = n + 0.5;
      rest.shift();
    }
  }

  return { qty, words: rest };
}

/** Every word that appears in some item's name, English or local. */
export function nameWords(items = []) {
  const set = new Set();
  for (const item of items) {
    for (const name of [item.name, item.localName]) {
      if (!name) continue;
      for (const w of normalise(name).split(' ')) if (w) set.add(w);
    }
  }
  return set;
}

/** 0..1, how much of the spoken words a name accounts for. */
/**
 * Does a spoken word name this word of an item's name?
 *
 * Exact, or a plural / dropped ending: "pens" is "pen", "notebooks" is
 * "notebook". The old rule accepted any shared prefix of four letters, which
 * made "pencils" score a perfect match against "Pen" -- so an order for nine
 * pencils silently became nine pens.
 */
function wordMatch(spoken, nameWord) {
  if (spoken === nameWord) return true;
  const [short, long] =
    spoken.length <= nameWord.length ? [spoken, nameWord] : [nameWord, spoken];
  return short.length >= 3 && long.startsWith(short) && long.length - short.length <= 2;
}

function score(spokenWords, item) {
  const names = [item.name, item.localName].filter(Boolean).map(normalise);
  const meaningful = spokenWords.filter((w) => !NOISE.has(w) && w.length > 1);
  if (!meaningful.length) return 0;

  let best = 0;
  for (const name of names) {
    const nameWords = name.split(' ').filter(Boolean);
    if (!nameWords.length) continue;

    let hits = 0;
    for (const w of meaningful) {
      if (nameWords.some((n) => wordMatch(w, n))) hits += 1;
    }
    if (!hits) continue;

    // reward covering the item's whole name, not just one word of it
    const covered = nameWords.filter((n) => meaningful.some((w) => wordMatch(w, n))).length;
    best = Math.max(best, (hits / meaningful.length) * 0.5 + (covered / nameWords.length) * 0.5);
  }
  return best;
}

/* ---------- a whole sentence, not one item ---------- */

/** Words that only ever join two orders together. */
const JOINERS = new Set(['and', 'plus', 'aur', 'or', 'ani', 'आणि', 'और', 'व', 'ाणि']);

/** The longest item name in the catalogue, in words -- the widest window worth trying. */
const widestName = (items) =>
  Math.min(
    5,
    items.reduce((w, i) => {
      const a = normalise(i.name).split(' ').filter(Boolean).length;
      const b = i.localName ? normalise(i.localName).split(' ').filter(Boolean).length : 0;
      return Math.max(w, a, b);
    }, 1)
  );

/**
 * Finds every item named anywhere in the sentence, with the count said next
 * to it.
 *
 * "char paper glass do steel plate" is two orders, not one phrase that
 * happens to mention both. So instead of scoring the whole sentence against
 * each item, this slides a window over the words, keeps the spans that name
 * something well, drops any that overlap a better one, and then gives each
 * span the nearest number that no other span has taken.
 *
 * Returns one entry per item heard:
 *   { qty, matches: [{item, score}], heard, span }
 * `matches` is the shortlist for that span alone, so an unclear one can be
 * asked about without disturbing the orders that were clear.
 */
export function matchOrders(transcripts, items = []) {
  const list = (Array.isArray(transcripts) ? transcripts : [transcripts]).filter(Boolean);
  if (!list.length) return { heard: '', orders: [] };

  const protectedWords = nameWords(items);
  const maxWindow = widestName(items);

  let best = { heard: list[0], orders: [] };

  for (const transcript of list) {
    const tokens = normalise(transcript).split(' ').filter(Boolean);

    // where the numbers are, so a window never swallows one
    const numbers = [];
    tokens.forEach((w, i) => {
      if (protectedWords.has(w)) return;
      if (/^\d+(\.\d+)?$/.test(w)) numbers.push({ i, value: Number(w) });
      else if (WORD_NUMBERS[w] !== undefined) numbers.push({ i, value: WORD_NUMBERS[w] });
    });
    const numberAt = new Map(numbers.map((n) => [n.i, n]));

    // "sade teen" -- a half said before a whole number is one quantity
    for (let k = 0; k < numbers.length - 1; k += 1) {
      const a = numbers[k];
      const b = numbers[k + 1];
      if (a.value === 0.5 && b.i === a.i + 1 && Number.isInteger(b.value) && b.value > 0) {
        a.value = b.value + 0.5;
        a.through = b.i;
        numbers.splice(k + 1, 1);
        numberAt.delete(b.i);
      }
    }

    // every window that names something
    const spans = [];
    for (let start = 0; start < tokens.length; start += 1) {
      for (let len = 1; len <= maxWindow && start + len <= tokens.length; len += 1) {
        const window = tokens.slice(start, start + len);
        if (window.some((w, k) => numberAt.has(start + k) || JOINERS.has(w))) continue;
        if (window.every((w) => NOISE.has(w) || w.length < 2)) continue;

        const scored = items
          .map((item) => ({ item, score: score(window, item) }))
          .filter((m) => m.score > 0.25)
          .sort((a, b) => b.score - a.score);
        if (scored.length) spans.push({ start, end: start + len, matches: scored.slice(0, 5), score: scored[0].score, words: window });
      }
    }

    // keep the strongest spans, and never two that overlap
    spans.sort((a, b) => b.score - a.score || b.end - b.start - (a.end - a.start));
    const taken = new Array(tokens.length).fill(false);
    const chosen = [];
    for (const sp of spans) {
      let free = true;
      for (let i = sp.start; i < sp.end; i += 1) if (taken[i]) free = false;
      if (!free) continue;
      for (let i = sp.start; i < sp.end; i += 1) taken[i] = true;
      chosen.push(sp);
    }
    chosen.sort((a, b) => a.start - b.start);

    // give each span its number: the one just before it, else just after.
    // Only NOISE ("kilo", "pack") may sit in between.
    const usedNumbers = new Set();
    const gapIsNoise = (from, to) => {
      for (let i = from; i < to; i += 1) {
        if (numberAt.has(i)) return false;
        if (JOINERS.has(tokens[i])) return false;
        if (!NOISE.has(tokens[i]) && !taken[i]) return false;
        if (taken[i] && !NOISE.has(tokens[i])) return false;
      }
      return true;
    };
    const claim = (sp) => {
      for (let k = numbers.length - 1; k >= 0; k -= 1) {
        const n = numbers[k];
        if (usedNumbers.has(n.i)) continue;
        const after = (n.through ?? n.i) + 1;
        if (after <= sp.start && gapIsNoise(after, sp.start)) {
          usedNumbers.add(n.i);
          return n.value;
        }
      }
      for (const n of numbers) {
        if (usedNumbers.has(n.i)) continue;
        if (n.i >= sp.end && gapIsNoise(sp.end, n.i)) {
          usedNumbers.add(n.i);
          return n.value;
        }
      }
      return null;
    };

    const orders = chosen.map((sp) => ({
      qty: claim(sp),
      matches: sp.matches,
      score: sp.score,
      words: sp.words,
      heard: transcript,
    }));

    // "ten bags" when the shop has never sold a bag. The catalogue match
    // found nothing, so the words were about to be thrown away along with the
    // count said in front of them. Keep them: a thing the shop sells but has
    // not typed in yet is the normal case, not a mishearing.
    for (const n of numbers) {
      if (usedNumbers.has(n.i)) continue;
      const from = (n.through ?? n.i) + 1;
      const words = [];
      for (let i = from; i < tokens.length && words.length < 3; i += 1) {
        if (taken[i] || numberAt.has(i)) break;
        const w = tokens[i];
        if (JOINERS.has(w)) break;
        // a trailing "kg" or "pack" is not part of the name
        if (NOISE.has(w)) {
          if (words.length) break;
          continue;
        }
        if (w.length < 2) break;
        words.push(w);
        taken[i] = true;
      }
      if (!words.length) continue;
      usedNumbers.add(n.i);
      orders.push({
        qty: n.value,
        matches: [],
        score: 0,
        words,
        // asked for by name, priced by the shopkeeper, then saved to stock
        unknown: words.join(' '),
        heard: transcript,
      });
    }
    orders.sort((a, b) => (a.words?.[0] ? 0 : 1) - (b.words?.[0] ? 0 : 1));

    // the alternative that heard the most items wins; ties go to the clearer
    // one. A guessed new item counts for less than a catalogue match, so a
    // reading that recognised a real item beats one that invented a name.
    const weight = (o) =>
      o.reduce((t, x) => t + (x.unknown ? 4 : 10) + x.score, 0);
    if (orders.length && weight(orders) > weight(best.orders)) {
      best = { heard: transcript, orders };
    }
  }

  return best;
}

/**
 * One item, for callers that only want the first thing heard.
 * Kept because a single order is still the common case.
 */
export function matchSpoken(transcripts, items = []) {
  const { heard, orders } = matchOrders(transcripts, items);
  const first = orders[0];
  return first
    ? { qty: first.qty, words: first.words, matches: first.matches, heard }
    : { qty: null, words: [], matches: [], heard };
}

/** Confident enough to add without asking. */
export const isConfident = (result) =>
  result.matches.length > 0 &&
  result.matches[0].score >= 0.6 &&
  (result.matches.length === 1 || result.matches[0].score - result.matches[1].score >= 0.2);
