import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { api } from '../lib/api.js';
import { renderGoogleButton } from '../lib/google.js';
import { useAuthStore } from '../store/authStore.js';
import { useI18n, LOCALES } from '../i18n/index.jsx';
import { ThemeToggle } from '../components/layout/Shell.jsx';
import { Spinner } from '../components/ui/Feedback.jsx';
import { Field, TextInput } from '../components/ui/Field.jsx';
import { Button } from '../components/ui/Button.jsx';
import { Icon } from '../components/ui/Icon.jsx';
import { toastError } from '../store/uiStore.js';

export default function Login() {
  const { t, locale } = useI18n();
  const navigate = useNavigate();
  const signInWithGoogle = useAuthStore((s) => s.signInWithGoogle);
  const signInWithPassword = useAuthStore((s) => s.signInWithPassword);
  const registerWithPassword = useAuthStore((s) => s.registerWithPassword);
  const setLocale = useAuthStore((s) => s.setLocale);
  const buttonRef = useRef(null);

  const [mode, setMode] = useState('signin'); // signin | register
  const [form, setForm] = useState({ name: '', email: '', password: '' });
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);

  const { data: config } = useQuery({ queryKey: ['config'], queryFn: api.config, staleTime: Infinity });
  const clientId = config?.googleClientId || import.meta.env.VITE_GOOGLE_CLIENT_ID;
  const registering = mode === 'register';

  const go = (res) =>
    navigate(res.next === 'setup' ? '/setup' : res.next === 'admin' ? '/admin' : '/', {
      replace: true,
    });

  const run = async (fn) => {
    setBusy(true);
    setError(null);
    try {
      go(await fn());
    } catch (err) {
      setError(err.message || t('common.somethingWrong'));
      toastError(err);
    } finally {
      setBusy(false);
    }
  };

  useEffect(() => {
    if (!buttonRef.current || !clientId) return;
    renderGoogleButton(buttonRef.current, {
      clientId,
      width: Math.min(360, window.innerWidth - 48),
      onToken: (idToken) => run(() => signInWithGoogle(idToken)),
      onError: (err) => setError(err.message),
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [clientId, busy]);

  const submit = (e) => {
    e.preventDefault();
    const email = form.email.trim();
    const { password, name } = form;
    if (!email || !password) return;
    run(() =>
      registering
        ? registerWithPassword({ email, password, name: name.trim() })
        : signInWithPassword(email, password)
    );
  };

  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));

  return (
    <div className="min-h-screen max-w-[480px] mx-auto bg-light-surface dark:bg-dark-surface flex flex-col gap-gutter-lg px-gutter-xl py-section pt-safe pb-safe">
      <header className="flex items-center justify-between">
        <div className="flex items-center gap-1">
          {LOCALES.map((l, i) => (
            <button
              key={l.code}
              type="button"
              onClick={() => setLocale(l.code)}
              className={`font-body text-label-sm px-1 ${
                locale === l.code
                  ? 'text-saffron font-semibold'
                  : 'text-light-on-surface-variant dark:text-dark-on-surface-variant'
              }`}
            >
              {l.code === 'en' ? 'EN' : l.label}
              {i < LOCALES.length - 1 && <span className="ml-1 opacity-50">·</span>}
            </button>
          ))}
        </div>
        <ThemeToggle size={40} />
      </header>

      <main className="flex flex-col items-center text-center gap-gutter-md">
        <div className="logo-float w-20 h-20 rounded-xl bg-saffron-soft dark:bg-dark-surface-container flex items-center justify-center border border-saffron/30 shadow-sm">
          <svg width="44" height="44" viewBox="0 0 48 48" fill="none" aria-label="Chitti logo">
            <rect x="10" y="6" width="28" height="36" rx="4" fill="#F97316" />
            <path d="M10 38L14 42L18 38L22 42L26 38L30 42L34 38L38 42V36H10V38Z" fill="#0F766E" />
            <rect x="16" y="14" width="16" height="3" rx="1.5" fill="#FFFFFF" />
            <rect x="16" y="21" width="12" height="3" rx="1.5" fill="#FFFFFF" />
            <rect x="16" y="28" width="8" height="3" rx="1.5" fill="#FFFFFF" />
          </svg>
        </div>

        <div className="flex flex-col gap-gutter-xs">
          <h1 className="font-headline text-display-md text-light-on-surface dark:text-dark-on-surface tracking-tight">
            Chitti
          </h1>
          <p className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant text-pretty">
            {t('login.tagline')}
          </p>
        </div>
      </main>

      <form onSubmit={submit} className="flex flex-col gap-gutter-md">
        {registering && (
          <TextInput
            label={t('login.name')}
            value={form.name}
            onChange={set('name')}
            autoComplete="name"
            required
          />
        )}

        <TextInput
          label={t('login.email')}
          type="email"
          inputMode="email"
          value={form.email}
          onChange={set('email')}
          autoComplete="email"
          autoCapitalize="none"
          spellCheck="false"
          required
        />

        <Field
          label={<label htmlFor="chitti-password">{t('login.password')}</label>}
          hint={registering ? t('login.passwordHint') : undefined}
        >
          {/* the wrapper is exactly the input's box, so inset-y-0 lines the
              eye up with it whether or not the hint below is showing */}
          <div className="relative">
            <input
              id="chitti-password"
              className="field w-full pr-12"
              type={showPassword ? 'text' : 'password'}
              value={form.password}
              onChange={set('password')}
              autoComplete={registering ? 'new-password' : 'current-password'}
              minLength={registering ? 8 : undefined}
              required
            />
            <button
              type="button"
              onClick={() => setShowPassword((v) => !v)}
              aria-label={showPassword ? 'Hide password' : 'Show password'}
              className="absolute inset-y-0 right-0 w-12 flex items-center justify-center text-light-on-surface-variant dark:text-dark-on-surface-variant"
            >
              <Icon name={showPassword ? 'visibility_off' : 'visibility'} size={20} />
            </button>
          </div>
        </Field>

        {error && (
          <p role="alert" className="font-body text-label-sm text-light-error dark:text-dark-error text-center">
            {error}
          </p>
        )}

        <Button type="submit" size="lg" full loading={busy}>
          {registering ? t('login.createAccount') : t('login.signIn')}
        </Button>

        <button
          type="button"
          onClick={() => {
            setMode(registering ? 'signin' : 'register');
            setError(null);
          }}
          className="font-body text-label-md text-saffron"
        >
          {registering ? t('login.haveAccount') : t('login.noAccount')}
        </button>
      </form>

      <footer className="flex flex-col items-center gap-gutter-md mt-auto">
        {clientId ? (
          <>
            <div className="flex items-center gap-3 w-full">
              <span className="h-px flex-1 bg-light-outline-variant dark:bg-dark-outline-variant" />
              <span className="font-body text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                {t('login.or')}
              </span>
              <span className="h-px flex-1 bg-light-outline-variant dark:bg-dark-outline-variant" />
            </div>
            {busy ? (
              <div className="min-h-12 flex items-center gap-2 text-light-on-surface-variant dark:text-dark-on-surface-variant">
                <Spinner /> <span className="font-body text-label-lg">{t('common.loading')}</span>
              </div>
            ) : (
              <div ref={buttonRef} className="min-h-12 flex items-center justify-center" />
            )}
          </>
        ) : null}

        <p className="text-center font-body text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
          {t('login.note')}
        </p>
      </footer>
    </div>
  );
}
