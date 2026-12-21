import { useEffect } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { createPortal } from 'react-dom';
import { IconButton } from './Button.jsx';

/**
 * Bottom sheet used by "Add category" and "Add / edit item": it slides over
 * the current screen so adding something never loses your place.
 * Drag it down past a threshold to close.
 */
export function Sheet({ open, onClose, title, children, footer }) {
  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => e.key === 'Escape' && onClose?.();
    document.addEventListener('keydown', onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = prev;
    };
  }, [open, onClose]);

  return createPortal(
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-50 flex flex-col justify-end">
          <motion.div
            className="absolute inset-0 bg-light-scrim/50"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            onClick={onClose}
          />
          <motion.section
            role="dialog"
            aria-modal="true"
            aria-label={typeof title === 'string' ? title : 'Sheet'}
            drag="y"
            dragConstraints={{ top: 0, bottom: 0 }}
            dragElastic={{ top: 0, bottom: 0.4 }}
            onDragEnd={(_e, info) => {
              if (info.offset.y > 120 || info.velocity.y > 600) onClose?.();
            }}
            initial={{ y: '100%' }}
            animate={{ y: 0 }}
            exit={{ y: '100%' }}
            transition={{ type: 'spring', damping: 32, stiffness: 400 }}
            className="relative w-full max-w-[480px] mx-auto max-h-[92vh] flex flex-col
              bg-light-surface dark:bg-dark-surface rounded-t-xl
              border-t border-light-outline-variant dark:border-dark-outline-variant shadow-2xl"
          >
            <div className="px-gutter-lg pt-gutter-sm flex flex-col items-center gap-gutter-sm shrink-0">
              <span className="w-10 h-1 rounded-full bg-light-outline-variant dark:bg-dark-outline-variant" />
              <div className="w-full flex items-center justify-between gap-gutter-md">
                <h2 className="font-headline text-headline-md text-light-on-surface dark:text-dark-on-surface">
                  {title}
                </h2>
                <IconButton icon="close" label="Close" size={34} onClick={onClose} />
              </div>
            </div>

            <div className="px-gutter-lg py-gutter-md flex flex-col gap-gutter-md overflow-y-auto flex-1">
              {children}
            </div>

            {footer && (
              <div className="px-gutter-lg pb-gutter-xl pt-gutter-sm pb-safe shrink-0">{footer}</div>
            )}
          </motion.section>
        </div>
      )}
    </AnimatePresence>,
    document.body
  );
}

/** Small centred dialog for confirmations (void a bill, block a shop). */
export function ConfirmDialog({ open, title, body, confirmLabel = 'Confirm', danger, onConfirm, onClose }) {
  return createPortal(
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-gutter-lg">
          <motion.div
            className="absolute inset-0 bg-light-scrim/50"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
          />
          <motion.div
            role="alertdialog"
            aria-modal="true"
            initial={{ opacity: 0, scale: 0.94 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.94 }}
            transition={{ duration: 0.18 }}
            className="relative w-full max-w-sm card p-gutter-lg flex flex-col gap-gutter-md"
          >
            <h2 className="font-headline text-headline-md text-light-on-surface dark:text-dark-on-surface">
              {title}
            </h2>
            {body && (
              <p className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
                {body}
              </p>
            )}
            <div className="grid grid-cols-2 gap-gutter-sm pt-gutter-xs">
              <button
                type="button"
                onClick={onClose}
                className="min-h-10 rounded-md bg-light-surface-container dark:bg-dark-surface-container font-body text-label-lg"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={onConfirm}
                className={`min-h-10 rounded-md font-body text-label-lg ${
                  danger
                    ? 'bg-light-error-container dark:bg-dark-error-container text-light-on-error-container dark:text-dark-on-error-container'
                    : 'bg-saffron text-on-saffron'
                }`}
              >
                {confirmLabel}
              </button>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>,
    document.body
  );
}
