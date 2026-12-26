import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Screen, AppBar, PageBody, ThemeToggle } from '../components/layout/Shell.jsx';
import { Button } from '../components/ui/Button.jsx';
import { Icon } from '../components/ui/Icon.jsx';
import { Sheet, ConfirmDialog } from '../components/ui/Sheet.jsx';
import { TextInput, TextArea } from '../components/ui/Field.jsx';
import { PhotoPicker } from '../components/PhotoPicker.jsx';
import { api } from '../lib/api.js';
import { useStaff } from '../hooks/useQueries.js';
import { useAuthStore, useShop, useIsOwner } from '../store/authStore.js';
import { useI18n, LOCALES } from '../i18n/index.jsx';
import { toast, toastError, toastSuccess, useUiStore } from '../store/uiStore.js';
import * as printer from '../lib/printer.js';
import { signOutGoogle } from '../lib/google.js';
import { PackSheet } from '../components/PackPicker.jsx';
import * as install from '../lib/install.js';

function Row({ icon, iconClass = 'text-light-on-surface-variant', title, value, valueClass, onClick, right }) {
  const Tag = onClick ? 'button' : 'div';
  return (
    <Tag
      type={onClick ? 'button' : undefined}
      onClick={onClick}
      className="w-full p-gutter-lg flex items-center justify-between gap-gutter-md text-left"
    >
      <div className="flex items-center gap-gutter-md min-w-0">
        <Icon name={icon} size={22} className={`shrink-0 ${iconClass}`} />
        <div className="min-w-0">
          <p className="font-body text-label-lg text-light-on-surface dark:text-dark-on-surface">{title}</p>
          {value && (
            <p className={`font-body text-label-sm truncate ${valueClass || 'text-light-on-surface-variant dark:text-dark-on-surface-variant'}`}>
              {value}
            </p>
          )}
        </div>
      </div>
      {right ?? (onClick && <Icon name="chevron_right" size={20} className="text-light-on-surface-variant shrink-0" />)}
    </Tag>
  );
}

export default function Settings() {
  const { t, locale } = useI18n();
  const navigate = useNavigate();
  const shop = useShop();
  const isOwner = useIsOwner();
  const user = useAuthStore((s) => s.user);
  const shops = useAuthStore((s) => s.shops);
  const setLocale = useAuthStore((s) => s.setLocale);
  const signOut = useAuthStore((s) => s.signOut);
  const selectShop = useAuthStore((s) => s.selectShop);
  const refreshSession = useAuthStore((s) => s.refreshSession);
  const theme = useUiStore((s) => s.theme);

  const staff = useStaff();
  const [sheet, setSheet] = useState(null); // profile | upi | footer | staff
  const [packSheet, setPackSheet] = useState(false);
  const [confirmOut, setConfirmOut] = useState(false);
  const [printerName, setPrinterName] = useState(printer.rememberedName());
  const [printerState, setPrinterState] = useState(printer.status());
  // Chrome only lets an install be offered while it has handed us a prompt,
  // and that can arrive after this screen is already open
  const [canInstall, setCanInstall] = useState(() => install.installable());
  const [blocker, setBlocker] = useState(() => install.installBlocker());
  useEffect(
    () =>
      install.onChange(() => {
        setCanInstall(install.installable());
        setBlocker(install.installBlocker());
      }),
    []
  );
  const [form, setForm] = useState({});
  const [saving, setSaving] = useState(false);
  const [invite, setInvite] = useState('');

  useEffect(() => {
    if (!shop) return;
    setForm({
      name: shop.name || '', address: shop.address || '', phone: shop.phone || '',
      upiId: shop.upiId || '', logoUrl: shop.logoUrl || '', billFooter: shop.billFooter || '',
      staffCanViewReports: Boolean(shop.settings?.staffCanViewReports),
      staffCanChangePrice: Boolean(shop.settings?.staffCanChangePrice),
    });
  }, [shop, sheet]);

  async function saveShop(patch) {
    setSaving(true);
    try {
      await api.shops.update(patch);
      await refreshSession();
      toastSuccess(t('common.saved'));
      setSheet(null);
    } catch (err) {
      toastError(err);
    } finally {
      setSaving(false);
    }
  }

  // Picks the paired printer back up by itself on a reload, and follows the
  // link while this screen is open: an idle drop reconnects on its own, so
  // the row says "Reconnecting", never "Not paired".
  useEffect(() => {
    const off = printer.onStatusChange((state, name) => {
      setPrinterState(state);
      if (name) setPrinterName(name);
    });
    printer.restore().then((name) => {
      if (name) setPrinterName(name);
      setPrinterState(printer.status());
    });
    return off;
  }, []);

  async function pairPrinter() {
    try {
      const name = await printer.pair();
      setPrinterName(name);
      toastSuccess(t('settings.printerConnected', { name }));
    } catch (err) {
      if (err?.name !== 'NotFoundError') toastError(err);
    }
  }

  return (
    <Screen>
      <AppBar title={t('settings.title')} subtitle={t('settings.hint')} />

      <PageBody>
        <section className="list-card">
          <Row
            icon="storefront"
            iconClass="text-saffron"
            title={t('settings.shopProfile')}
            value={[shop?.name, shop?.address].filter(Boolean).join(' · ')}
            onClick={isOwner ? () => setSheet('profile') : undefined}
          />
          <Row
            icon="qr_code_2"
            iconClass="text-teal-total dark:text-dark-secondary"
            title={t('settings.upiId')}
            value={shop?.upiId || 'Not set — no QR on bills'}
            valueClass="font-mono text-mono-sm"
            onClick={isOwner ? () => setSheet('upi') : undefined}
          />
          <Row
            icon="notes"
            title={t('settings.billFooter')}
            value={shop?.billFooter}
            onClick={isOwner ? () => setSheet('footer') : undefined}
          />
          {isOwner && (
            <Row
              icon="shelves"
              iconClass="text-saffron"
              title={t('packs.settings')}
              value={t('packs.settingsHint')}
              onClick={() => setPackSheet(true)}
            />
          )}
        </section>

        <section className="list-card">
          <div className="p-gutter-lg flex flex-col gap-gutter-sm">
            <div className="flex items-center gap-gutter-md">
              <Icon name="translate" size={22} className="text-saffron" />
              <p className="font-body text-label-lg text-light-on-surface dark:text-dark-on-surface">
                {t('settings.language')}
              </p>
            </div>
            <div className="grid grid-cols-3 gap-gutter-sm">
              {LOCALES.map((l) => (
                <button
                  key={l.code}
                  type="button"
                  onClick={() => setLocale(l.code)}
                  className={`min-h-11 rounded-md font-body text-label-md ${
                    locale === l.code
                      ? 'bg-saffron text-on-saffron'
                      : 'bg-light-surface-container dark:bg-dark-surface-container text-light-on-surface dark:text-dark-on-surface'
                  }`}
                >
                  {l.label}
                </button>
              ))}
            </div>
          </div>

          <Row
            icon="print"
            iconClass="text-teal-total dark:text-dark-secondary"
            title={t('settings.printer')}
            value={
              !printer.isSupported()
                ? t('settings.printerUnsupported')
                : !printerName
                  ? t('settings.printerNone')
                  : printerState === 'connected'
                    ? t('settings.printerConnected', { name: printerName })
                    : t('settings.printerReconnecting', { name: printerName })
            }
            valueClass={
              printerName
                ? printerState === 'connected'
                  ? 'text-success'
                  : 'text-warning'
                : undefined
            }
            onClick={printer.isSupported() ? pairPrinter : undefined}
            right={
              printerName ? (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    printer.forget();
                    setPrinterName(null);
                  }}
                  className="font-body text-label-md text-light-error dark:text-dark-error"
                >
                  {t('settings.remove')}
                </button>
              ) : undefined
            }
          />

          {isOwner && (
            <Row
              icon="group"
              title={t('settings.staff')}
              value={t('settings.staffCount', { count: staff.data?.length ?? 0 })}
              onClick={() => setSheet('staff')}
            />
          )}

          <Row
            icon={theme === 'dark' ? 'dark_mode' : 'light_mode'}
            title={t('settings.theme')}
            right={<ThemeToggle size={40} />}
          />
        </section>

        {shops.length > 1 && (
          <section className="list-card">
            {shops.map((s) => (
              <Row
                key={s.id}
                icon={String(s.id) === String(shop?.id) ? 'check_circle' : 'storefront'}
                iconClass={String(s.id) === String(shop?.id) ? 'text-saffron' : undefined}
                title={s.name}
                value={s.myRole}
                onClick={async () => {
                  await selectShop(s.id);
                  navigate('/', { replace: true });
                }}
              />
            ))}
          </section>
        )}

        {user?.role === 'superadmin' && (
          <Button variant="outline" full icon="admin_panel_settings" onClick={() => navigate('/admin')}>
            {t('admin.dashboard')}
          </Button>
        )}

        {canInstall && (
          <div className="flex flex-col gap-gutter-sm">
            <Button
              variant="outline"
              full
              icon="install_mobile"
              onClick={async () => {
                const why = install.installBlocker();
                if (!why) {
                  const outcome = await install.promptInstall();
                  if (outcome === 'accepted') toastSuccess(t('install.done'));
                  return;
                }
                // the button is always offered, so it has to explain itself:
                // Safari has no prompt to replay, and the dev server has no
                // service worker, so Chrome never offers one there either
                toast(t(`install.${why}`), { ms: 6500 });
              }}
            >
              {t('install.button')}
            </Button>
            <p className="text-center font-body text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
              {blocker ? t(`install.${blocker}`) : t('install.hint')}
            </p>
          </div>
        )}

        <Button variant="danger" full icon="logout" onClick={() => setConfirmOut(true)}>
          {t('settings.logout')}
        </Button>

        <p className="text-center font-body text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
          {user?.email}
        </p>
      </PageBody>

      <Sheet
        open={sheet === 'profile'}
        onClose={() => setSheet(null)}
        title={t('settings.shopProfile')}
        footer={
          <Button
            full
            loading={saving}
            onClick={() =>
              saveShop({
                name: form.name, address: form.address,
                ...(form.phone ? { phone: form.phone } : {}),
                logoUrl: form.logoUrl,
                settings: {
                  staffCanViewReports: form.staffCanViewReports,
                  staffCanChangePrice: form.staffCanChangePrice,
                },
              })
            }
          >
            {t('common.save')}
          </Button>
        }
      >
        <PhotoPicker
          kind="logo"
          value={form.logoUrl}
          onChange={(logoUrl) => setForm((f) => ({ ...f, logoUrl }))}
          label={t('setup.upload')}
        />
        <TextInput label={t('setup.name')} value={form.name || ''} onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))} />
        <TextInput label={t('setup.phone')} type="tel" value={form.phone || ''} onChange={(e) => setForm((f) => ({ ...f, phone: e.target.value }))} />
        <TextArea label={t('setup.address')} value={form.address || ''} onChange={(e) => setForm((f) => ({ ...f, address: e.target.value }))} />

        <label className="flex items-center justify-between gap-gutter-md py-gutter-sm">
          <span className="font-body text-label-lg text-light-on-surface dark:text-dark-on-surface">
            {t('settings.staffReports')}
          </span>
          <input
            type="checkbox"
            checked={Boolean(form.staffCanViewReports)}
            onChange={(e) => setForm((f) => ({ ...f, staffCanViewReports: e.target.checked }))}
            className="w-6 h-6 rounded text-saffron focus:ring-saffron"
          />
        </label>

        <label className="flex items-center justify-between gap-gutter-md py-gutter-sm">
          <span className="font-body text-label-lg text-light-on-surface dark:text-dark-on-surface">
            {t('settings.staffPrices')}
            <span className="block font-body text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
              {t('settings.staffPricesHint')}
            </span>
          </span>
          <input
            type="checkbox"
            checked={Boolean(form.staffCanChangePrice)}
            onChange={(e) => setForm((f) => ({ ...f, staffCanChangePrice: e.target.checked }))}
            className="w-6 h-6 rounded text-saffron focus:ring-saffron"
          />
        </label>
      </Sheet>

      <Sheet
        open={sheet === 'upi'}
        onClose={() => setSheet(null)}
        title={t('settings.upiId')}
        footer={
          <Button full loading={saving} onClick={() => saveShop({ upiId: form.upiId })}>
            {t('common.save')}
          </Button>
        }
      >
        <TextInput
          label={t('setup.upi')}
          mono
          autoFocus
          value={form.upiId || ''}
          hint={t('setup.upiHint')}
          placeholder="shreeganesh@okaxis"
          onChange={(e) => setForm((f) => ({ ...f, upiId: e.target.value }))}
        />
      </Sheet>

      <Sheet
        open={sheet === 'footer'}
        onClose={() => setSheet(null)}
        title={t('settings.billFooter')}
        footer={
          <Button full loading={saving} onClick={() => saveShop({ billFooter: form.billFooter })}>
            {t('common.save')}
          </Button>
        }
      >
        <TextArea
          label={t('settings.billFooter')}
          rows={2}
          value={form.billFooter || ''}
          onChange={(e) => setForm((f) => ({ ...f, billFooter: e.target.value }))}
        />
      </Sheet>

      <Sheet
        open={sheet === 'staff'}
        onClose={() => setSheet(null)}
        title={t('settings.staff')}
        footer={
          <Button
            full
            loading={saving}
            disabled={!invite.includes('@')}
            onClick={async () => {
              setSaving(true);
              try {
                await api.shops.invite({ email: invite.trim() });
                setInvite('');
                staff.refetch();
                toastSuccess(t('settings.inviteHint'));
              } catch (err) {
                toastError(err);
              } finally {
                setSaving(false);
              }
            }}
          >
            {t('settings.inviteStaff')}
          </Button>
        }
      >
        <TextInput
          label={t('settings.inviteStaff')}
          type="email"
          inputMode="email"
          value={invite}
          hint={t('settings.inviteHint')}
          placeholder="cashier@gmail.com"
          onChange={(e) => setInvite(e.target.value)}
        />

        <div className="list-card">
          {(staff.data || []).map((person) => (
            <div key={person.id} className="p-gutter-md flex items-center justify-between gap-gutter-sm">
              <div className="min-w-0">
                <p className="font-body text-label-lg text-light-on-surface dark:text-dark-on-surface truncate">
                  {person.name || person.email}
                </p>
                <p className="font-body text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant truncate">
                  {person.email} · {person.role}
                  {person.status === 'invited' ? ' · invited' : ''}
                </p>
              </div>
              {person.role !== 'owner' && (
                <button
                  type="button"
                  onClick={async () => {
                    try {
                      await api.shops.removeStaff(person.id);
                      staff.refetch();
                    } catch (err) {
                      toastError(err);
                    }
                  }}
                  className="font-body text-label-md text-light-error dark:text-dark-error shrink-0"
                >
                  {t('settings.remove')}
                </button>
              )}
            </div>
          ))}
        </div>
      </Sheet>

      <ConfirmDialog
        open={confirmOut}
        danger
        title={t('settings.logout')}
        body="Any bill still waiting to sync stays on this phone until you sign back in."
        confirmLabel={t('settings.logout')}
        onConfirm={async () => {
          setConfirmOut(false);
          signOutGoogle();
          await signOut();
          navigate('/login', { replace: true });
        }}
        onClose={() => setConfirmOut(false)}
      />

      <PackSheet open={packSheet} onClose={() => setPackSheet(false)} />
    </Screen>
  );
}
