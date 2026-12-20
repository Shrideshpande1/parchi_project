import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { api } from '../lib/api.js';
import { useAuthStore } from '../store/authStore.js';
import { useT } from '../i18n/index.jsx';
import { Button } from '../components/ui/Button.jsx';
import { TextInput, TextArea } from '../components/ui/Field.jsx';
import { PhotoPicker } from '../components/PhotoPicker.jsx';
import { PackChooser } from '../components/PackPicker.jsx';
import { toastError } from '../store/uiStore.js';
import { tapSuccess } from '../lib/haptics.js';

export default function ShopSetup() {
  const t = useT();
  const navigate = useNavigate();
  const addShop = useAuthStore((s) => s.addShop);
  const selectShop = useAuthStore((s) => s.selectShop);

  const STEPS = 3;
  const [step, setStep] = useState(1);
  const [saving, setSaving] = useState(false);
  const [errors, setErrors] = useState({});
  const [form, setForm] = useState({ name: '', phone: '', address: '', upiId: '', logoUrl: '' });
  // which starter pack to fill the shelves with, or null for an empty shop
  const [pack, setPack] = useState(null);

  const set = (patch) => setForm((f) => ({ ...f, ...patch }));
  const canContinue = form.name.trim().length >= 2;

  async function finish() {
    setSaving(true);
    setErrors({});
    try {
      const body = {
        name: form.name.trim(),
        address: form.address.trim(),
        ...(form.phone.trim() ? { phone: form.phone.trim() } : {}),
        ...(form.upiId.trim() ? { upiId: form.upiId.trim() } : {}),
        ...(form.logoUrl ? { logoUrl: form.logoUrl } : {}),
      };
      const { shop } = await api.shops.create(body);
      addShop(shop);
      await selectShop(shop.id); // mint a token bound to the new shop

      // The shelves are filled after the shop exists and the token is bound to
      // it. If this fails the shop is still made -- the same pack is waiting
      // in Settings, and saying so beats throwing the setup away.
      if (pack) {
        try {
          await api.packs.install(pack);
        } catch (err) {
          toastError(err);
        }
      }

      tapSuccess();
      navigate('/', { replace: true });
    } catch (err) {
      setErrors(err.fieldErrors || {});
      setStep(err.fieldErrors?.upiId ? 3 : 1);
      toastError(err);
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="min-h-screen max-w-[480px] mx-auto bg-light-background dark:bg-dark-background flex flex-col justify-between">
      <header className="bg-light-surface dark:bg-dark-surface border-b border-light-outline-variant dark:border-dark-outline-variant px-gutter-lg py-gutter-md flex flex-col gap-gutter-sm pt-safe">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="font-headline text-headline-md text-light-on-surface dark:text-dark-on-surface">
              {t('setup.title')}
            </h1>
            <p className="font-body text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
              {step === 1 ? t('setup.step1') : step === 2 ? t('packs.setupStep') : t('setup.step2')}
            </p>
          </div>
          <span className="px-2.5 py-1 rounded-full bg-saffron-soft dark:bg-dark-surface-container text-light-primary dark:text-dark-primary font-body text-label-sm tabular-nums">
            {step} / {STEPS}
          </span>
        </div>
        <div className="w-full h-1.5 rounded-full bg-light-surface-container dark:bg-dark-surface-container overflow-hidden">
          <div
            className="h-full bg-saffron rounded-full transition-all duration-sheet-enter ease-sheet-enter"
            style={{ width: `${(step / STEPS) * 100}%` }}
          />
        </div>
      </header>

      <main className="flex-1 p-gutter-lg flex flex-col gap-gutter-lg">
        {step === 1 ? (
          <section className="card p-gutter-lg flex flex-col gap-gutter-lg">
            <TextInput
              label={t('setup.name')}
              value={form.name}
              error={errors.name}
              autoFocus
              onChange={(e) => set({ name: e.target.value })}
              placeholder="Shree Ganesh Traders"
            />
            <TextInput
              label={t('setup.phone')}
              type="tel"
              inputMode="tel"
              value={form.phone}
              error={errors.phone}
              onChange={(e) => set({ phone: e.target.value })}
              placeholder="98230 11223"
            />
            <TextArea
              label={t('setup.address')}
              value={form.address}
              error={errors.address}
              onChange={(e) => set({ address: e.target.value })}
              placeholder="Shop No. 4, Market Yard, Pune 411037"
            />
          </section>
        ) : step === 2 ? (
          <section className="flex flex-col gap-gutter-md">
            <p className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
              {t('packs.intro')}
            </p>
            <PackChooser value={pack} onPick={setPack} />
            <p className="font-body text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
              {t('packs.editable')}
            </p>
          </section>
        ) : (
          <section className="card p-gutter-lg flex flex-col gap-gutter-lg">
            <TextInput
              label={t('setup.upi')}
              value={form.upiId}
              error={errors.upiId}
              mono
              autoFocus
              onChange={(e) => set({ upiId: e.target.value })}
              placeholder="shreeganesh@okaxis"
              hint={t('setup.upiHint')}
            />
            <div className="flex flex-col gap-gutter-sm">
              <span className="font-body text-label-md text-light-on-surface dark:text-dark-on-surface">
                {t('setup.logo')}
              </span>
              <PhotoPicker
                kind="logo"
                value={form.logoUrl}
                onChange={(logoUrl) => set({ logoUrl })}
                label={t('setup.upload')}
              />
            </div>
          </section>
        )}
      </main>

      <footer className="sticky bottom-0 bg-light-surface dark:bg-dark-surface border-t border-light-outline-variant dark:border-dark-outline-variant px-gutter-lg py-gutter-md flex items-center gap-gutter-sm pb-safe">
        {step > 1 && (
          <Button variant="secondary" onClick={() => setStep(step - 1)}>
            {t('common.back')}
          </Button>
        )}
        {step < STEPS ? (
          <Button
            full
            disabled={!canContinue}
            iconRight="arrow_forward"
            onClick={() => setStep(step + 1)}
          >
            {step === 1 ? t('setup.nextStep') : t('common.next')}
          </Button>
        ) : (
          <Button full loading={saving} icon="check" onClick={finish}>
            {t('setup.finish')}
          </Button>
        )}
      </footer>
    </div>
  );
}
