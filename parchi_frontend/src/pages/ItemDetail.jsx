import { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { Screen, AppBar, PageBody } from '../components/layout/Shell.jsx';
import { Button } from '../components/ui/Button.jsx';
import { Icon } from '../components/ui/Icon.jsx';
import { Stepper } from '../components/ui/Stepper.jsx';
import { NumPad } from '../components/ui/NumPad.jsx';
import { ErrorState, Spinner } from '../components/ui/Feedback.jsx';
import { ItemSheet } from '../components/ItemSheet.jsx';
import { useItem, useCatalogueInvalidator } from '../hooks/useQueries.js';
import { api } from '../lib/api.js';
import { thumb } from '../lib/photos.js';
import { formatInr, unitLabel } from '../lib/money.js';
import { useT } from '../i18n/index.jsx';
import { useIsOwner } from '../store/authStore.js';
import { useBillStore } from '../store/billStore.js';
import { toastError, toastSuccess } from '../store/uiStore.js';
import { tap } from '../lib/haptics.js';

export default function ItemDetail() {
  const { id } = useParams();
  const t = useT();
  const navigate = useNavigate();
  const isOwner = useIsOwner();
  const invalidate = useCatalogueInvalidator();
  const addItem = useBillStore((s) => s.addItem);

  const [sheet, setSheet] = useState(false);
  const [busy, setBusy] = useState(false);
  // a sack of a thousand is a number to type, not a thousand taps on +
  const [pad, setPad] = useState(false);

  const { data: item, isLoading, isError, error, refetch } = useItem(id);

  if (isLoading) {
    return (
      <Screen nav={false}>
        <AppBar title={t('item.detail')} back={() => navigate(-1)} />
        <div className="flex-1 flex items-center justify-center">
          <Spinner size={32} className="text-saffron" />
        </div>
      </Screen>
    );
  }
  if (isError) {
    return (
      <Screen nav={false}>
        <AppBar title={t('item.detail')} back={() => navigate(-1)} />
        <ErrorState error={error} onRetry={refetch} />
      </Screen>
    );
  }

  const state = item.stockState;

  async function changeStock(next) {
    setBusy(true);
    try {
      await api.items.stock(item.id, { setTo: next, reason: 'correction' });
      await refetch();
      invalidate();
    } catch (err) {
      toastError(err);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Screen nav={false}>
      <AppBar
        title={t('item.detail')}
        back={() => navigate(-1)}
        actions={
          isOwner ? (
            <Button variant="secondary" size="sm" icon="edit" onClick={() => setSheet(true)}>
              {t('common.edit')}
            </Button>
          ) : null
        }
      />

      <PageBody>
        <div className="w-full aspect-square rounded-xl overflow-hidden card">
          {item.imageUrl ? (
            <img src={thumb(item.imageUrl, 900)} alt={item.name} className="w-full h-full object-cover" />
          ) : (
            <div
              className={`w-full h-full flex items-center justify-center ${
                item.icon
                  ? 'bg-saffron-soft dark:bg-dark-surface-container'
                  : 'bg-light-surface-container dark:bg-dark-surface-container'
              }`}
            >
              <Icon
                name={item.icon || 'image'}
                size={96}
                className={item.icon ? 'text-light-primary dark:text-dark-primary' : 'text-light-outline'}
              />
            </div>
          )}
        </div>

        {state !== 'ok' && (
          <div
            role="alert"
            className="rounded-lg bg-light-error-container dark:bg-dark-error-container
              text-light-on-error-container dark:text-dark-on-error-container
              px-gutter-lg py-gutter-md flex items-center gap-gutter-md"
          >
            <Icon name="warning" size={22} className="shrink-0" />
            <div>
              <p className="font-body text-label-lg">
                {state === 'out' ? t('item.outTitle') : t('item.lowTitle')}
              </p>
              <p className="font-body text-body-md">
                {state === 'out'
                  ? t('item.outBody')
                  : t('item.lowBody', { stock: `${item.stock} ${unitLabel(item, { short: true })}` })}
              </p>
            </div>
          </div>
        )}

        <section className="card p-gutter-lg flex flex-col gap-gutter-md">
          <div className="flex items-start justify-between gap-gutter-md">
            <div className="min-w-0">
              <h2 className="font-headline text-headline-lg text-light-on-surface dark:text-dark-on-surface">
                {item.name}
              </h2>
              {item.localName && (
                <p className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  {item.localName}
                </p>
              )}
            </div>
            <span className="font-headline text-display-lg-mobile text-teal-total dark:text-dark-secondary tabular-nums shrink-0">
              {formatInr(item.price)}
            </span>
          </div>

          <div className="grid grid-cols-2 gap-gutter-md pt-gutter-md border-t border-light-outline-variant dark:border-dark-outline-variant">
            <div>
              <p className="font-body text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                {t('item.unit')}
              </p>
              <p className="font-body text-title-md text-light-on-surface dark:text-dark-on-surface capitalize">
                {item.unitLabel}
              </p>
            </div>
            <div>
              <p className="font-body text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                {t('item.stock')}
              </p>
              <p
                className={`font-body text-title-md tabular-nums ${
                  state === 'ok'
                    ? 'text-light-on-surface dark:text-dark-on-surface'
                    : 'text-light-error dark:text-dark-error'
                }`}
              >
                {item.stock} {unitLabel(item, { short: true })}
              </p>
            </div>
          </div>

          {isOwner && (
            <div className="flex items-center justify-between pt-gutter-md border-t border-light-outline-variant dark:border-dark-outline-variant">
              <span className="font-body text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
                Quick stock
              </span>
              <div className="flex items-center gap-gutter-sm">
                {busy && <Spinner size={18} />}
                <Stepper
                  label={item.name}
                  value={item.stock}
                  min={0}
                  max={999999}
                  onChange={changeStock}
                  onTapValue={() => setPad(true)}
                />
              </div>
            </div>
          )}
        </section>
      </PageBody>

      <footer className="sticky bottom-0 bg-light-surface dark:bg-dark-surface border-t border-light-outline-variant dark:border-dark-outline-variant px-gutter-lg py-gutter-md pb-safe">
        <Button
          full
          icon="add_shopping_cart"
          onClick={() => {
            addItem(item);
            tap();
            toastSuccess(`${item.name} added`);
            navigate('/bill/new');
          }}
        >
          {t('item.addToBill')}
        </Button>
      </footer>

      <NumPad
        open={pad}
        onClose={() => setPad(false)}
        onSubmit={(value) => {
          setPad(false);
          changeStock(Math.max(0, Math.round(value)));
        }}
        title={t('stock.setStock', { name: item.name })}
        subtitle={`${t('stock.nowHave')} ${item.stock} ${unitLabel(item, { short: true })}`}
        initial={String(item.stock ?? 0)}
        suffix={unitLabel(item, { short: true })}
        allowDecimal={false}
        quick={[10, 25, 50, 100, 500, 1000].map((n) => ({ label: String(n), value: n }))}
      />

      <ItemSheet
        open={sheet}
        onClose={() => {
          setSheet(false);
          refetch();
        }}
        item={item}
      />
    </Screen>
  );
}
