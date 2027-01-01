export const MAX_EMAIL_LENGTH = 254;

const MAX_LOCAL_LENGTH = 64;
const MAX_DOMAIN_LENGTH = 253;

// RFC 5322 atext, plus dots between atoms. Quoted local parts are not
// supported by this contact form and are rejected by the atom check.
const LOCAL_ATOM = /^[A-Za-z0-9!#$%&'*+/=?^_`{|}~-]+$/;

// A domain label: 1–63 chars, alphanumeric at both ends, hyphens inside.
const DOMAIN_LABEL = /^[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?$/;

// Practical public TLD: alphabetic or punycode, at least two characters.
const TLD = /^(?:[A-Za-z]{2,63}|xn--[A-Za-z0-9-]{2,59})$/;

/**
 * Validate an email address using practical RFC 5322 rules.
 *
 * Deliberately rejects addresses that are syntactically invalid or unusable
 * for a contact form: missing/multiple `@`, leading/trailing/consecutive dots,
 * overlong parts, hyphen-edged domain labels, missing or single-character TLD,
 * and control/whitespace characters (the callers trim first).
 */
export const isValidEmail = (value: string): boolean => {
  if (value.length === 0 || value.length > MAX_EMAIL_LENGTH) return false;

  const at = value.indexOf('@');
  if (at <= 0 || at !== value.lastIndexOf('@')) return false;

  const local = value.slice(0, at);
  const domain = value.slice(at + 1);

  if (local.length > MAX_LOCAL_LENGTH || domain.length > MAX_DOMAIN_LENGTH) {
    return false;
  }

  if (
    local.startsWith('.') ||
    local.endsWith('.') ||
    local.includes('..')
  ) {
    return false;
  }

  if (!local.split('.').every((atom) => LOCAL_ATOM.test(atom))) {
    return false;
  }

  const labels = domain.split('.');
  if (labels.length < 2) return false;
  if (!labels.every((label) => DOMAIN_LABEL.test(label))) {
    return false;
  }

  return TLD.test(labels[labels.length - 1]);
};
