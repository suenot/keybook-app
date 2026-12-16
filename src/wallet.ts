/** One wallet address that keybook-core writes into public_key next to a recovery phrase. */
export interface Address { ticker: string; address: string }

/** 96px coin logo from logos.marketmaker.cc, the shared logo library; a missing coin is added there. */
export const coinLogo = (ticker: string) => `https://logos.marketmaker.cc/coin-logos/sm/${ticker.toLowerCase()}.webp`;

/** The address list of a wallet entry ("BTC bc1q…" per line), or null when the text is something else, such as a public key. */
export const parseAddresses = (s: string | undefined): Address[] | null => {
  if (!s?.trim()) return null;
  const out: Address[] = [];
  for (const line of s.trim().split('\n')) {
    const m = /^([A-Z]{2,5}) (\S{20,})$/.exec(line.trim());
    if (!m) return null;
    out.push({ ticker: m[1], address: m[2] });
  }
  return out;
};
