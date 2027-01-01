import React, {
  useCallback,
  useEffect,
  useRef,
  useState,
} from 'react';
import { Loader2, Mail, Send } from 'lucide-react';
import { SOCIALS } from '../data/socials';
import { isValidEmail, MAX_EMAIL_LENGTH } from '../utils/email';
import { Modal } from './Modal';

const FORM_ID =
  (import.meta.env.VITE_FORMSPREE_ID ?? '').trim() || 'mvkrylna';

// Assembled at runtime so the complete endpoint is not a literal string in
// the markup or bundle for naive scrapers to pick up.
const ENDPOINT = /^replace/i.test(FORM_ID)
  ? null
  : ['https://', 'formspree.io', '/f/', FORM_ID].join('');

// The site key is public and domain-restricted by Google; keeping the default
// here means a build still enables the widget if the CI variable is missing.
const RECAPTCHA_SITE_KEY =
  (import.meta.env.VITE_RECAPTCHA_SITE_KEY ?? '').trim() ||
  '6LdqNlYuAAAAAJu-LqM9EkDB2dzIgU7yg9J97sFU';

const REQUEST_TIMEOUT_MS = 15000;
const MIN_FILL_MS = 1000;
const COOLDOWN_MS = 30_000;
const COOLDOWN_KEY = 'anxng-contact-last-sent';
const MAX_NAME = 80;
const MAX_SUBJECT = 200;
const MAX_LINKEDIN = 300;
const MAX_MESSAGE = 4000;
const MIN_MESSAGE = 10;

/** C0 controls and DEL; optionally allow tab/newline for the message body. */
const hasControlChar = (value: string, allowWhitespace = false): boolean => {
  for (let index = 0; index < value.length; index += 1) {
    const code = value.charCodeAt(index);
    const printableWhitespace =
      allowWhitespace && (code === 0x09 || code === 0x0a);
    if (code === 0x7f || (code < 0x20 && !printableWhitespace)) {
      return true;
    }
  }
  return false;
};

/** Replace control characters with spaces before showing server text. */
const printable = (value: string): string => {
  let out = '';
  for (let index = 0; index < value.length; index += 1) {
    const code = value.charCodeAt(index);
    out += code < 0x20 || code === 0x7f ? ' ' : value[index];
  }
  return out;
};

const readLastSent = (): number => {
  try {
    const value = Number(window.localStorage.getItem(COOLDOWN_KEY));
    return Number.isFinite(value) ? value : 0;
  } catch {
    return 0;
  }
};

const writeLastSent = (): void => {
  try {
    window.localStorage.setItem(COOLDOWN_KEY, String(Date.now()));
  } catch {
    // Storage disabled: cooldown is best-effort.
  }
};

interface Grecaptcha {
  ready?: (callback: () => void) => void;
  render: (
    container: HTMLElement,
    options: {
      sitekey: string;
      theme: 'light' | 'dark';
      size: 'compact' | 'normal';
    },
  ) => number;
  reset: (widgetId?: number) => void;
  getResponse: (widgetId?: number) => string;
}

declare global {
  interface Window {
    grecaptcha?: Grecaptcha;
  }
}

let recaptchaLoader: Promise<void> | null = null;

const loadRecaptcha = (): Promise<void> => {
  if (window.grecaptcha?.render) return Promise.resolve();

  if (!recaptchaLoader) {
    recaptchaLoader = new Promise<void>((resolve, reject) => {
      const script = document.createElement('script');
      script.src =
        'https://www.google.com/recaptcha/api.js?render=explicit';
      script.async = true;
      script.defer = true;

      const fail = () => {
        recaptchaLoader = null;
        script.remove();
        reject(new Error('captcha script failed to load'));
      };

      // The API script's `onload` can fire before `grecaptcha.render` is
      // attached; Google's `ready` hook queues until initialisation finishes.
      const waitForRender = (attempt: number) => {
        const api = window.grecaptcha;
        if (api?.render) {
          resolve();
          return;
        }
        if (api && typeof api.ready === 'function') {
          api.ready(() => {
            if (window.grecaptcha?.render) resolve();
            else fail();
          });
          return;
        }
        if (attempt >= 200) {
          fail();
          return;
        }
        window.setTimeout(() => waitForRender(attempt + 1), 50);
      };

      script.onload = () => waitForRender(0);
      script.onerror = fail;
      document.head.appendChild(script);
    });
  }

  return recaptchaLoader;
};

type Status = 'idle' | 'submitting' | 'sent' | 'error';

interface Fields {
  name: string;
  email: string;
  subject: string;
  linkedin: string;
  message: string;
}

const EMPTY: Fields = {
  name: '',
  email: '',
  subject: '',
  linkedin: '',
  message: '',
};

const inputClass =
  'w-full rounded-md border border-border bg-canvas px-3 py-2 font-mono text-sm text-fg outline-none transition-colors placeholder:text-fg-subtle focus:border-accent/60';

const labelClass =
  'mb-1 block font-mono text-caption text-fg-subtle';

interface ContactDialogProps {
  open: boolean;
  onClose: () => void;
}

export const ContactDialog: React.FC<ContactDialogProps> = ({
  open,
  onClose,
}) => {
  const [fields, setFields] = useState<Fields>(EMPTY);
  const [status, setStatus] = useState<Status>('idle');
  const [error, setError] = useState('');
  const [captchaError, setCaptchaError] = useState('');
  const formRef = useRef<HTMLFormElement>(null);
  const captchaRef = useRef<HTMLDivElement>(null);
  const widgetIdRef = useRef<number | null>(null);
  const renderedWidgetRef = useRef<{
    container: HTMLDivElement;
    id: number;
  } | null>(null);
  const openedAtRef = useRef(Date.now());
  const showCaptcha = open && status !== 'sent';

  const [wasOpen, setWasOpen] = React.useState(false);

  if (open !== wasOpen) {
    setWasOpen(open);

    if (open) {
      setStatus('idle');
      setError('');
    }
  }

  useEffect(() => {
    if (open) openedAtRef.current = Date.now();
  }, [open]);

  useEffect(() => {
    if (!RECAPTCHA_SITE_KEY || !showCaptcha) return;

    let cancelled = false;

    loadRecaptcha()
      .then(() => {
        const container = captchaRef.current;
        if (cancelled || !container) return;
        if (renderedWidgetRef.current?.container === container) {
          widgetIdRef.current = renderedWidgetRef.current.id;
          return;
        }

        const id = window.grecaptcha!.render(container, {
          sitekey: RECAPTCHA_SITE_KEY,
          theme: document.documentElement.classList.contains('dark')
            ? 'dark'
            : 'light',
          size: 'compact',
        });
        renderedWidgetRef.current = { container, id };
        widgetIdRef.current = id;
        setCaptchaError('');
      })
      .catch(() => {
        if (!cancelled) {
          setCaptchaError(
            'captcha failed to load — refresh and try again',
          );
        }
      });

    return () => {
      cancelled = true;
    };
  }, [showCaptcha]);

  const update = useCallback(
    (key: keyof Fields) =>
      (
        event: React.ChangeEvent<
          HTMLInputElement | HTMLTextAreaElement
        >,
      ) => {
        setFields((current) => ({
          ...current,
          [key]: event.target.value,
        }));

        if (status === 'error') {
          setStatus('idle');
          setError('');
        }
      },
    [status],
  );

  const handleSubmit = async (
    event: React.FormEvent<HTMLFormElement>,
  ) => {
    event.preventDefault();

    if (!ENDPOINT || status === 'submitting') {
      return;
    }

    const form = event.currentTarget;
    const data = new FormData(form);

    // Honeypots: a real visitor cannot see or focus these fields. Drop the
    // submission silently so bots learn nothing and Formspree is not called.
    const gotcha = String(data.get('_gotcha') ?? '').trim();
    const website = String(data.get('website') ?? '').trim();

    if (gotcha || website) {
      form.reset();
      setFields(EMPTY);
      setStatus('sent');
      return;
    }

    if (Date.now() - openedAtRef.current < MIN_FILL_MS) {
      setError('please wait a moment before sending');
      setStatus('error');
      return;
    }

    const name = fields.name.trim();
    const email = fields.email.trim();
    const subject = fields.subject.trim();
    const linkedin = fields.linkedin.trim();
    const message = fields.message.trim();

    let validationError = '';
    if (name.length < 2) {
      validationError = 'name must be at least 2 characters';
    } else if (name.length > MAX_NAME) {
      validationError = `name must be at most ${MAX_NAME} characters`;
    } else if (hasControlChar(name)) {
      validationError = 'name contains invalid characters';
    } else if (email.length === 0) {
      validationError = 'email is required';
    } else if (email.length > MAX_EMAIL_LENGTH) {
      validationError = `email must be at most ${MAX_EMAIL_LENGTH} characters`;
    } else if (!isValidEmail(email)) {
      validationError = 'please enter a valid email address';
    } else if (subject.length > MAX_SUBJECT) {
      validationError = `subject must be at most ${MAX_SUBJECT} characters`;
    } else if (hasControlChar(subject)) {
      validationError = 'subject contains invalid characters';
    } else if (linkedin.length > MAX_LINKEDIN) {
      validationError = `linkedin link must be at most ${MAX_LINKEDIN} characters`;
    } else if (hasControlChar(linkedin)) {
      validationError = 'linkedin link contains invalid characters';
    } else if (message.length < MIN_MESSAGE) {
      validationError = `message must be at least ${MIN_MESSAGE} characters`;
    } else if (message.length > MAX_MESSAGE) {
      validationError = `message must be at most ${MAX_MESSAGE} characters`;
    } else if (hasControlChar(message, true)) {
      validationError = 'message contains invalid characters';
    }

    if (validationError) {
      setError(validationError);
      setStatus('error');
      return;
    }

    const elapsed = Date.now() - readLastSent();
    if (elapsed >= 0 && elapsed < COOLDOWN_MS) {
      const wait = Math.ceil((COOLDOWN_MS - elapsed) / 1000);
      setError(
        `you sent a message recently — please wait ${wait}s before sending another`,
      );
      setStatus('error');
      return;
    }

    const captchaToken =
      RECAPTCHA_SITE_KEY && widgetIdRef.current !== null
        ? (window.grecaptcha?.getResponse(widgetIdRef.current) ?? '')
            .trim()
        : '';

    if (RECAPTCHA_SITE_KEY && !captchaToken) {
      setError('please complete the captcha before sending');
      setStatus('error');
      return;
    }

    setStatus('submitting');
    setError('');

    const threadSubject = subject || `Message from ${name}`;

    const controller = new AbortController();
    const timeout = window.setTimeout(
      () => controller.abort(),
      REQUEST_TIMEOUT_MS,
    );

    const resetCaptcha = () => {
      if (widgetIdRef.current !== null) {
        window.grecaptcha?.reset(widgetIdRef.current);
      }
    };

    try {
      const response = await fetch(ENDPOINT, {
        method: 'POST',
        credentials: 'omit',
        cache: 'no-store',
        headers: {
          Accept: 'application/json',
          'Content-Type': 'application/json',
        },
        signal: controller.signal,
        body: JSON.stringify({
          name,
          email,
          subject: threadSubject,
          linkedin,
          message,
          _subject: `[anxng] ${threadSubject}`,
          _gotcha: '',
          ...(captchaToken
            ? { 'g-recaptcha-response': captchaToken }
            : {}),
        }),
      });

      if (!response.ok) {
        let details = '';
        try {
          const payload = (await response.json()) as {
            error?: string;
            errors?: { message?: string }[];
          };
          details = (payload.errors ?? [])
            .map((item) => item.message?.trim() ?? '')
            .filter((value): value is string => value.length > 0)
            .join('; ');
          if (!details && payload.error) {
            details = payload.error;
          }
          details = printable(details).slice(0, 160);
        } catch {
          // Non-JSON error body.
        }

        if (response.status === 403 || /captcha/i.test(details)) {
          setError(
            'captcha verification failed — complete the captcha and try again',
          );
        } else if (response.status === 429) {
          setError(
            'too many attempts — please wait a moment and try again',
          );
        } else if (response.status >= 500) {
          setError(
            'form service is unavailable — please try again later',
          );
        } else {
          setError(
            details.toLowerCase() ||
              'could not send your message — please try again',
          );
        }

        resetCaptcha();
        setStatus('error');
        return;
      }

      writeLastSent();
      setFields(EMPTY);
      formRef.current?.reset();
      setStatus('sent');
    } catch (caught) {
      const timedOut =
        caught instanceof DOMException && caught.name === 'AbortError';

      setError(
        timedOut
          ? 'request timed out — check your connection and try again'
          : 'could not send your message — please try again',
      );
      resetCaptcha();
      setStatus('error');
    } finally {
      window.clearTimeout(timeout);
    }
  };

  const invalid = status === 'error';

  return (
    <Modal
      open={open}
      onClose={onClose}
      labelledBy="contact-title"
    >
      <div className="flex items-center justify-between border-b border-border px-5 py-3">
        <div className="flex items-center gap-2">
          <span
            className="h-2.5 w-2.5 rounded-full bg-border-strong"
            aria-hidden="true"
          />
          <span
            className="h-2.5 w-2.5 rounded-full bg-border-strong"
            aria-hidden="true"
          />
          <span
            className="h-2.5 w-2.5 rounded-full bg-accent/60"
            aria-hidden="true"
          />

          <span className="ml-2 font-mono text-xs text-fg-subtle">
            ~/contact
          </span>
        </div>

        <button
          type="button"
          onClick={onClose}
          className="rounded-md border border-border px-2 py-1 font-mono text-xs text-fg-muted transition-colors hover:border-accent/50 hover:text-fg"
        >
          close <span className="kbd ml-1">esc</span>
        </button>
      </div>

      <div className="px-5 py-5">
        <h2 id="contact-title" className="sr-only">
          Get in touch
        </h2>

        <p className="mb-5 text-sm leading-relaxed text-fg-muted">
          Found a bug, have an idea for a post, or just want to say
          hi? Send a note — it lands in the same inbox as the site.
        </p>

        <p className="mb-2 font-mono text-micro uppercase tracking-[0.14em] text-fg-subtle">
          or reach me directly
        </p>

        <ul className="mb-5 grid gap-2 sm:grid-cols-3">
          {SOCIALS.map(
            ({ label, handle, href, icon: Icon, blurb }) => (
              <li key={label}>
                <a
                  href={href}
                  target="_blank"
                  rel="noopener noreferrer me"
                  aria-label={`${label} ${handle} — ${blurb}`}
                  className="group flex h-full items-start gap-2.5 rounded-lg border border-border bg-elevated px-3 py-2.5 transition-colors duration-150 hover:border-accent/50 hover:bg-surface"
                >
                  <Icon
                    size={15}
                    aria-hidden="true"
                    className="mt-0.5 shrink-0 text-fg-subtle transition-colors group-hover:text-accent"
                  />

                  <span className="min-w-0">
                    <span className="block truncate font-mono text-caption text-fg">
                      {label}
                    </span>

                    <span className="mt-0.5 block truncate font-mono text-micro text-accent">
                      {handle}
                    </span>

                    <span className="mt-1 block truncate font-mono text-micro text-fg-subtle">
                      {blurb}
                    </span>
                  </span>
                </a>
              </li>
            ),
          )}
        </ul>

        {status === 'sent' ? (
          <div
            role="status"
            className="rounded-lg border border-accent/50 bg-accent/10 px-4 py-6 text-center"
          >
            <p className="font-display text-display-sm text-fg">
              message sent
            </p>

            <p className="mt-1 font-mono text-xs text-fg-subtle">
              thank you for reaching out — i&apos;ll get back to
              you promptly
            </p>

            <button
              type="button"
              onClick={() => {
                openedAtRef.current = Date.now();
                setStatus('idle');
              }}
              className="mt-4 rounded-md border border-accent/50 px-3 py-1.5 font-mono text-xs text-accent transition-colors hover:bg-accent/10"
            >
              send another
            </button>
          </div>
        ) : (
          <form ref={formRef} noValidate onSubmit={handleSubmit}>
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="contact-name"
                  className={labelClass}
                >
                  name
                </label>

                <input
                  id="contact-name"
                  name="name"
                  type="text"
                  required
                  minLength={2}
                  maxLength={MAX_NAME}
                  autoComplete="name"
                  value={fields.name}
                  onChange={update('name')}
                  className={inputClass}
                />
              </div>

              <div>
                <label
                  htmlFor="contact-email"
                  className={labelClass}
                >
                  email
                </label>

                <input
                  id="contact-email"
                  name="email"
                  type="email"
                  required
                  maxLength={MAX_EMAIL_LENGTH}
                  autoComplete="email"
                  autoCapitalize="none"
                  spellCheck={false}
                  value={fields.email}
                  onChange={update('email')}
                  className={inputClass}
                />
              </div>
            </div>

            <div className="mt-4">
              <label
                htmlFor="contact-subject"
                className={labelClass}
              >
                subject{' '}
                <span className="text-fg-subtle">
                  (optional)
                </span>
              </label>

              <input
                id="contact-subject"
                name="subject"
                type="text"
                maxLength={MAX_SUBJECT}
                value={fields.subject}
                onChange={update('subject')}
                className={inputClass}
              />
            </div>

            <div className="mt-4">
              <label
                htmlFor="contact-linkedin"
                className={labelClass}
              >
                linkedin link{' '}
                <span className="text-fg-subtle">
                  (optional)
                </span>
              </label>

              <input
                id="contact-linkedin"
                name="linkedin"
                type="text"
                inputMode="url"
                maxLength={MAX_LINKEDIN}
                autoComplete="url"
                autoCapitalize="none"
                spellCheck={false}
                placeholder="https://www.linkedin.com/in/..."
                value={fields.linkedin}
                onChange={update('linkedin')}
                className={inputClass}
              />
            </div>

            <div className="mt-4">
              <label
                htmlFor="contact-message"
                className={labelClass}
              >
                message
              </label>

              <textarea
                id="contact-message"
                name="message"
                required
                minLength={MIN_MESSAGE}
                rows={5}
                maxLength={MAX_MESSAGE}
                value={fields.message}
                onChange={update('message')}
                aria-describedby="contact-message-count"
                className={`${inputClass} resize-y`}
              />

              <p
                id="contact-message-count"
                className="mt-1 text-right font-mono text-micro text-fg-subtle"
              >
                {fields.message.length}/{MAX_MESSAGE}
              </p>
            </div>

            {RECAPTCHA_SITE_KEY && (
              <div className="mt-2 flex flex-col items-start gap-1">
                <div className="h-[72px] w-[82px] overflow-hidden">
                  <div className="origin-top-left scale-50">
                    <div
                      ref={captchaRef}
                      className="h-[144px] w-[164px]"
                    />
                  </div>
                </div>

                {captchaError && (
                  <p
                    role="alert"
                    className="font-mono text-caption text-accent"
                  >
                    {captchaError}
                  </p>
                )}
              </div>
            )}

            <div
              aria-hidden="true"
              className="absolute left-[-9999px] top-0 h-px w-px overflow-hidden"
            >
              <label htmlFor="contact-company">
                Company
              </label>

              <input
                id="contact-company"
                name="_gotcha"
                type="text"
                tabIndex={-1}
                autoComplete="off"
              />

              <label htmlFor="contact-website">
                Website
              </label>

              <input
                id="contact-website"
                name="website"
                type="text"
                tabIndex={-1}
                autoComplete="off"
              />
            </div>

            <div className="mt-4 flex flex-wrap items-center gap-3">
              <button
                type="submit"
                disabled={!ENDPOINT || status === 'submitting'}
                className="inline-flex items-center gap-2 rounded-md border border-accent bg-accent px-3.5 py-2 font-mono text-xs font-medium text-on-accent transition-opacity duration-150 hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {status === 'submitting' ? (
                  <Loader2
                    size={13}
                    strokeWidth={2.25}
                    className="animate-spin"
                    aria-hidden="true"
                  />
                ) : (
                  <Send
                    size={13}
                    strokeWidth={2.25}
                    aria-hidden="true"
                  />
                )}

                {status === 'submitting'
                  ? 'sending'
                  : 'send message'}
              </button>

              <p className="inline-flex items-center gap-1.5 font-mono text-micro text-fg-subtle">
                <Mail
                  size={11}
                  strokeWidth={1.75}
                  aria-hidden="true"
                />
                no tracking, no newsletter
              </p>
            </div>

            <p
              role={invalid ? 'alert' : undefined}
              aria-live="polite"
              className={`mt-3 font-mono text-caption ${
                invalid ? 'text-accent' : 'sr-only'
              }`}
            >
              {invalid ? error : ''}
            </p>
          </form>
        )}
      </div>
    </Modal>
  );
};
