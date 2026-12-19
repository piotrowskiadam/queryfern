/** Converts a two-letter ISO country code into its flag emoji (e.g. PL → 🇵🇱). */
export function countryFlag(isoCode: string | null | undefined): string {
  const code = (isoCode || '').trim().toUpperCase();
  if (!/^[A-Z]{2}$/.test(code)) return '🌐';
  return String.fromCodePoint(...Array.from(code).map((char) => 0x1f1e6 + char.charCodeAt(0) - 65));
}
