// The visitor's passport facts. They live only in this origin's localStorage, on the
// visitor's device. Nothing here is published: the passport network file holds rules only.

const KEY = "agent-passport-v1";

/** Which facts each kind of request is about. A shop asks in plain words. */
const TOPICS = {
  diet: ["diet", "food", "eat", "menu", "dinner", "lunch", "restaurant", "order", "veg", "jain", "meal"],
  allergies: ["allerg", "food", "eat", "menu", "dinner", "lunch", "restaurant", "meal", "order", "medicine", "pharmacy"],
  avoid: ["diet", "food", "eat", "menu", "dinner", "lunch", "restaurant", "meal", "ingredient"],
  max_price: ["budget", "price", "spend", "cost", "afford"],
  language: ["language", "reply", "speak", "translate"],
  sizes: ["size", "fit", "clothes", "clothing", "kurta", "shirt", "shoe"],
};

export const LABELS = {
  diet: "Diet",
  allergies: "Allergies",
  avoid: "Avoid",
  max_price: "Budget per item (₹)",
  language: "Language",
  sizes: "Sizes",
};

export const SAMPLE = {
  diet: "jain",
  allergies: ["peanut"],
  avoid: ["onion", "garlic"],
  max_price: 300,
  language: "Marathi",
  sizes: { kurta: "L", shoe: "UK 9" },
};

export class PassportStore {
  static read() {
    try {
      return JSON.parse(localStorage.getItem(KEY) || "null") || { facts: {}, log: [] };
    } catch {
      return { facts: {}, log: [] };
    }
  }

  static write(data) {
    localStorage.setItem(KEY, JSON.stringify(data));
  }

  static facts() {
    return PassportStore.read().facts || {};
  }

  static saveFacts(facts) {
    const data = PassportStore.read();
    data.facts = facts;
    PassportStore.write(data);
  }

  /** The keys a request is about, limited to facts the visitor has saved. */
  static relevantKeys(request) {
    const text = String(request || "").toLowerCase();
    const facts = PassportStore.facts();
    return Object.keys(TOPICS).filter((key) => key in facts && TOPICS[key].some((word) => text.includes(word)));
  }

  static logDisclosure(entry) {
    const data = PassportStore.read();
    data.log = [{ at: new Date().toISOString(), ...entry }, ...(data.log || [])].slice(0, 50);
    PassportStore.write(data);
  }

  static clear() {
    localStorage.removeItem(KEY);
  }
}
