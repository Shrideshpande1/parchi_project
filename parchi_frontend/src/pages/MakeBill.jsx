import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { AppBar, ThemeToggle, StatusStrip } from '../components/layout/Shell.jsx';
import { Button, IconButton, Chip } from '../components/ui/Button.jsx';
import { SearchInput, TextInput, MoneyInput } from '../components/ui/Field.jsx';
import { Icon } from '../components/ui/Icon.jsx';
import { Stepper } from '../components/ui/Stepper.jsx';
import { NumPad } from '../components/ui/NumPad.jsx';
import { ItemTile } from '../components/ui/Tile.jsx';
import { MoneyText } from '../components/ui/Money.jsx';
import { Sheet } from '../components/ui/Sheet.jsx';
import { InlineAddRow } from '../components/InlineAddRow.jsx';
import { QuickAddStrip } from '../components/QuickAddStrip.jsx';
import { EmptyState, TileSkeleton } from '../components/ui/Feedback.jsx';
import { useCategories, useItemSearch, useBillsInvalidator, useCatalogueInvalidator } from '../hooks/useQueries.js';
import { useDebounced } from '../hooks/useDebounced.js';
import {
  useBillStore, useBillLines, useStockWarnings,
  selectItemsTotal, selectCount, selectTotal,
} from '../store/billStore.js';
import { useAuthStore, useShop, useIsOwner } from '../store/authStore.js';
import { useUiStore, toastError, toast } from '../store/uiStore.js';
import { api } from '../lib/api.js';
import { enqueueBill } from '../lib/offlineQueue.js';
import { thumb } from '../lib/photos.js';
import { formatInr, formatQty, isLooseUnit, toPaise, toRupees, unitLabel } from '../lib/money.js';
import { useT, useI18n } from '../i18n/index.jsx';
import { tap, tapSuccess } from '../lib/haptics.js';
import { voiceSupported, startListening, matchOrders, isConfident } from '../lib/voice.js';

/** True when this bill charges something other than the shop's saved rate. */
const repriced = (l) => l.listPrice !== undefined && l.price !== l.listPrice;

/** "paper glass" -> "Paper Glass", so a spoken name reads like a name. */
const titleCase = (s) =>
  String(s || '')
    .split(' ')
    .filter(Boolean)
    .map((w) => w[0].toUpperCase() + w.slice(1))
    .join(' ');

const PAYMENT_MODES = [
  { value: 'cash', icon: 'payments', key: 'bill.cash' },
  { value: 'upi', icon: 'qr_code_2', key: 'bill.upi' },
  { value: 'credit', icon: 'schedule', key: 'bill.credit' },
];

export default function MakeBill() {
  const t = useT();
  const { locale } = useI18n();
  const navigate = useNavigate();
  const shop = useShop();
  const isOwner = useIsOwner();
  // local rates move daily; whether staff may type one is the owner's call
  const mayReprice = isOwner || Boolean(shop?.settings?.staffCanChangePrice);
  const online = useUiStore((s) => s.online);
  const invalidateBills = useBillsInvalidator();
  const invalidateCatalogue = useCatalogueInvalidator();

  const [query, setQuery] = useState('');
  // the inline "new item" row at the top of the bill; a string is its
  // starting name, null means the row is closed
  const [adding, setAdding] = useState(null);
  // things heard in a spoken order that the catalogue has never seen, waiting
  // one at a time for the shopkeeper to say what they cost
  const [newQueue, setNewQueue] = useState([]);
  const search = useDebounced(query.trim(), 250);
  const [categoryId, setCategoryId] = useState(null);
  const [sheetOpen, setSheetOpen] = useState(true);
  const [extrasOpen, setExtrasOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  // { kind: 'qty' | 'price', itemId, name, unit, packSize, value }
  const [pad, setPad] = useState(null);
  // { state: 'listening' | 'picking', heard, qty, matches }
  const [voice, setVoice] = useState(null);
  const listener = useRef(null);

  const categories = useCategories({ withCounts: false });
  const items = useItemSearch(search, { ...(categoryId ? { categoryId } : {}) });

  const bill = useBillStore();
  const lines = useBillLines();
  const itemsTotal = useBillStore(selectItemsTotal);
  const count = useBillStore(selectCount);
  const total = useBillStore(selectTotal);
  const warnings = useStockWarnings();

  // keep the stock figure on each line fresh as the catalogue reloads
  useEffect(() => {
    const list = items.all;
    if (!list.length) return;
    const byId = new Map(list.map((i) => [String(i.id), i]));
    for (const line of lines) {
      const live = byId.get(line.itemId);
      if (live && live.stock !== line.stock) {
        useBillStore.setState((s) => ({
          lines: { ...s.lines, [line.itemId]: { ...s.lines[line.itemId], stock: live.stock } },
        }));
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [items.all]);

  const qtyOf = useMemo(
    () => Object.fromEntries(lines.map((l) => [l.itemId, l.qty])),
    [lines]
  );

  async function save() {
    if (!lines.length) return;
    setSaving(true);
    const payload = bill.toPayload();

    try {
      if (!online) {
        // the bill is made now and synced later; the receipt opens straight away
        const queued = enqueueBill(payload, { shop, snapshot: lines });
        bill.clear();
        tapSuccess();
        toast(t('bill.queued'), { type: 'info' });
        navigate(`/bill/offline/${queued.clientId}`, { replace: true });
        return;
      }

      const res = await api.bills.create(payload);
      bill.clear();
      invalidateBills();
      tapSuccess();

      // The bill is saved by now, so these are counts, not a queue of toasts
      // to tap through: one line per kind of problem, however many items.
      const warned = res.warnings || [];
      const tally = (...codes) => warned.filter((w) => codes.includes(w.code)).length;
      const noun = (n) => (n === 1 ? t('common.item') : t('common.items'));

      const gone = tally('item_gone', 'item_inactive');
      const dropped = tally('item_gone_dropped');
      const short = tally('stock_short');

      if (gone) toast(t('bill.someNotInStock', { count: gone, noun: noun(gone) }), { type: 'info', ms: 4000 });
      if (short) toast(t('bill.someShort', { count: short, noun: noun(short) }), { type: 'info', ms: 4000 });
      if (dropped) toast(t('bill.someDropped', { count: dropped, noun: noun(dropped) }), { type: 'error', ms: 5000 });
      navigate(`/bill/${res.bill.id}`, { replace: true });
    } catch (err) {
      if (err.status === 0 || err.message?.includes('Failed to fetch')) {
        const queued = enqueueBill(payload, { shop, snapshot: lines });
        bill.clear();
        toast(t('bill.queued'), { type: 'info' });
        navigate(`/bill/offline/${queued.clientId}`, { replace: true });
      } else {
        toastError(err);
      }
    } finally {
      setSaving(false);
    }
  }


  /* ---- saying the order out loud ----
   * For a shopkeeper who does not read, the fastest path to a line is their
   * own voice. A confident single match goes straight in; anything less asks,
   * because a wrong item on a bill is worse than one extra tap.
   */
  const canSpeak = voiceSupported();

  async function startVoice() {
    if (!canSpeak) return toast(t('bill.voiceOff'), { type: 'error' });
    tap();
    setVoice({ state: 'listening', heard: '', mic: 'starting' });
    // stays open across the pauses in "char paper glass ... do steel plate",
    // and ends on silence, on the button, or at the 20s cap
    const handle = startListening({
      locale,
      onPartial: (heard) => setVoice((v) => (v ? { ...v, heard } : v)),
      onState: (mic) => setVoice((v) => (v ? { ...v, mic } : v)),
    });
    listener.current = handle;
    try {
      const transcripts = await handle.promise;
      const catalogue = items.all;
      // one sentence can hold several orders: "char paper glass do steel plate"
      const { heard, orders } = matchOrders(transcripts, catalogue);

      if (!orders.length) {
        setVoice(null);
        toast(t('bill.voiceNoMatch', { text: heard }), { type: 'error', ms: 3500 });
        return;
      }

      // Everything clear goes in at once. Anything that could be two different
      // items waits in a queue to be tapped, so one unclear word does not cost
      // the shopkeeper the rest of the sentence.
      const added = [];
      const unclear = [];
      const unknown = [];
      for (const order of orders) {
        // heard by name, but this shop has never sold one: ask the rate and
        // it joins the catalogue on the way onto the bill
        if (order.unknown) {
          unknown.push({ name: titleCase(order.unknown), qty: order.qty ?? 1 });
        } else if (isConfident(order)) {
          added.push(addSpoken(order.matches[0].item, order.qty, { quiet: true }));
        } else {
          unclear.push(order);
        }
      }

      const names = added.filter(Boolean);
      if (names.length) {
        tapSuccess();
        toast(t('bill.heard', { text: names.join(', ') }), { type: 'info', ms: 3500 });
        setSheetOpen(true);
      }

      // Unclear items are tapped first, then the new ones are priced: both
      // queues want the screen, and guessing wrong costs more than waiting.
      if (unknown.length) setNewQueue(unknown);
      if (unclear.length) setVoice({ state: 'picking', heard, queue: unclear });
      else setVoice(null);
    } catch (err) {
      setVoice(null);
      const why = {
        no_speech: 'bill.heardNothing',
        not_allowed: 'bill.micBlocked',
        no_microphone: 'bill.micMissing',
        network: 'bill.micNetwork',
      }[err.message];
      if (why) toast(t(why), { type: 'error', ms: 5000 });
      else if (err.message !== 'aborted') toast(t('bill.voiceOff'), { type: 'error' });
    } finally {
      listener.current = null;
    }
  }

  /** Closing the sheet throws away whatever was being said. */
  function cancelVoice() {
    listener.current?.abort();
    listener.current = null;
    setVoice(null);
  }

  /** Adds one heard item. Returns what it added, for the summary toast. */
  function addSpoken(item, qty, { quiet = false } = {}) {
    const loose = isLooseUnit(item.unit);
    if (qty === null || qty === undefined) {
      // heard the item but not how many: ask, rather than guess
      if (loose) {
        setPad({ kind: 'qty', itemId: String(item.id), item, name: item.name, unit: item.unit, value: '' });
        return null;
      }
      qty = 1;
    }
    if (!loose) qty = Math.max(1, Math.round(qty));
    bill.addItem(item, qty);
    if (!quiet) {
      setSheetOpen(true);
      tapSuccess();
      toast(t('bill.heard', { text: `${formatQty(qty)} \u00d7 ${item.name}` }), { type: 'info' });
    }
    return `${formatQty(qty)} \u00d7 ${item.name}`;
  }

  /** Takes the next unclear order off the queue once one is settled. */
  function nextUnclear() {
    setVoice((v) => {
      if (!v) return null;
      const queue = v.queue.slice(1);
      return queue.length ? { ...v, queue } : null;
    });
  }

  const current = voice?.queue?.[0];
  const voiceSheet = voice ? (
    <Sheet
      open
      onClose={voice.state === 'listening' ? cancelVoice : () => setVoice(null)}
      title={t('bill.listening')}
    >
      <div className="flex flex-col gap-gutter-md pb-safe">
        {voice.state === 'listening' ? (
          <div className="flex flex-col items-center gap-gutter-md py-gutter-lg">
            <span className="relative flex items-center justify-center w-20 h-20 rounded-full bg-saffron text-on-saffron">
              <span className="absolute inset-0 rounded-full bg-saffron/40 animate-ping" />
              <Icon name="mic" size={34} />
            </span>
            <p aria-live="polite" className="font-body text-body-lg text-center min-h-10 px-gutter-md">
              {voice.heard ||
                t(voice.mic === 'starting' ? 'bill.micStarting' : 'bill.speakNow')}
            </p>
            {/* keep talking, pause as long as you like -- this is the end */}
            <Button
              size="lg"
              full
              icon="check"
              onClick={() => listener.current?.stop()}
            >
              {t('common.done')}
            </Button>
          </div>
        ) : current ? (
          <>
            <p className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant text-center">
              {t('bill.heard', { text: current.words.join(' ') })}
              {voice.queue.length > 1 && (
                <span className="block text-label-sm opacity-70">
                  {t('bill.oneOf', { n: voice.queue.length })}
                </span>
              )}
            </p>
            <div className="flex flex-col gap-gutter-sm">
              {current.matches.map(({ item }) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    addSpoken(item, current.qty);
                    nextUnclear();
                  }}
                  className="flex items-center gap-gutter-md p-gutter-sm rounded-md text-left
                    bg-light-surface-container dark:bg-dark-surface-container"
                >
                  {item.imageUrl ? (
                    <img src={thumb(item.imageUrl, 120)} alt="" className="w-12 h-12 rounded-md object-cover" />
                  ) : (
                    <span className="w-12 h-12 rounded-md flex items-center justify-center bg-saffron-soft">
                      <Icon name="image" size={22} className="text-saffron" />
                    </span>
                  )}
                  <span className="min-w-0 flex-1">
                    <span className="block font-body text-label-lg truncate">{item.name}</span>
                    <span className="block font-body text-label-sm opacity-70">
                      {formatInr(item.price)} / {unitLabel(item, { short: true })}
                      {current.qty ? ` \u00b7 ${formatQty(current.qty)}` : ''}
                    </span>
                  </span>
                </button>
              ))}
            </div>
            <Button variant="ghost" full onClick={nextUnclear}>
              {t('common.skip')}
            </Button>
          </>
        ) : null}
      </div>
    </Sheet>
  ) : null;

  /**
   * Creates something heard in a spoken order but never typed into the shop,
   * at the rate just given, and puts it on the bill.
   */
  async function createSpokenItem({ name, qty }, pricePaise) {
    try {
      const { item } = await api.items.create({
        categoryId: null,
        name,
        price: pricePaise,
        unit: 'piece',
        stock: 0,
      });
      invalidateCatalogue();
      bill.addItem(item, qty);
      setSheetOpen(true);
      tapSuccess();
    } catch (err) {
      toastError(err);
    }
  }

  // One price at a time: the pad closes itself on submit, so the next unknown
  // is opened from here once it has.
  useEffect(() => {
    if (pad || !newQueue.length) return;
    const next = newQueue[0];
    setPad({
      kind: 'newItem',
      name: next.name,
      qty: next.qty,
      unit: 'piece',
      value: '',
    });
  }, [pad, newQueue]);

  const closePad = () => {
    // dismissing a price question drops that item rather than asking again
    if (pad?.kind === 'newItem') setNewQueue((q) => q.slice(1));
    setPad(null);
  };

  const padSubmit = (value) => {
    if (!pad) return;
    if (pad.kind === 'newItem') {
      createSpokenItem({ name: pad.name, qty: pad.qty }, toPaise(value));
      return;
    }
    if (pad.kind === 'qty') {
      // counted goods never sell as 2.5 glasses
      const qty = isLooseUnit(pad.unit) ? value : Math.max(0, Math.round(value));
      if (pad.replace) bill.setQty(pad.itemId, qty);
      else if (qty > 0) {
        bill.addItem(pad.item, qty);
        setSheetOpen(true);
      }
    } else {
      // the pad speaks rupees; everything below it speaks paise
      bill.setPrice(pad.itemId, toPaise(value));
    }
  };

  const numPad = pad ? (
    <NumPad
      open
      onClose={closePad}
      onSubmit={padSubmit}
      title={
        pad.kind === 'qty'
          ? t('bill.howMuch', { name: pad.name })
          : pad.kind === 'newItem'
            ? t('bill.newRate', { name: pad.name })
            : t('bill.todaysRate', { name: pad.name })
      }
      subtitle={
        pad.kind === 'price' && pad.listPrice !== undefined
          ? t('bill.shopRate', { price: formatInr(pad.listPrice) })
          : pad.kind === 'newItem'
            ? t('bill.newRateHint', { qty: formatQty(pad.qty) })
            : undefined
      }
      initial={pad.value}
      prefix={pad.kind === 'qty' ? '' : '\u20B9'}
      suffix={pad.kind === 'qty' ? unitLabel(pad, { short: true }) : t('bill.perUnit', { unit: unitLabel(pad, { short: true }) })}
      allowDecimal={pad.kind !== 'qty' || isLooseUnit(pad.unit)}
      maxDecimals={pad.kind === 'qty' ? (isLooseUnit(pad.unit) ? 3 : 0) : 2}
      submitLabel={pad.kind === 'qty' ? t('common.add') : t('common.done')}
      quick={
        pad.kind !== 'qty'
          ? []
          : isLooseUnit(pad.unit)
            ? [
                { label: '250 g', value: 0.25 },
                { label: '500 g', value: 0.5 },
                { label: '1', value: 1 },
                { label: '2', value: 2 },
                { label: '5', value: 5 },
              ].filter((q) => pad.unit === 'kg' || !q.label.includes('g'))
            : // a wedding order is 50 dona, not fifty taps on +
              [
                { label: '5', value: 5 },
                { label: '10', value: 10 },
                { label: '20', value: 20 },
                { label: '50', value: 50 },
                { label: '100', value: 100 },
              ]
      }
      footerNote={pad.kind === 'price' ? t('bill.rateNote') : undefined}
    />
  ) : null;

  const grid = (
    <>
      {/* same strip as Home: the things this shop bills most, one tap away,
          above the categories so it is the first thing in reach */}
      {!search && (
        <QuickAddStrip
          onPick={(item) => {
            if (isLooseUnit(item.unit)) {
              setPad({
                kind: 'qty',
                itemId: String(item.id),
                item,
                name: item.name,
                unit: item.unit,
                value: '',
              });
              return;
            }
            bill.addItem(item);
            setSheetOpen(true);
          }}
        />
      )}

      <nav aria-label="Categories" className="flex items-center gap-gutter-sm overflow-x-auto pb-1 lg:flex-wrap lg:overflow-visible">
        <Chip active={!categoryId} onClick={() => setCategoryId(null)}>
          {t('bill.allItems')}
        </Chip>
        {(categories.data || []).map((c) => (
          <Chip key={c.id} active={categoryId === c.id} onClick={() => setCategoryId(c.id)}>
            {c.name}
          </Chip>
        ))}
        {/* things that belong to no category are still things to sell */}
        <Chip active={categoryId === 'none'} onClick={() => setCategoryId('none')}>
          {t('bill.noCategory')}
        </Chip>
      </nav>

      {items.isLoading ? (
        <div className="grid grid-cols-4 sm:grid-cols-5 lg:grid-cols-7 gap-gutter-sm">
          <TileSkeleton count={6} />
        </div>
      ) : items.items.length ? (
        <div className="grid grid-cols-4 sm:grid-cols-5 lg:grid-cols-7 gap-gutter-sm">
          {items.items.map((item, i) => (
            <ItemTile
              key={item.id}
              item={item}
              index={i}
              qty={qtyOf[item.id] || 0}
              onClick={() => {
                tap();
                if (isLooseUnit(item.unit)) {
                  // half a kilo is a normal sale, so ask rather than add 1
                  setPad({
                    kind: 'qty',
                    itemId: String(item.id),
                    item,
                    name: item.name,
                    unit: item.unit,
                    value: '',
                  });
                  return;
                }
                bill.addItem(item);
                setSheetOpen(true);
              }}
            />
          ))}
        </div>
      ) : search ? (
        /* the shelf is always ahead of the catalogue: let the counter put the
           thing in and keep billing, instead of stopping to go to Stock */
        <EmptyState
          icon="search_off"
          title={t('bill.noMatch', { q: search })}
          body={t('bill.addAndBill')}
          actionLabel={t('bill.addNamed', { q: search })}
          onAction={() => {
            tap();
            setAdding(search);
            setSheetOpen(true);
          }}
        />
      ) : (
        <EmptyState icon="photo_camera" title={t('bill.empty')} />
      )}
    </>
  );

  const billLines = (
    <div className="divide-y divide-light-outline-variant dark:divide-dark-outline-variant">
      {adding !== null && (
        <InlineAddRow
          defaultName={adding}
          onCancel={() => setAdding(null)}
          onAdded={(item, qty) => {
            setQuery('');
            bill.addItem(item, qty);
          }}
        />
      )}
      <AnimatePresence initial={false}>
        {lines.map((l) => (
          <motion.div
            key={l.itemId}
            layout
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={{ opacity: 0, height: 0 }}
            transition={{ duration: 0.18 }}
            className="py-gutter-sm flex flex-wrap items-center gap-x-gutter-sm gap-y-gutter-xs"
          >
            {/* On a phone the name takes a row of its own -- squeezed between
                three number columns it was down to one letter. From sm up
                everything sits on one line, name left, numbers in columns. */}
            <div className="w-full sm:w-auto sm:flex-1 min-w-0">
              <p className="font-body text-label-lg text-light-on-surface dark:text-dark-on-surface truncate">
                {l.name}
              </p>
              {(repriced(l) || (typeof l.stock === 'number' && l.qty > l.stock)) && (
                <p className="font-body text-label-sm flex items-center gap-1 flex-wrap">
                  {repriced(l) && (
                    <button
                      type="button"
                      onClick={() => {
                        tap();
                        bill.resetPrice(l.itemId);
                      }}
                      className="text-light-primary dark:text-dark-primary underline"
                    >
                      {t('bill.resetRate', { price: formatInr(l.listPrice) })}
                    </button>
                  )}
                  {typeof l.stock === 'number' && l.qty > l.stock && (
                    <span className="text-light-error dark:text-dark-error">
                      only {formatQty(l.stock)} left
                    </span>
                  )}
                </p>
              )}
            </div>

            {/* the rate is the thing that moves day to day, so it is the
                thing you can tap */}
            <button
              type="button"
              disabled={!mayReprice}
              onClick={() => {
                tap();
                setPad({
                  kind: 'price',
                  itemId: l.itemId,
                  name: l.name,
                  unit: l.unit,
                  packSize: l.packSize,
                  value: String(toRupees(l.price)),
                  listPrice: l.listPrice,
                });
              }}
              className={`shrink-0 w-16 text-right font-body text-label-md tabular-nums
                inline-flex items-center justify-end gap-0.5 rounded-sm px-1 min-h-9 ${
                repriced(l)
                  ? 'bg-saffron-soft dark:bg-dark-surface-container text-light-primary dark:text-dark-primary font-semibold'
                  : mayReprice
                    ? 'text-light-on-surface-variant dark:text-dark-on-surface-variant underline decoration-dotted underline-offset-2'
                    : 'text-light-on-surface-variant dark:text-dark-on-surface-variant'
              }`}
            >
              {formatInr(l.price)}
              {mayReprice && <Icon name="edit" size={12} />}
            </button>

            {isLooseUnit(l.unit) ? (
              <button
                type="button"
                onClick={() => {
                  tap();
                  setPad({
                    kind: 'qty',
                    itemId: l.itemId,
                    name: l.name,
                    unit: l.unit,
                    value: String(l.qty),
                    replace: true,
                  });
                }}
                className="shrink-0 min-h-9 px-3 rounded-md font-mono text-mono-lg tabular-nums
                  bg-light-surface-container dark:bg-dark-surface-container
                  text-light-on-surface dark:text-dark-on-surface
                  border border-light-outline-variant dark:border-dark-outline-variant
                  flex items-center gap-1"
              >
                {formatQty(l.qty)}
                <span className="text-label-sm opacity-60">{unitLabel(l, { short: true })}</span>
                <Icon name="edit" size={12} />
              </button>
            ) : (
              <Stepper
                label={l.name}
                value={l.qty}
                min={0}
                onChange={(qty) => bill.setQty(l.itemId, qty)}
                onTapValue={() =>
                  setPad({
                    kind: 'qty',
                    itemId: l.itemId,
                    name: l.name,
                    unit: l.unit,
                    packSize: l.packSize,
                    value: String(l.qty),
                    replace: true,
                  })
                }
              />
            )}

            <strong className="shrink-0 ml-auto w-16 text-right font-body text-label-lg tabular-nums
              text-teal-total dark:text-dark-secondary">
              {formatInr(Math.round(l.price * l.qty))}
            </strong>
          </motion.div>
        ))}
      </AnimatePresence>
      {!lines.length && adding === null && (
        <p className="py-gutter-lg text-center font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
          {t('bill.empty')}
        </p>
      )}
    </div>
  );

  const extras = (
    <Sheet
      open={extrasOpen}
      onClose={() => setExtrasOpen(false)}
      title={t('bill.customer')}
      footer={
        <Button full onClick={() => setExtrasOpen(false)}>
          {t('common.save')}
        </Button>
      }
    >
      <TextInput
        label={t('bill.customerName')}
        value={bill.customer.name}
        onChange={(e) => bill.setCustomer({ name: e.target.value })}
      />
      <TextInput
        label={t('bill.customerPhone')}
        type="tel"
        inputMode="tel"
        mono
        value={bill.customer.phone}
        onChange={(e) => bill.setCustomer({ phone: e.target.value })}
      />
      <div className="grid grid-cols-2 gap-gutter-sm">
        <MoneyInput
          label={t('bill.charges')}
          valuePaise={bill.charges}
          onChangePaise={bill.setCharges}
        />
        <MoneyInput
          label={t('bill.discount')}
          valuePaise={bill.discount}
          onChangePaise={bill.setDiscount}
        />
      </div>
      <div className="flex flex-col gap-gutter-xs">
        <span className="font-body text-label-md text-light-on-surface dark:text-dark-on-surface">
          {t('bill.paymentMode')}
        </span>
        <div className="grid grid-cols-3 gap-gutter-sm">
          {PAYMENT_MODES.map((m) => (
            <button
              key={m.value}
              type="button"
              onClick={() => bill.setPaymentMode(m.value)}
              className={`min-h-10 rounded-md font-body text-label-md inline-flex items-center justify-center gap-1 ${
                bill.paymentMode === m.value
                  ? 'bg-saffron text-on-saffron'
                  : 'bg-light-surface-container dark:bg-dark-surface-container text-light-on-surface dark:text-dark-on-surface'
              }`}
            >
              <Icon name={m.icon} size={18} />
              {t(m.key)}
            </button>
          ))}
        </div>
      </div>
    </Sheet>
  );

  return (
    <div className="min-h-screen bg-light-background dark:bg-dark-background flex flex-col lg:max-w-none">
      <StatusStrip />
      <AppBar
        title={t('bill.title')}
        subtitle={shop?.name}
        back={() => navigate('/')}
        actions={
          <>
            <IconButton
              icon="person_add"
              label={t('bill.customer')}
              size={38}
              onClick={() => setExtrasOpen(true)}
            />
            <ThemeToggle size={38} />
          </>
        }
      />

      {/* phone: full-width picker with a pull-up bill sheet.
          tablet (lg+): tiles on the left, the live bill on the right. */}
      <div className="flex-1 lg:grid lg:grid-cols-12">
        <main className="lg:col-span-8 p-gutter-lg flex flex-col gap-gutter-md pb-56 lg:pb-gutter-lg lg:border-r border-light-outline-variant dark:border-dark-outline-variant">
          {/* stays put while the tiles scroll: with a few dozen items the
              search was off the top of the screen exactly when it was wanted */}
          <div
            className="sticky top-0 z-20 -mx-gutter-lg px-gutter-lg py-gutter-sm
              bg-light-background/95 dark:bg-dark-background/95 backdrop-blur
              flex items-center gap-gutter-sm"
          >
            <div className="flex-1 min-w-0">
              <SearchInput
                placeholder={t('bill.searchPlaceholder')}
                aria-label={t('bill.searchPlaceholder')}
                value={query}
                onChange={(e) => setQuery(e.target.value)}
              />
            </div>
            {/* always here, not only when a search comes up empty: the
                shopkeeper usually knows the thing is missing before typing */}
            <button
              type="button"
              onClick={() => {
                tap();
                setAdding(query.trim());
                setSheetOpen(true);
              }}
              aria-label={t('bill.addItem')}
              title={t('bill.addItem')}
              className="shrink-0 w-10 h-10 rounded-full bg-saffron-soft dark:bg-dark-surface-container
                text-light-primary dark:text-dark-primary border border-saffron/40
                flex items-center justify-center
                active:scale-95 transition-transform duration-tile-press ease-tile-press"
            >
              <Icon name="add" size={20} />
            </button>
            {canSpeak && (
              <button
                type="button"
                onClick={startVoice}
                aria-label={t('bill.listening')}
                className="shrink-0 w-10 h-10 rounded-full bg-saffron text-on-saffron shadow-sm
                  flex items-center justify-center
                  active:scale-95 transition-transform duration-tile-press ease-tile-press"
              >
                <Icon name="mic" size={20} />
              </button>
            )}
          </div>
          {grid}
        </main>

        <aside className="hidden lg:flex lg:col-span-4 bg-light-surface dark:bg-dark-surface flex-col h-[calc(100vh-73px)] sticky top-[73px]">
          <div className="p-gutter-lg border-b border-light-outline-variant dark:border-dark-outline-variant flex items-center justify-between">
            <div>
              <h2 className="font-body text-title-lg text-light-on-surface dark:text-dark-on-surface">
                {t('bill.currentBill')}
              </h2>
              <p className="font-body text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                {t('bill.selected', { count })}
              </p>
            </div>
            <Button variant="secondary" size="sm" onClick={bill.clear} disabled={!lines.length}>
              {t('bill.clear')}
            </Button>
          </div>

          <div className="flex-1 overflow-y-auto px-gutter-lg">{billLines}</div>

          <BillFooter
            t={t}
            itemsTotal={itemsTotal}
            charges={bill.charges}
            discount={bill.discount}
            total={total}
            saving={saving}
            disabled={!lines.length}
            onSave={save}
            onExtras={() => setExtrasOpen(true)}
            paymentMode={bill.paymentMode}
            large
          />
        </aside>
      </div>

      {/* the phone's pull-up bill sheet */}
      <section
        aria-label={t('bill.currentBill')}
        className="lg:hidden fixed bottom-0 inset-x-0 max-w-[480px] mx-auto z-30
          bg-light-surface dark:bg-dark-surface rounded-t-xl
          border-t border-light-outline-variant dark:border-dark-outline-variant shadow-2xl pb-safe"
      >
        <div className="w-full px-gutter-lg pt-gutter-xs pb-gutter-sm flex flex-col items-center gap-gutter-xs border-b border-light-outline-variant dark:border-dark-outline-variant">
          <button
            type="button"
            onClick={() => setSheetOpen((v) => !v)}
            aria-label={t('bill.currentBill')}
            className="w-full flex justify-center py-1"
          >
            <span className="w-10 h-1 rounded-full bg-light-outline-variant dark:bg-dark-outline-variant" />
          </button>
          <div className="w-full flex items-center justify-between">
            <div className="flex items-center gap-gutter-sm min-w-0">
              <Icon name="receipt_long" size={16} className="text-saffron shrink-0" />
              <span className="font-body text-title-md text-light-on-surface dark:text-dark-on-surface truncate">
                {t('bill.currentBill')}
              </span>
              <span className="shrink-0 px-2 py-0.5 rounded-full bg-teal-soft dark:bg-dark-secondary-container text-teal-total dark:text-dark-on-secondary-container font-body text-label-sm tabular-nums">
                {count} {count === 1 ? t('common.item') : t('common.items')}
              </span>
              {/* straight to a blank row: the fastest path to something the
                  catalogue has never heard of */}
              <button
                type="button"
                onClick={() => {
                  tap();
                  setAdding('');
                  setSheetOpen(true);
                }}
                aria-label={t('bill.addItem')}
                title={t('bill.addItem')}
                className="shrink-0 h-7 w-7 rounded-full bg-saffron-soft dark:bg-dark-surface-container
                  text-light-primary dark:text-dark-primary border border-saffron/40
                  flex items-center justify-center
                  active:scale-95 transition-transform duration-tile-press"
              >
                <Icon name="add" size={16} />
              </button>
            </div>
            <button
              type="button"
              onClick={() => setSheetOpen((v) => !v)}
              aria-label={t('bill.currentBill')}
              className="shrink-0 h-7 w-7 flex items-center justify-center"
            >
              <Icon
                name="keyboard_arrow_down"
                size={18}
                className={`text-light-on-surface-variant dark:text-dark-on-surface-variant transition-transform duration-sheet-enter ${
                  sheetOpen ? '' : 'rotate-180'
                }`}
              />
            </button>
          </div>
        </div>

        <AnimatePresence initial={false}>
          {sheetOpen && (
            <motion.div
              initial={{ height: 0 }}
              animate={{ height: 'auto' }}
              exit={{ height: 0 }}
              transition={{ duration: 0.22, ease: [0.2, 0, 0, 1] }}
              className="overflow-hidden"
            >
              <div className="max-h-52 overflow-y-auto px-gutter-lg py-gutter-sm">{billLines}</div>
            </motion.div>
          )}
        </AnimatePresence>

        <BillFooter
          t={t}
          itemsTotal={itemsTotal}
          charges={bill.charges}
          discount={bill.discount}
          total={total}
          saving={saving}
          disabled={!lines.length}
          onSave={save}
          onExtras={() => setExtrasOpen(true)}
          paymentMode={bill.paymentMode}
        />
      </section>

      {extras}
      {numPad}
      {voiceSheet}

      {warnings.length > 0 && (
        <span className="sr-only" role="status">
          {warnings.map((w) => t('bill.stockShort', w)).join('. ')}
        </span>
      )}
    </div>
  );
}

function BillFooter({
  t, itemsTotal, charges, discount, total, saving, disabled, onSave, onExtras, paymentMode, large,
}) {
  const hasExtras = charges > 0 || discount > 0;
  return (
    <div className="px-gutter-lg py-gutter-md bg-light-surface-container-low dark:bg-dark-surface-container border-t border-light-outline-variant dark:border-dark-outline-variant flex flex-col gap-gutter-sm">
      {hasExtras && (
        <div className="flex flex-col gap-0.5 font-body text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
          <div className="flex justify-between">
            <span>{t('common.items')}</span>
            <span>{formatInr(itemsTotal)}</span>
          </div>
          {charges > 0 && (
            <div className="flex justify-between">
              <span>{t('bill.charges')}</span>
              <span>+{formatInr(charges)}</span>
            </div>
          )}
          {discount > 0 && (
            <div className="flex justify-between">
              <span>{t('bill.discount')}</span>
              <span>−{formatInr(discount)}</span>
            </div>
          )}
        </div>
      )}

      <div className="flex items-center justify-between gap-gutter-md">
        <div className="min-w-0">
          <p className="font-body text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
            {t('common.total')}
            {paymentMode === 'credit' && (
              <span className="ml-1 text-warning">· {t('bill.credit')}</span>
            )}
          </p>
          <MoneyText
            paise={total}
            className={`font-headline text-teal-total dark:text-dark-secondary ${
              large ? 'text-display-lg' : 'text-display-lg-mobile'
            }`}
          />
        </div>

        <div className="flex items-center gap-gutter-sm">
          <IconButton icon="tune" label={t('bill.customer')} size={38} onClick={onExtras} className="lg:flex hidden" />
          <Button
            icon={large ? 'print' : 'receipt'}
            loading={saving}
            disabled={disabled}
            onClick={onSave}
            className="flex-1"
          >
            {large ? t('bill.savePrint') : t('bill.save')}
          </Button>
        </div>
      </div>
    </div>
  );
}
