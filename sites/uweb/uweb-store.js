// The visitor's Uweb, kept only in this origin's localStorage on their own device:
// their style profile, what they typed, which sites wore it, and which sites may borrow
// it without asking each time.
import { normalize, compile } from "./osp/profile.js";

const KEY = "uweb:v1";

export class UwebStore {
  static read() {
    try {
      const raw = JSON.parse(localStorage.getItem(KEY) || "null");
      if (!raw || typeof raw !== "object") return UwebStore.empty();
      return {
        profile: raw.profile ? normalize(raw.profile) : null,
        version: Number(raw.version) || 0,
        lent: Array.isArray(raw.lent) ? raw.lent.slice(0, 40) : [],
        always: raw.always && typeof raw.always === "object" ? raw.always : {},
      };
    } catch {
      return UwebStore.empty();
    }
  }

  static empty() {
    return { profile: null, version: 0, lent: [], always: {} };
  }

  static write(data) {
    try { localStorage.setItem(KEY, JSON.stringify(data)); } catch { /* storage off: the page still works for this visit */ }
  }

  /** Save a new profile; bumps the version so sites can tell it changed. */
  static setProfile(profile) {
    const data = UwebStore.read();
    data.profile = normalize(profile);
    data.version += 1;
    data.profile.version = data.version;
    UwebStore.write(data);
    return data.profile;
  }

  static fromWords(words, options = {}) {
    const base = UwebStore.read().profile;
    const { profile, notes } = compile(words, { base, ...options });
    return { profile: UwebStore.setProfile(profile), notes };
  }

  static logLend(entry) {
    const data = UwebStore.read();
    data.lent.unshift({ at: new Date().toISOString(), ...entry });
    data.lent = data.lent.slice(0, 40);
    UwebStore.write(data);
  }

  static setAlways(origin, on) {
    const data = UwebStore.read();
    if (on) data.always[origin] = true;
    else delete data.always[origin];
    UwebStore.write(data);
  }

  static clear() {
    try { localStorage.removeItem(KEY); } catch { /* nothing to clear */ }
  }
}
