/**
 * The forgiving catalogue search, run in Node.
 *
 *   node tests/search.mjs
 *
 * No browser anywhere in src/lib/search.js, which is why this works.
 */
import {
  tokens, phonetic, romanise, editDistance, wordScore, rankItems, normalise, soundsLike,
} from '../src/lib/search.js';

let pass = 0;
let fail = 0;

function ok(name, cond, extra) {
  if (cond) {
    pass += 1;
    console.log(`  ok   ${name}`);
  } else {
    fail += 1;
    console.log(`  FAIL ${name}${extra === undefined ? '' : ` ${JSON.stringify(extra)}`}`);
  }
}
const section = (s) => console.log(`\n== ${s} ==`);

const CATALOGUE = [
  { id: '1', name: 'Paper Glass 200ml', localName: 'पेपर ग्लास' },
  { id: '2', name: 'Paper Glass 100ml', localName: 'पेपर ग्लास' },
  { id: '3', name: 'Water Bottle 20 Litre', localName: 'पाणी बाटली' },
  { id: '4', name: 'Water Bottle 1 Litre', localName: 'पाणी बाटली' },
  { id: '5', name: 'Water Bottle 500 ml', localName: 'पाणी बाटली' },
  { id: '6', name: 'Farsan', localName: 'फरसाण' },
  { id: '7', name: 'Steel Plate', localName: 'स्टील ताट' },
  { id: '8', name: 'Tomato', localName: 'टमाटर' },
  { id: '9', name: 'Sugar', localName: 'साखर', barcode: '8901234567890' },
  { id: '10', name: 'Dona Pack', localName: 'द्रोण पॅक' },
];

const names = (q, opts) => rankItems(q, CATALOGUE, opts).map((i) => i.name);
const ids = (q) => rankItems(q, CATALOGUE).map((i) => i.id);

section('splitting what was typed');
ok('a size splits off the unit', JSON.stringify(tokens('500ml')) === '["500","ml"]', tokens('500ml'));
ok('punctuation goes', JSON.stringify(tokens('paper-glass, 200')) === '["paper","glass","200"]', tokens('paper-glass, 200'));
ok('devanagari survives', tokens('पेपर ग्लास').length === 2, tokens('पेपर ग्लास'));
ok('case folds', normalise('Paper GLASS') === 'paper glass');

section('how a word sounds');
ok('farsan and faresen agree', phonetic('farsan') === phonetic('faresen'), [phonetic('farsan'), phonetic('faresen')]);
ok('glass and glas agree', phonetic('glass') === phonetic('glas'));
ok('gilas agrees too', phonetic('gilas') === phonetic('glass'), [phonetic('gilas'), phonetic('glass')]);
ok('bottle and botal agree', phonetic('bottle') === phonetic('botal'));
ok('plate and plet agree', phonetic('plate') === phonetic('plet'));
ok('photo and foto agree', phonetic('photo') === phonetic('foto'));
ok('a number is left alone', phonetic('200') === '200');
ok('different words stay different', phonetic('sugar') !== phonetic('steel'));
ok('empty is empty', phonetic('') === '');

section('devanagari written in latin');
ok('टमाटर romanises', romanise('टमाटर').includes('t'), romanise('टमाटर'));
ok('tamatar finds टमाटर', phonetic(romanise('टमाटर')) === phonetic('tamatar'), [romanise('टमाटर'), phonetic(romanise('टमाटर')), phonetic('tamatar')]);
ok('पेपर reads as paper', phonetic(romanise('पेपर')) === phonetic('paper'), romanise('पेपर'));
ok('latin text is not romanised', romanise('paper') === '');

section('edit distance');
ok('same word is zero', editDistance('glass', 'glass') === 0);
ok('one letter is one', editDistance('glas', 'glass', 2) === 1);
ok('a swap is two', editDistance('gals', 'glas', 2) === 2);
ok('far apart gives up', editDistance('sugar', 'bottle', 2) === 3);

section('one word against one word');
ok('exact wins', wordScore('glass', 'glass') === 1);
ok('a prefix scores high', wordScore('glas', 'glass') > 0.9);
ok('a typo still scores', wordScore('galss', 'glass') > 0.5, wordScore('galss', 'glass'));
ok('unrelated words score nothing', wordScore('sugar', 'bottle') === 0);
ok('20 reaches 200', wordScore('20', '200') === 0.9);
ok('50 does not reach 60', wordScore('50', '60') === 0);
ok('a number never matches a word', wordScore('20', 'litre') === 0);
ok('a word never matches a number', wordScore('litre', '20') === 0);

section('searching the catalogue');
ok('an exact name is found', names('Farsan')[0] === 'Farsan');
ok('a misspelling is found', names('faresen')[0] === 'Farsan', names('faresen'));
ok('so is a short one', names('farsn')[0] === 'Farsan', names('farsn'));
ok('a missing letter is found', names('glas').length === 2, names('glas'));
ok('a swapped pair is found', names('galss').length > 0, names('galss'));
ok('hindi spelling of glass is found', names('gilas').length === 2, names('gilas'));
ok('typing in devanagari works', names('ग्लास').length === 2, names('ग्लास'));
ok('a hindi name typed in latin works', names('tamatar')[0] === 'Tomato', names('tamatar'));
ok('a barcode is found', names('8901234567890')[0] === 'Sugar', names('8901234567890'));
ok('nothing like it gives nothing', names('zzzqqq').length === 0, names('zzzqqq'));

section('sizes, and the other sizes');
const twenty = names('20 litre');
ok('the size asked for comes first', twenty[0] === 'Water Bottle 20 Litre', twenty);
ok('the other bottles come too', twenty.length >= 3, twenty);
ok('nothing unrelated comes with them', !twenty.includes('Farsan') && !twenty.includes('Sugar'), twenty);
const ml = names('200');
ok('a bare number finds the size', ml[0] === 'Paper Glass 200ml', ml);
ok('and 20 reaches 200ml too', names('20').includes('Paper Glass 200ml'), names('20'));
const bottle = names('bottle');
ok('a bare name finds every size', bottle.length === 3, bottle);
const ids500 = ids('500 ml bottle');
ok('500 ml bottle is first', ids500[0] === '5', ids500);
ok('the 20 litre is still offered', ids500.includes('3'), ids500);

section('what is left alone');
ok('an empty query returns everything', rankItems('', CATALOGUE).length === CATALOGUE.length);
ok('one letter returns everything', rankItems('p', CATALOGUE).length === CATALOGUE.length);
ok('whitespace returns everything', rankItems('   ', CATALOGUE).length === CATALOGUE.length);
ok('an empty catalogue is fine', rankItems('glass', []).length === 0);
ok('the limit is honoured', names('glass', { limit: 1 }).length === 1);

section('two words');
ok('both words narrow it', names('paper glass').length === 2, names('paper glass'));
ok('steel plate is exact', names('steel plate')[0] === 'Steel Plate');
ok('word order does not matter', names('plate steel')[0] === 'Steel Plate');
ok('a typo in one word is forgiven', names('steal plate')[0] === 'Steel Plate', names('steal plate'));

section('misheard, not misspelt');
// what the recogniser actually returns for a stationery shop's order
const STATIONERY = [
  { id: 'p', name: 'Pen' },
  { id: 'c', name: 'Pencil' },
  { id: 'b', name: 'Bag' },
  { id: 'n', name: 'Notebook' },
  { id: 's', name: 'Sharpener' },
  { id: 'g', name: 'Ghasni' },
];
const heard = (q) => soundsLike(q, STATIONERY).map((i) => i.name);

ok('rankItems cannot rescue "pace"', rankItems('pace', STATIONERY).length === 0);
ok('"pace" offers Pen', heard('pace').includes('Pen'), heard('pace'));
ok('"peace" offers Pen', heard('peace').includes('Pen'), heard('peace'));
ok('"bags" does not drift onto Pen', !heard('bags').includes('Pen'), heard('bags'));
ok('"bags" still finds Bag', heard('bags').includes('Bag'), heard('bags'));
ok('a different first sound is refused', heard('tyre').length === 0, heard('tyre'));
ok('nonsense stays empty', heard('xyz').length === 0, heard('xyz'));
ok('a number alone is not a name', heard('400').length === 0, heard('400'));
ok('at most three are offered', heard('pace').length <= 3, heard('pace'));
ok('an empty catalogue is fine', soundsLike('pace', []).length === 0);

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
