/**
 * The spoken-order matcher, in Node: "char paper glass" -> 4 x Paper Glass.
 *   npm run test:voice
 */
global.window = {};
const { matchSpoken, matchOrders, isConfident, splitQuantity, nameWords } =
  await import('../src/lib/voice.js');

const items = [
  { id: '1', name: 'Paper Glass 200ml', localName: 'पेपर ग्लास' },
  { id: '2', name: 'Steel Glass', localName: 'स्टील ग्लास' },
  { id: '3', name: 'Paper Plate', localName: 'पेपर प्लेट' },
  { id: '4', name: 'Steel Plate', localName: 'स्टील ताट' },
  { id: '5', name: 'Tomato', localName: 'टमाटर' },
  { id: '6', name: 'Pav', localName: 'पाव' },
];

let pass = 0;
let fail = 0;
const check = (label, ok, extra) => {
  if (ok) { pass += 1; console.log('  ok   ' + label); }
  else { fail += 1; console.log('  FAIL ' + label, extra === undefined ? '' : JSON.stringify(extra)); }
};

/** Every case states the quantity it expects; null means "did not say one". */
const order = (text, wantId, wantQty) => {
  const r = matchSpoken([text], items);
  const got = r.matches[0];
  const okItem = got?.item.id === wantId;
  const okQty = r.qty === wantQty;
  check(
    `"${text}"`,
    okItem && okQty,
    { got: got?.item.name, qty: r.qty, want: items.find((i) => i.id === wantId)?.name, wantQty }
  );
};

console.log('\n== English ==');
order('paper glass 2 pack', '1', 2);
order('2 paper glass', '1', 2);
order('steel plate 3', '4', 3);
order('five tomato', '5', 5);
order('1.5 tomato', '5', 1.5);
order('half kg tomato', '5', 0.5);

console.log('\n== Hindi and Marathi, in Devanagari ==');
order('चार पेपर ग्लास', '1', 4);
order('दो पेपर प्लेट', '3', 2);
order('पेपर ग्लास दो', '1', 2);
order('टमाटर आधा', '5', 0.5);
order('पाच स्टील ग्लास', '2', 5);
order('डेढ़ किलो टमाटर', '5', 1.5);

console.log('\n== the same words typed in Latin, which is what Chrome sends ==');
order('char paper glass', '1', 4);
order('do paper plate', '3', 2);
order('teen steel glass', '2', 3);
order('paanch tomato', '5', 5);
order('das paper plate', '3', 10);
order('bees steel plate', '4', 20);
order('aadha kilo tomato', '5', 0.5);
order('paav kilo tomato', '5', 0.25);
order('dedh kilo tomato', '5', 1.5);
order('sava kilo tomato', '5', 1.25);
order('dhai kilo tomato', '5', 2.5);
order('sade teen kilo tomato', '5', 3.5);

console.log('\n== a number word that is also something the shop sells ==');
// "pav" is a quarter and also bread. The shop stocks Pav, so it stays a name.
order('do pav', '6', 2);
order('pav', '6', null);
check(
  'item names are protected from being read as counts',
  nameWords(items).has('pav') && splitQuantity('do pav', nameWords(items)).qty === 2,
  splitQuantity('do pav', nameWords(items))
);

console.log('\n== several items in one breath ==');
/** Expects the whole sentence to come out as "Name xQty, Name xQty". */
const sentence = (text, want) => {
  const { orders } = matchOrders([text], items);
  const got = orders.map((o) => `${o.matches[0]?.item.name} x${o.qty}`).join(', ');
  check(`"${text}"`, got === want, { got, want });
};

sentence('char paper glass do steel plate', 'Paper Glass 200ml x4, Steel Plate x2');
sentence('paper glass 2 and steel plate 3', 'Paper Glass 200ml x2, Steel Plate x3');
sentence('do kilo tomato aur paanch paper plate', 'Tomato x2, Paper Plate x5');
sentence('teen steel glass char paper plate paanch tomato', 'Steel Glass x3, Paper Plate x4, Tomato x5');
sentence('चार पेपर ग्लास दो स्टील ताट', 'Paper Glass 200ml x4, Steel Plate x2');
sentence('dedh kilo tomato aur do pav', 'Tomato x1.5, Pav x2');
sentence('5 tomato', 'Tomato x5');

const noQty = matchOrders(['paper glass and steel plate'], items);
check(
  'two items with no counts still come through',
  noQty.orders.length === 2 && noQty.orders.every((o) => o.qty === null),
  noQty.orders.map((o) => `${o.matches[0]?.item.name} x${o.qty}`)
);

const every = matchOrders(['char paper glass do steel plate'], items);
check(
  'each order is confident on its own',
  every.orders.length === 2 && every.orders.every(isConfident),
  every.orders.map((o) => o.score)
);

console.log('\n== confidence ==');
const sure = matchSpoken(['char paper glass'], items);
check('a clear order is added without asking', isConfident(sure), sure.matches[0]?.score);
const vague = matchSpoken(['glass'], items);
check('an ambiguous word asks instead', !isConfident(vague), vague.matches.map((m) => m.item.name));
const junk = matchSpoken(['weather today'], items);
check('nothing matches nothing', junk.matches.length === 0, junk.matches.map((m) => m.item.name));

console.log('\n== the microphone stays open while you speak ==');
/**
 * A stand-in for Chrome's recogniser. It delivers one phrase, drops the
 * session the way Chrome does at a pause, then delivers the next phrase --
 * which is exactly the case that used to lose half the order.
 */
class FakeSR {
  start() { FakeSR.live = this; }
  stop() { this.onend?.(); }
  abort() { this.onend?.(); }
}
global.window.SpeechRecognition = FakeSR;
const fresh = await import('../src/lib/voice.js?mic');

const say = (text, isFinal = true) =>
  FakeSR.live.onresult({
    resultIndex: 0,
    results: [Object.assign([{ transcript: text }], { isFinal, length: 1 })],
  });

const heardPartials = [];
const mic = fresh.startListening({
  silenceMs: 250,
  maxMs: 4000,
  onPartial: (txt) => heardPartials.push(txt),
});

await new Promise((r) => setTimeout(r, 20));
say('char paper glass');
FakeSR.live.onend();            // Chrome closes the session at the pause
await new Promise((r) => setTimeout(r, 60));
say('do steel plate');          // the shopkeeper is still talking
const said = await mic.promise;

check('a pause does not end the order', said.length > 0, said);
check(
  'both phrases are joined into one sentence',
  said[0] === 'char paper glass do steel plate',
  said[0]
);
check('what was heard is shown as it comes', heardPartials.length >= 2, heardPartials);

const asOrders = matchOrders(said, items);
check(
  'the joined sentence still yields both items',
  asOrders.orders.map((o) => `${o.matches[0]?.item.name} x${o.qty}`).join(', ') ===
    'Paper Glass 200ml x4, Steel Plate x2',
  asOrders.orders.map((o) => `${o.matches[0]?.item.name} x${o.qty}`)
);

// tapping Done must settle the promise rather than leave it hanging
const mic2 = fresh.startListening({ silenceMs: 9000, maxMs: 9000 });
await new Promise((r) => setTimeout(r, 20));
say('paanch tomato');
mic2.stop();
const stopped = await Promise.race([
  mic2.promise,
  new Promise((r) => setTimeout(() => r('TIMED OUT'), 2000)),
]);
check('tapping Done finishes straight away', Array.isArray(stopped) && stopped[0] === 'paanch tomato', stopped);

// The bug that made it "not listen": a silence fuse armed at start(), which
// fired while Chrome's permission prompt was still on screen.
const slow = fresh.startListening({ graceMs: 1200, silenceMs: 250, maxMs: 4000 });
await new Promise((r) => setTimeout(r, 600));   // longer than the old 2.2s fuse, scaled down
check('it is still listening before anyone speaks', FakeSR.live !== undefined);
say('do steel plate');
const late = await slow.promise;
check('speech that starts late is still heard', late[0] === 'do steel plate', late);

const silent = fresh.startListening({ graceMs: 300, silenceMs: 250, maxMs: 3000 });
const nothing = await silent.promise.then(() => 'resolved', (e) => e.message);
check('saying nothing at all ends with no_speech', nothing === 'no_speech', nothing);

const blocked = fresh.startListening({ graceMs: 3000, silenceMs: 250, maxMs: 3000 });
await new Promise((r) => setTimeout(r, 20));
FakeSR.live.onerror({ error: 'not-allowed' });
const denied = await blocked.promise.then(() => 'resolved', (e) => e.message);
check('a blocked microphone says so, not "no speech"', denied === 'not_allowed', denied);

const noisy = fresh.startListening({ graceMs: 3000, silenceMs: 400, maxMs: 4000 });
await new Promise((r) => setTimeout(r, 20));
FakeSR.live.onerror({ error: 'no-speech' });     // Chrome fires this freely
say('paanch tomato');
const survived = await noisy.promise.then((r) => r[0], (e) => 'REJECTED ' + e.message);
check('a stray no-speech error does not end the order', survived === 'paanch tomato', survived);

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
