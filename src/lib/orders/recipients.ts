// Addresses that must never reach the email provider: domains reserved for
// testing (RFC 2606), which the e2e suite uses so its orders don't spend the
// Resend quota. Pure.
const RESERVED =
  /@(?:[^@>\s]+\.)?(?:example\.(?:com|net|org)|[^@>\s]+\.(?:example|test|invalid|localhost))>?$/i;

/** The recipients worth sending to (reserved test domains dropped). */
export function deliverableRecipients(to: string | string[]): string[] {
  return (Array.isArray(to) ? to : [to]).filter(
    (address) => !RESERVED.test(address.trim()),
  );
}
