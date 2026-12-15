// UI preferences are persisted in cookies rather than localStorage:
// localStorage is scoped per origin, port included, and every spec-reader
// instance runs on its own port. Cookies ignore the port, so preferences are
// shared by all of them.
const MAX_AGE = 60 * 60 * 24 * 365;

export function readPreference(name: string): string | null {
  const prefix = `${name}=`;
  const entry = document.cookie.split("; ").find((c) => c.startsWith(prefix));
  return entry ? decodeURIComponent(entry.slice(prefix.length)) : null;
}

export function savePreference(name: string, value: string) {
  document.cookie = `${name}=${encodeURIComponent(value)}; path=/; max-age=${MAX_AGE}; SameSite=Lax`;
}
