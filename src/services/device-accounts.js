const STORAGE_KEY = "flame.remembered.accounts.v1";

export function getRememberedAccounts() {
  try {
    const value = JSON.parse(localStorage.getItem(STORAGE_KEY) || "[]");
    return Array.isArray(value) ? value.filter(x => x && typeof x.username === "string" && typeof x.email === "string").slice(0, 5) : [];
  } catch {
    return [];
  }
}

export function rememberAccount({ username, email }) {
  const clean = {
    username: String(username || "").trim().replace(/^@/, "").slice(0, 32),
    email: String(email || "").trim().toLowerCase().slice(0, 254)
  };
  if (!clean.username || !clean.email) return;
  const next = [clean, ...getRememberedAccounts().filter(x => x.email !== clean.email)].slice(0, 5);
  localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
}

export function forgetAccount(email) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(getRememberedAccounts().filter(x => x.email !== email)));
}
