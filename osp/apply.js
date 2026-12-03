// OSP page side: paint a checked style result on this page, remember it in this site's
// own storage, or take it off again. Needs osp/boot.js loaded first (window.OSP).

export const Wear = {
  /** The last result this site agreed to, or null. */
  current() {
    return window.OSP?.stored() || null;
  },

  /**
   * :param result: what checkPlan() returned for this site.
   * :param options: animate (default true) plays the page's change as one transition.
   */
  paint(result, { animate = true, remember = true } = {}) {
    const saved = { at: new Date().toISOString(), style: result.style, applied: result.applied, granted: result.granted, refused: result.refused, context: result.context || [], ...(result.siteChoice ? { siteChoice: result.siteChoice } : {}) };
    if (remember) {
      try { localStorage.setItem(window.OSP.KEY, JSON.stringify(saved)); } catch { /* storage off: still paints */ }
    }
    Wear.transition(() => window.OSP.write(result.applied), animate && result.applied?.attrs?.["data-osp-motion"] !== "none");
    document.dispatchEvent(new CustomEvent("osp:change", { detail: saved }));
    return saved;
  },

  reset({ animate = true } = {}) {
    try { localStorage.removeItem(window.OSP.KEY); } catch { /* storage off */ }
    Wear.transition(() => window.OSP.write(null), animate);
    document.dispatchEvent(new CustomEvent("osp:change", { detail: null }));
  },

  transition(change, animate) {
    const reduce = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    if (animate && !reduce && typeof document.startViewTransition === "function") {
      document.documentElement.classList.add("osp-morphing");
      const t = document.startViewTransition(change);
      t.finished.finally(() => document.documentElement.classList.remove("osp-morphing"));
    } else {
      change();
    }
  },
};
