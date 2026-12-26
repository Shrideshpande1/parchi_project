import { useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { motion } from 'framer-motion';
import { Screen, AppBar } from '../components/layout/Shell.jsx';
import { Button, IconButton } from '../components/ui/Button.jsx';
import { Badge } from '../components/ui/Money.jsx';
import { Icon } from '../components/ui/Icon.jsx';
import { ConfirmDialog } from '../components/ui/Sheet.jsx';
import { ErrorState, Spinner } from '../components/ui/Feedback.jsx';
import { ReceiptPaper } from '../components/ReceiptPaper.jsx';
import { useBill, useBillsInvalidator, useItemSearch } from '../hooks/useQueries.js';
import { useBillStore } from '../store/billStore.js';
import { api } from '../lib/api.js';
import { queuedBills } from '../lib/offlineQueue.js';
import { upiPayload } from '../lib/upi.js';
import { useShop, useIsOwner } from '../store/authStore.js';
import { useT } from '../i18n/index.jsx';
import { toastError, toastSuccess, toast } from '../store/uiStore.js';
import { downloadPdf, shareReceipt } from '../lib/share.js';
import * as printer from '../lib/printer.js';
import { formatInr } from '../lib/money.js';

export default function BillReceipt() {
  const { id, clientId } = useParams();
  const offline = Boolean(clientId);
  const t = useT();
  const navigate = useNavigate();
  const shop = useShop();
  const isOwner = useIsOwner();
  const invalidateBills = useBillsInvalidator();
  const paperRef = useRef(null);

  const [busy, setBusy] = useState(null);
  const [confirmVoid, setConfirmVoid] = useState(false);
  // only for the stock and picture a saved line does not carry
  const items = useItemSearch('');
  // some customers pay cash and do not want a payment QR on their copy
  const [withUpi, setWithUpi] = useState(true);
  const [waLink, setWaLink] = useState(null);

  const saved = useBill(offline ? null : id);

  // an offline bill has no server copy yet: build the receipt from the queue
  const local = offline ? buildLocalReceipt(clientId, shop) : null;

  if (offline && !local) {
    return (
      <Screen nav={false}>
        <AppBar title={t('receipt.title')} back={() => navigate('/')} />
        <ErrorState error={{ message: 'That queued bill is no longer on this phone.' }} />
      </Screen>
    );
  }

  if (!offline && saved.isLoading) {
    return (
      <Screen nav={false}>
        <AppBar title={t('receipt.title')} back={() => navigate('/')} />
        <div className="flex-1 flex items-center justify-center">
          <Spinner size={32} className="text-saffron" />
        </div>
      </Screen>
    );
  }
  if (!offline && saved.isError) {
    return (
      <Screen nav={false}>
        <AppBar title={t('receipt.title')} back={() => navigate('/')} />
        <ErrorState error={saved.error} onRetry={saved.refetch} />
      </Screen>
    );
  }

  const data = offline ? local : saved.data;
  const { bill } = data;
  const shopInfo = data.shop;
  const upiFull =
    data.upi ||
    upiPayload({
      upiId: shopInfo.upiId,
      shopName: shopInfo.name,
      totalPaise: bill.total,
      billNo: bill.billNo,
    });
  const upi = withUpi ? upiFull : null;

  const filename = `${bill.billNo.replace(/[/\\]/g, '-')}.pdf`;

  async function run(key, fn) {
    setBusy(key);
    try {
      await fn();
    } catch (err) {
      toastError(err);
    } finally {
      setBusy(null);
    }
  }

  const print = () =>
    run('print', async () => {
      if (printer.isSupported()) {
        await printer.printReceipt({ bill, shop: shopInfo, upi });
        toastSuccess('Sent to printer');
      } else {
        toast(t('settings.printerUnsupported'), { type: 'info' });
        printer.printViaBrowser();
      }
    });

  const whatsapp = () =>
    run('whatsapp', async () => {
      setWaLink(null);
      const how = await shareReceipt(paperRef.current, {
        bill, shop: shopInfo, phone: bill.customer?.phone,
      });
      if (how === 'shared') toastSuccess('Shared');
      // A window opened this late is blocked, so show the link instead of
      // failing silently the way it used to.
      else if (how?.outcome === 'failed') {
        setWaLink(how.url);
        toastError(how.error || { message: 'Could not share the bill image' });
      }
    });

  const pdf = () => run('pdf', () => downloadPdf(paperRef.current, filename));

  /** Reopens this bill at the counter; Save Bill there replaces it. */
  function editBill() {
    useBillStore.getState().editBill(bill, items.all || []);
    navigate('/bill/new');
  }

  async function voidBill() {
    setConfirmVoid(false);
    await run('void', async () => {
      await api.bills.void(bill.id, 'Voided from receipt');
      invalidateBills();
      saved.refetch();
      toastSuccess('Bill voided, stock put back');
    });
  }

  return (
    <Screen nav={false}>
      <AppBar
        title={`${t('receipt.title')} ${bill.billNo}`}
        subtitle={t('receipt.layout')}
        back={() => navigate('/')}
        actions={
          bill.status === 'void' ? (
            <Badge tone="danger">
              <Icon name="block" size={16} /> {t('receipt.voided')}
            </Badge>
          ) : offline ? (
            <Badge tone="saffron">
              <Icon name="cloud_upload" size={16} /> Queued
            </Badge>
          ) : (
            <Badge tone="teal">
              <Icon name="check_circle" size={16} /> {t('receipt.saved')}
            </Badge>
          )
        }
      />

      <main className="flex-1 px-gutter-lg py-gutter-lg flex flex-col items-center gap-gutter-lg">
        <div className="w-full max-w-[300px] h-3 rounded-full bg-light-outline dark:bg-dark-outline-variant shadow-inner" />
        <motion.div
          ref={paperRef}
          initial={{ y: -28, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          transition={{ duration: 0.28, ease: [0.2, 0, 0, 1] }}
          className="-mt-4 w-full flex justify-center"
        >
          <ReceiptPaper bill={bill} shop={shopInfo} upi={upi} />
        </motion.div>

        {offline && (
          <p className="font-body text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant text-center max-w-xs">
            {t('bill.queued')}. The bill number is final once it syncs.
          </p>
        )}
      </main>

      <footer className="sticky bottom-0 z-20 bg-light-surface dark:bg-dark-surface border-t border-light-outline-variant dark:border-dark-outline-variant px-gutter-lg py-gutter-sm flex flex-col gap-1.5 pb-safe">
        {waLink && (
          <a
            href={waLink}
            target="_blank"
            rel="noopener noreferrer"
            className="min-h-10 rounded-md bg-teal-total text-on-teal-total font-body text-label-lg
              flex items-center justify-center gap-1.5"
          >
            <Icon name="chat" size={17} />
            {t('receipt.openWhatsapp')}
          </a>
        )}

        {shopInfo.upiId && (
          <label className="flex items-center justify-between gap-gutter-sm min-h-7 font-body text-label-sm
            text-light-on-surface-variant dark:text-dark-on-surface-variant">
            <span className="flex items-center gap-1.5">
              <Icon name="qr_code_2" size={14} />
              {t('receipt.upiOnBill')}
            </span>
            <input
              type="checkbox"
              checked={withUpi}
              onChange={(e) => setWithUpi(e.target.checked)}
              className="w-4 h-4 accent-saffron"
            />
          </label>
        )}

        <div className="grid grid-cols-3 gap-gutter-sm">
          <Button size="sm" icon="print" loading={busy === 'print'} onClick={print}>
            {t('receipt.print')}
          </Button>
          <Button size="sm" variant="teal" icon="chat" loading={busy === 'whatsapp'} onClick={whatsapp}>
            {t('receipt.whatsapp')}
          </Button>
          <Button size="sm" variant="outline" icon="picture_as_pdf" loading={busy === 'pdf'} onClick={pdf}>
            {t('receipt.pdf')}
          </Button>
        </div>

        {/* Make Next Bill, Edit and Void were a stacked row each and pushed
            the receipt itself off the screen. The two owner actions are rare
            and self-evident as icons, so they sit beside the one that is not.
            Edit reopens this bill at the counter: a bill is a financial record
            and is never rewritten in place, so saving there writes a fresh
            bill and voids this one. Both are owner-only, because voiding moves
            stock back onto the shelf. */}
        <div className="flex items-center gap-gutter-sm">
          <Button
            variant="secondary"
            icon="add_shopping_cart"
            className="flex-1"
            onClick={() => navigate('/bill/new')}
          >
            {t('receipt.next')}
          </Button>

          {isOwner && !offline && bill.status !== 'void' && (
            <>
              <IconButton icon="edit" label={t('receipt.edit')} size={40} onClick={editBill} />
              <IconButton
                icon="delete"
                label={t('receipt.void')}
                size={40}
                onClick={() => setConfirmVoid(true)}
                className="text-light-error dark:text-dark-error"
              />
            </>
          )}
        </div>
      </footer>

      <ConfirmDialog
        open={confirmVoid}
        danger
        title={t('receipt.void')}
        body={`${bill.billNo} · ${formatInr(bill.total)}. The stock goes back to the shelf and the bill stays in the history, marked void.`}
        confirmLabel={t('receipt.void')}
        onConfirm={voidBill}
        onClose={() => setConfirmVoid(false)}
      />
    </Screen>
  );
}

/** Rebuilds a receipt for a bill still sitting in the offline queue. */
function buildLocalReceipt(clientId, shop) {
  const queued = queuedBills().find((b) => b.clientId === clientId);
  if (!queued || !shop) return null;

  const lines = (queued.snapshot || []).map((l) => ({
    itemId: l.itemId,
    name: l.name,
    localName: l.localName,
    unit: l.unit,
    packSize: l.packSize,
    price: l.price,
    listPrice: l.listPrice ?? l.price,
    priceChanged: l.listPrice !== undefined && l.price !== l.listPrice,
    qty: l.qty,
    // paise are whole numbers, and a part-kilo line has to round somewhere --
    // the same rounding the server does, so the synced bill matches this paper
    amount: Math.round((l.price || 0) * l.qty),
  }));
  const itemsTotal = lines.reduce((s, l) => s + l.amount, 0);

  return {
    bill: {
      id: null,
      billNo: 'PENDING',
      customer: queued.customer || { name: '', phone: '' },
      lines,
      itemsTotal,
      charges: queued.charges || 0,
      discount: queued.discount || 0,
      total: Math.max(0, itemsTotal + (queued.charges || 0) - (queued.discount || 0)),
      paymentMode: queued.paymentMode || 'cash',
      paid: queued.paid ?? queued.paymentMode !== 'credit',
      status: 'active',
      createdAt: queued.createdAt,
    },
    shop: {
      name: shop.name, address: shop.address, phone: shop.phone,
      logoUrl: shop.logoUrl, upiId: shop.upiId, billFooter: shop.billFooter,
    },
    upi: null,
  };
}
