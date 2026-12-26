import { useEffect, useState } from 'react';
import { imgSrc } from '../lib/photos.js';
import { formatAmount, formatInr, formatQty, unitLabel } from '../lib/money.js';
import { receiptStamp } from '../lib/format.js';
import { qrDataUrl } from '../lib/upi.js';
import { useT } from '../i18n/index.jsx';

/**
 * The 58mm paper, rendered exactly as it prints: monospace, dashed rules,
 * item table, total, UPI QR, footer. Held at a fixed light palette even in
 * dark mode, because real thermal paper is white.
 */
export function ReceiptPaper({ bill, shop, upi, id = 'receipt-paper' }) {
  const t = useT();
  const [qr, setQr] = useState(null);

  useEffect(() => {
    let alive = true;
    if (!upi) {
      setQr(null);
      return undefined;
    }
    qrDataUrl(upi, 240)
      .then((url) => alive && setQr(url))
      .catch(() => alive && setQr(null));
    return () => {
      alive = false;
    };
  }, [upi]);

  const count = formatQty(bill.lines.reduce((n, l) => n + l.qty, 0));

  return (
    <article
      id={id}
      aria-label="58mm receipt"
      className="w-full max-w-[290px] bg-light-surface text-light-on-surface rounded-b-md shadow-md
        border border-light-outline-variant px-4 py-5 font-mono text-mono-sm flex flex-col gap-3"
    >
      <header className="text-center flex flex-col gap-0.5">
        {shop.logoUrl && (
          <img
            src={imgSrc(shop.logoUrl)}
            alt=""
            // html2canvas needs this to put a cross-origin logo in the PDF
            crossOrigin="anonymous"
            // A square box cost a banner-shaped logo everything: fitted into
            // 48x48 it came out 48 wide and a few pixels tall. Height is what
            // is capped; the width is the paper's, and the aspect is the
            // logo's own.
            className="max-h-12 max-w-full w-auto object-contain mx-auto mb-1"
          />
        )}
        <h2 className="font-mono text-mono-lg tracking-tight text-light-on-surface uppercase">
          {shop.name}
        </h2>
        {shop.address && <p className="text-mono-sm text-light-on-surface-variant">{shop.address}</p>}
        {shop.phone && <p className="text-mono-sm text-light-on-surface-variant">Ph: {shop.phone}</p>}
      </header>

      <div className="border-t border-dashed border-light-outline" />

      <div className="flex items-center justify-between text-mono-sm gap-2">
        <span>Bill: {bill.billNo}</span>
        <span className="tabular-nums">{receiptStamp(bill.createdAt)}</span>
      </div>
      {(bill.customer?.name || bill.customer?.phone) && (
        <div className="text-mono-sm text-light-on-surface-variant">
          {[bill.customer.name, bill.customer.phone].filter(Boolean).join(' · ')}
        </div>
      )}

      <div className="border-t border-dashed border-light-outline" />

      <table className="w-full text-mono-sm tabular-nums">
        <thead>
          <tr className="border-b border-dashed border-light-outline text-left text-light-on-surface-variant">
            <th className="py-1 pr-1 font-medium w-4 text-right">#</th>
            <th className="py-1 font-medium">{t('receipt.item')}</th>
            <th className="py-1 text-center font-medium">{t('receipt.qty')}</th>
            <th className="py-1 text-right font-medium">{t('receipt.amount')}</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-dotted divide-light-outline-variant">
          {bill.lines.map((l, i) => (
            <tr key={l.itemId}>
              {/* counting the lines off the paper should not mean reading
                  every name again */}
              <td className="py-1.5 pr-1 align-top text-right text-light-on-surface-variant">
                {i + 1}
              </td>
              <td className="py-1.5 pr-1">
                {l.name}
                <br />
                <span className="text-light-on-surface-variant">
                  {/* only the rate actually charged: the shelf price this
                      bill did not use is noise on a customer's receipt */}
                  {formatInr(l.price)}/{unitLabel(l, { short: true })}
                </span>
              </td>
              <td className="py-1.5 text-center align-top">{formatQty(l.qty)}</td>
              <td className="py-1.5 text-right align-top">{formatAmount(l.amount)}</td>
            </tr>
          ))}
        </tbody>
      </table>

      <div className="border-t border-dashed border-light-outline" />

      {(bill.charges > 0 || bill.discount > 0) && (
        <div className="flex flex-col gap-0.5 text-mono-sm tabular-nums">
          {bill.charges > 0 && (
            <div className="flex justify-between">
              <span>{t('receipt.charges')}</span>
              <span>{formatAmount(bill.charges)}</span>
            </div>
          )}
          {bill.discount > 0 && (
            <div className="flex justify-between">
              <span>{t('receipt.discount')}</span>
              <span>-{formatAmount(bill.discount)}</span>
            </div>
          )}
        </div>
      )}

      <div className="flex items-baseline justify-between pt-1">
        <span className="font-mono text-mono-md">{t('receipt.totalItems', { count })}</span>
        <span className="font-headline text-headline-lg text-teal-total tabular-nums">
          {formatInr(bill.total)}
        </span>
      </div>

      {!bill.paid && (
        <p className="text-center text-mono-sm text-light-error">UNPAID · UDHAAR</p>
      )}

      <div className="border-t border-dashed border-light-outline" />

      {qr && (
        <>
          <div className="flex flex-col items-center gap-1.5 py-1 text-center">
            <img
              src={qr}
              alt="UPI QR code"
              width="108"
              height="108"
              className="border border-light-outline-variant p-1 bg-light-surface"
            />
            <p className="text-mono-sm text-light-on-surface">
              {t('receipt.scanPay', { total: formatInr(bill.total) })}
            </p>
            <p className="text-mono-sm text-light-on-surface-variant">{shop.upiId}</p>
          </div>
          <div className="border-t border-dashed border-light-outline" />
        </>
      )}

      <footer className="text-center text-mono-sm text-light-on-surface-variant">
        <p>{shop.billFooter || t('receipt.thanks')}</p>
      </footer>
    </article>
  );
}
