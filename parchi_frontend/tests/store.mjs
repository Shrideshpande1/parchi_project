/**
 * Store selectors, in Node.
 *   npm run test:store
 *
 * The point of this file is the stability check at the bottom. A zustand
 * selector that builds new objects makes React's snapshot change on every
 * read, and the app dies with "Maximum update depth exceeded" -- but only
 * once the selector has something to return, so an empty cart hides it.
 * These checks run the selectors directly, with no browser.
 */
// the store persists to localStorage; Node has none, so stand one in first
const memory = new Map();
global.localStorage = {
  getItem: (k) => (memory.has(k) ? memory.get(k) : null),
  setItem: (k, v) => memory.set(k, String(v)),
  removeItem: (k) => memory.delete(k),
  clear: () => memory.clear(),
};

const { useBillStore, selectItemsTotal, selectCount, selectTotal, selectRepricedCount, roundQty } =
  await import('../src/store/billStore.js');
const { shallow } = await import('zustand/shallow');

let pass = 0;
let fail = 0;
const check = (label, ok, extra) => {
  if (ok) { pass += 1; console.log('  ok   ' + label); }
  else { fail += 1; console.log('  FAIL ' + label, extra === undefined ? '' : JSON.stringify(extra)); }
};

const store = useBillStore;
const reset = () => store.getState().clear();

const GLASS = { id: 'a1', name: 'Paper Glass', price: 2500, unit: 'pack', packSize: 100, stock: 4 };
const TOMATO = { id: 'a2', name: 'Tomato', price: 4000, unit: 'kg', stock: 10 };
const JACKET = { id: 'a3', name: 'Jacket', price: 40000, unit: 'piece', stock: 0 };

console.log('\n== the cart ==');
reset();
store.getState().addItem(GLASS);
store.getState().addItem(GLASS);
check('tapping a tile twice adds up', store.getState().lines.a1.qty === 2, store.getState().lines.a1);
check('line total is price x qty', selectItemsTotal(store.getState()) === 5000, selectItemsTotal(store.getState()));

store.getState().addItem(TOMATO, 1.5);
check('weights keep their fraction', store.getState().lines.a2.qty === 1.5, store.getState().lines.a2.qty);
check('1.5 kg at 40 is 60', selectItemsTotal(store.getState()) === 5000 + 6000, selectItemsTotal(store.getState()));
check('count adds whole and part', selectCount(store.getState()) === 3.5, selectCount(store.getState()));

console.log("\n== today's rate ==");
store.getState().setPrice('a2', 5000);
check('the typed rate is used', store.getState().lines.a2.price === 5000, store.getState().lines.a2);
check('the shop rate is kept beside it', store.getState().lines.a2.listPrice === 4000, store.getState().lines.a2);
check('one line is marked repriced', selectRepricedCount(store.getState()) === 1, selectRepricedCount(store.getState()));
check('total uses the typed rate', selectItemsTotal(store.getState()) === 5000 + 7500, selectItemsTotal(store.getState()));

const payload = store.getState().toPayload();
check(
  'only the repriced line carries a price',
  payload.lines.filter((l) => l.price !== undefined).length === 1 &&
    payload.lines.find((l) => l.itemId === 'a2').price === 5000,
  payload.lines
);

store.getState().resetPrice('a2');
check('resetting goes back to the shop rate', store.getState().lines.a2.price === 4000, store.getState().lines.a2.price);
check('and the payload drops the override', store.getState().toPayload().lines.every((l) => l.price === undefined), store.getState().toPayload().lines);

console.log('\n== rounding ==');
reset();
store.getState().addItem(TOMATO, 0.25);
store.getState().setPrice('a2', 4500);
check('a part kilo rounds to whole paise', selectItemsTotal(store.getState()) === 1125, selectItemsTotal(store.getState()));
check('roundQty keeps 3 decimals', roundQty(0.1 + 0.2) === 0.3, roundQty(0.1 + 0.2));
store.getState().setQty('a2', 1.0005);
check('a 4th decimal is rounded away', store.getState().lines.a2.qty === 1.001, store.getState().lines.a2.qty);

console.log('\n== selector stability (the infinite-render guard) ==');
/**
 * Reading the same state twice must give results that are shallow-equal.
 * If they are not, useShallow can never cache and the component loops.
 */
const stable = (label, selector) => {
  const a = selector(store.getState());
  const b = selector(store.getState());
  check(label, shallow(a, b), { a, b });
};

reset();
store.getState().addItem(GLASS, 2);
stable('lines, empty-ish cart', (s) => Object.values(s.lines));

// the case that actually broke: a line over its stock, so the list is not empty
store.getState().addItem(JACKET, 1);
store.getState().addItem(GLASS, 10);
const short = (s) => Object.values(s.lines).filter((l) => typeof l.stock === 'number' && l.qty > l.stock);
check('two lines are over stock', short(store.getState()).length === 2, short(store.getState()).map((l) => l.name));
stable('short lines, with results to return', short);

// Proof that the check above is worth having: this is the shape the selector
// used to return, and it is never shallow-equal to itself.
const mappedShort = (st) => short(st).map((l) => ({ itemId: l.itemId, available: l.stock }));
check(
  'a selector that maps to new objects is never stable',
  !shallow(mappedShort(store.getState()), mappedShort(store.getState()))
);
stable('held bills', (s) => s.held);

check(
  'number selectors are plain values',
  [selectItemsTotal, selectCount, selectTotal, selectRepricedCount].every(
    (f) => typeof f(store.getState()) === 'number'
  )
);

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
