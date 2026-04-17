import type { SessionUser } from "@/lib/types";

const SESSION_KEY = "plaas-diesel-session";

export function setSessionUser(session: SessionUser): void {
  localStorage.setItem(SESSION_KEY, JSON.stringify(session));
}

export function getSessionUser(): SessionUser | null {
  const raw = localStorage.getItem(SESSION_KEY);
  if (!raw) {
    return null;
  }

  try {
    const session = JSON.parse(raw) as SessionUser;
    if (!session.id || !session.naam || !session.rol) {
      return null;
    }
    return session;
  } catch {
    return null;
  }
}

export function logout(): void {
  localStorage.removeItem(SESSION_KEY);
}
