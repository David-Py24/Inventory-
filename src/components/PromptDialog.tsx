import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { AlertCircle, AlertTriangle, CheckCircle2, HelpCircle, Info, X } from 'lucide-react';

export type PromptTone = 'default' | 'info' | 'success' | 'warning' | 'error' | 'danger';

export interface AlertOptions {
  title: string;
  message: string;
  tone?: PromptTone;
  confirmLabel?: string;
  details?: string[];
  note?: string;
}

export interface ConfirmOptions {
  title: string;
  message: string;
  tone?: PromptTone;
  confirmLabel?: string;
  cancelLabel?: string;
  details?: string[];
  note?: string;
}

export interface PromptInputOptions {
  title: string;
  message: string;
  label?: string;
  defaultValue?: string;
  placeholder?: string;
  inputType?: 'text' | 'number';
  min?: number;
  step?: string;
  confirmLabel?: string;
  cancelLabel?: string;
  tone?: PromptTone;
  validate?: (value: string) => string | null;
}

interface PromptContextValue {
  showAlert: (options: AlertOptions) => Promise<void>;
  showConfirm: (options: ConfirmOptions) => Promise<boolean>;
  showPrompt: (options: PromptInputOptions) => Promise<string | null>;
}

type DialogRequest =
  | { kind: 'alert'; options: AlertOptions; resolve: () => void }
  | { kind: 'confirm'; options: ConfirmOptions; resolve: (confirmed: boolean) => void }
  | { kind: 'prompt'; options: PromptInputOptions; resolve: (value: string | null) => void };

const PromptContext = createContext<PromptContextValue | null>(null);

function getToneStyles(tone: PromptTone = 'default') {
  switch (tone) {
    case 'success':
      return {
        iconBg: 'bg-[#EEF2EA] text-[#495B41] border-[#D8E0D0]',
        button: 'bg-[#2C3327] text-[#FCFBF8] hover:bg-[#3A4333]',
        Icon: CheckCircle2,
      };
    case 'warning':
      return {
        iconBg: 'bg-[#FBF3E4] text-[#8E6733] border-[#EAD8B8]',
        button: 'bg-[#2C3327] text-[#FCFBF8] hover:bg-[#3A4333]',
        Icon: AlertTriangle,
      };
    case 'error':
    case 'danger':
      return {
        iconBg: 'bg-[#F9ECE9] text-[#8C3A2B] border-[#E8C9C3]',
        button: tone === 'danger' ? 'bg-[#8C3A2B] text-white hover:bg-[#732E22]' : 'bg-[#2C3327] text-[#FCFBF8] hover:bg-[#3A4333]',
        Icon: AlertCircle,
      };
    case 'info':
      return {
        iconBg: 'bg-[#EFEAE0] text-[#55584F] border-[#DDD6C7]',
        button: 'bg-[#2C3327] text-[#FCFBF8] hover:bg-[#3A4333]',
        Icon: Info,
      };
    default:
      return {
        iconBg: 'bg-[#EFEAE0] text-[#2C3327] border-[#DDD6C7]',
        button: 'bg-[#2C3327] text-[#FCFBF8] hover:bg-[#3A4333]',
        Icon: HelpCircle,
      };
  }
}

export const PromptProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [queue, setQueue] = useState<DialogRequest[]>([]);
  const [inputValue, setInputValue] = useState('');
  const [validationError, setValidationError] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const confirmButtonRef = useRef<HTMLButtonElement | null>(null);

  const active = queue[0] ?? null;

  useEffect(() => {
    if (!active) return;
    setValidationError(null);
    if (active.kind === 'prompt') {
      setInputValue(active.options.defaultValue ?? '');
      const timer = window.setTimeout(() => {
        inputRef.current?.focus();
        inputRef.current?.select();
      }, 20);
      return () => window.clearTimeout(timer);
    }
    const timer = window.setTimeout(() => {
      confirmButtonRef.current?.focus();
    }, 20);
    return () => window.clearTimeout(timer);
  }, [active]);

  const enqueue = useCallback((req: DialogRequest) => {
    setQueue((prev) => [...prev, req]);
  }, []);

  const dismissActive = useCallback(
    (confirmed: boolean) => {
      if (!active) return;
      if (active.kind === 'alert') {
        active.resolve();
      } else if (active.kind === 'confirm') {
        active.resolve(confirmed);
      } else {
        if (!confirmed) {
          active.resolve(null);
        } else {
          const error = active.options.validate?.(inputValue) ?? null;
          if (error) {
            setValidationError(error);
            return;
          }
          active.resolve(inputValue);
        }
      }
      setQueue((prev) => prev.slice(1));
    },
    [active, inputValue]
  );

  useEffect(() => {
    if (!active) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        dismissActive(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [active, dismissActive]);

  const showAlert = useCallback(
    (options: AlertOptions) =>
      new Promise<void>((resolve) => {
        enqueue({ kind: 'alert', options, resolve });
      }),
    [enqueue]
  );

  const showConfirm = useCallback(
    (options: ConfirmOptions) =>
      new Promise<boolean>((resolve) => {
        enqueue({ kind: 'confirm', options, resolve });
      }),
    [enqueue]
  );

  const showPrompt = useCallback(
    (options: PromptInputOptions) =>
      new Promise<string | null>((resolve) => {
        enqueue({ kind: 'prompt', options, resolve });
      }),
    [enqueue]
  );

  const tone = active?.options.tone ?? (active?.kind === 'alert' ? 'info' : 'default');
  const { iconBg, button, Icon } = getToneStyles(tone);

  return (
    <PromptContext.Provider value={{ showAlert, showConfirm, showPrompt }}>
      {children}
      <AnimatePresence>
        {active && (
          <motion.div
            key="prompt-backdrop"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.16, ease: 'easeOut' }}
            onMouseDown={(e) => {
              if (e.target === e.currentTarget) dismissActive(false);
            }}
            className="fixed inset-0 z-[100] flex items-center justify-center bg-[#1B1F17]/50 p-4 backdrop-blur-[2px]"
          >
            <motion.div
              key="prompt-card"
              role={active.kind === 'alert' ? 'alertdialog' : 'dialog'}
              aria-modal="true"
              aria-labelledby="tally-prompt-title"
              aria-describedby="tally-prompt-desc"
              initial={{ opacity: 0, y: 10, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 8, scale: 0.98 }}
              transition={{ duration: 0.18, ease: 'easeOut' }}
              className="w-full max-w-md rounded-2xl border border-[#E6E0D3] bg-[#FCFBF8] p-6 shadow-2xl"
            >
              <div className="flex items-start gap-3.5">
                <div className={`mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border ${iconBg}`}>
                  <Icon className="h-4.5 w-4.5" />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-start justify-between gap-2">
                    <h3 id="tally-prompt-title" className="font-serif text-[18px] font-semibold leading-snug text-[#23281E]">
                      {active.options.title}
                    </h3>
                    <button
                      type="button"
                      onClick={() => dismissActive(false)}
                      aria-label="Close dialog"
                      className="rounded-lg p-1 text-[#6E7166] hover:bg-[#EFEAE0] hover:text-[#23281E] transition-colors"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  </div>
                  <p id="tally-prompt-desc" className="mt-1.5 text-[13px] leading-relaxed text-[#55584F]">
                    {active.options.message}
                  </p>
                </div>
              </div>

              {active.kind !== 'prompt' && active.options.note && (
                <div className="mt-4 rounded-xl border border-[#E6E0D3] bg-[#F5F1E8]/80 px-3.5 py-2.5 text-[12px] leading-relaxed text-[#55584F]">
                  {active.options.note}
                </div>
              )}

              {active.kind !== 'prompt' && active.options.details && active.options.details.length > 0 && (
                <ul className="mt-3 max-h-36 space-y-1 overflow-y-auto rounded-xl border border-[#E6E0D3] bg-white px-3.5 py-2.5 text-[12px] text-[#55584F]">
                  {active.options.details.map((detail, idx) => (
                    <li key={idx} className="leading-snug">
                      {detail}
                    </li>
                  ))}
                </ul>
              )}

              {active.kind === 'prompt' && (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    dismissActive(true);
                  }}
                  className="mt-4 space-y-3"
                >
                  <div>
                    {active.options.label && (
                      <label className="block text-[11.5px] font-semibold text-[#55584F]">
                        {active.options.label}
                      </label>
                    )}
                    <input
                      ref={inputRef}
                      type={active.options.inputType ?? 'text'}
                      min={active.options.min}
                      step={active.options.step}
                      value={inputValue}
                      placeholder={active.options.placeholder}
                      onChange={(e) => {
                        setInputValue(e.target.value);
                        if (validationError) setValidationError(null);
                      }}
                      className="mt-1.5 w-full rounded-lg border border-[#E3DDD0] bg-white px-3 py-2 text-[13px] text-[#23281E] focus:border-[#B89260] focus:outline-none"
                    />
                    {validationError && (
                      <p role="alert" className="mt-1.5 text-[12px] text-[#8C3A2B]">
                        {validationError}
                      </p>
                    )}
                  </div>

                  <div className="flex justify-end gap-2.5 pt-2">
                    <button
                      type="button"
                      onClick={() => dismissActive(false)}
                      className="rounded-lg border border-[#DDD6C7] bg-[#FCFBF8] px-4 py-2 text-[12.5px] font-medium text-[#2C3327] hover:bg-[#EFEAE0] transition-colors"
                    >
                      {active.options.cancelLabel ?? 'Cancel'}
                    </button>
                    <button
                      type="submit"
                      className={`rounded-lg px-4 py-2 text-[12.5px] font-medium transition-colors ${button}`}
                    >
                      {active.options.confirmLabel ?? 'Continue'}
                    </button>
                  </div>
                </form>
              )}

              {active.kind !== 'prompt' && (
                <div className="mt-5 flex justify-end gap-2.5">
                  {active.kind === 'confirm' && (
                    <button
                      type="button"
                      onClick={() => dismissActive(false)}
                      className="rounded-lg border border-[#DDD6C7] bg-[#FCFBF8] px-4 py-2 text-[12.5px] font-medium text-[#2C3327] hover:bg-[#EFEAE0] transition-colors"
                    >
                      {active.options.cancelLabel ?? 'Cancel'}
                    </button>
                  )}
                  <button
                    ref={confirmButtonRef}
                    type="button"
                    onClick={() => dismissActive(true)}
                    className={`rounded-lg px-4 py-2 text-[12.5px] font-medium transition-colors ${button}`}
                  >
                    {active.options.confirmLabel ?? (active.kind === 'alert' ? 'OK' : 'Confirm')}
                  </button>
                </div>
              )}
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </PromptContext.Provider>
  );
};

export function usePrompt(): PromptContextValue {
  const ctx = useContext(PromptContext);
  if (!ctx) {
    throw new Error('usePrompt must be used within a PromptProvider');
  }
  return ctx;
}
