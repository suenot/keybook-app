/** "/Users/name/..." as "~/...", the way people read their own paths. */
export const tilde = (p: string) => p.replace(/^\/(Users|home)\/[^/]+\//, '~/');
