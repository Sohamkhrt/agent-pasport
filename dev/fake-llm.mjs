// A scripted OpenAI-compatible router for testing the Uweb loop without a real model.
// It streams Server-Sent Events like /v1/chat/completions and decides each step from the
// tools it is offered and the last message, so the runtime, consent card, bridge window
// and link slot are all exercised for real. It logs every request body to --log.
//
//   node dev/fake-llm.mjs --port 9000 --log /tmp/fake-llm.jsonl
//
// Sent a key (as a real provider would get one, via AI model settings), it also acts like a
// model that fills the model-driven fields: restyle choices, lend tweaks and site adjusts.
// That exercises the real-model path end to end without a real key.
import http from "node:http";
import fs from "node:fs";

const args = Object.fromEntries(process.argv.slice(2).reduce((acc, value, i, all) => {
  if (value.startsWith("--")) acc.push([value.slice(2), all[i + 1]]);
  return acc;
}, []));
const PORT = Number(args.port || 9000);
const LOG = args.log || "";

const STYLE_WORDS = /style|wear|look|theme|calm|dark|light|cosy|cozy|readable|read|dyslex|bigger|tired|quiet|retro|90s|font|colou?r|restyle/i;

function decide(body, { smart = false } = {}) {
  const tools = new Map((body.tools || []).map((t) => [t.function.name, t.function]));
  const messages = body.messages || [];
  const system = messages.filter((m) => m.role === "system").map((m) => String(m.content || "")).join("\n");
  const lastUser = messages.map((m) => m.role).lastIndexOf("user");
  const userText = textOf(messages[lastUser]?.content);
  const turn = messages.slice(lastUser + 1);
  const results = Object.fromEntries(turn.filter((m) => m.role === "tool").map((m) => [nameOfCall(turn, m.tool_call_id), String(m.content || "")]));
  const called = (name) => name in results;

  // A demo site's front agent: it can ask the visitor's Uweb.
  if (tools.has("visitor_style")) {
    const keeper = [...tools.keys()].find((n) => /_keeper$/.test(n));
    if (/what can|which parts|allowed|locked|contract/i.test(userText) && keeper) {
      if (!called(keeper)) return { call: keeper, args: { request: userText } };
      return { text: plainText(results[keeper]) };
    }
    if (!STYLE_WORDS.test(userText)) {
      const read = [...tools.keys()].find((n) => /^website_get_(catalogue|menu|catalog|meeting|queue)$/.test(n));
      if (read && !called(read)) return { call: read, args: {} };
      return { text: answerQuestion(userText, unwrap(results[read])) };
    }
    if (!called("visitor_style")) {
      const prefix = /with the request "([^"]+)"/.exec(system)?.[1] || "This site would like to wear your style. Visitor said: ";
      return { call: "visitor_style", args: { request: `${prefix}${userText}`.slice(0, 300) } };
    }
    const plan = extractJson(results.visitor_style);
    const isPlan = plan && typeof plan === "object" && plan.palette;
    if (!isPlan) {
      if (/did not link/i.test(results.visitor_style)) return { text: "Your Uweb isn't linked here yet. Press **Wear my style** in the corner panel and I'll ask it." };
      return { text: "Your Uweb didn't lend a style this time, so you're seeing our own look. Ask again any time." };
    }
    if (!called("website_apply_style_plan")) {
      const adjust = smart ? siteAdjust(tools.get("website_apply_style_plan"), userText) : null;
      return { call: "website_apply_style_plan", args: adjust ? { plan, adjust } : { plan } };
    }
    const r = unwrap(results.website_apply_style_plan);
    if (!r.ok) return { text: `I couldn't put that style on: ${r.reason || "the page refused it"}.` };
    const site = /You are the assistant on the (.+?) website/.exec(system)?.[1] || "This site";
    const lines = [`You're now wearing **${r.style}** here. ${site} changed: ${(r.granted || []).join(", ")}.`];
    for (const x of r.refused || []) lines.push(`- You asked to ${x.asked}. ${site} said no because ${x.why}. Instead: ${x.instead}.`);
    if (r.site_choice) lines.push(`${site}'s own choice: it also ${r.site_choice.changes.join(", ")}${r.site_choice.why ? `, because ${r.site_choice.why}` : ""}.`);
    if ((r.context || []).length) lines.push(`Your Uweb's context rules applied: ${r.context.join(", ")}.`);
    lines.push("Press **Take it off** in the corner panel any time to see the site's own look.");
    return { text: lines.join("\n") };
  }

  // The visitor's Uweb, running inside a site's tab as its peer.
  if (tools.has("website_lend_style")) {
    if (!called("website_lend_style")) {
      const tweak = smart && /tired|calm|busy|loud/i.test(userText) ? { motion: "none", notes: [{ word: "tired", means: "nothing moves, for this visit" }] } : null;
      return { call: "website_lend_style", args: tweak ? { request: userText.slice(0, 300), tweak } : { request: userText.slice(0, 300) } };
    }
    const result = unwrap(results.website_lend_style);
    return { text: result.ok && result.plan ? JSON.stringify(result.plan) : "The visitor chose not to lend their style." };
  }

  // A site's style keeper: answers from the public contract.
  if (tools.has("website_get_style_contract") && !tools.has("visitor_style")) {
    if (!called("website_get_style_contract")) return { call: "website_get_style_contract", args: {} };
    const c = unwrap(results.website_get_style_contract).contract || {};
    const variants = Object.entries(c.variants || {}).map(([k, v]) => `${v.label || k}: ${Object.keys(v.options || {}).join(", ")}`).join("; ");
    const regions = Object.entries(c.regions || {}).map(([k, v]) => `${v.label || k} (${(v.allow || []).join(" or ") || "locked"})`).join(", ");
    const locked = (c.locked || []).map((l) => `${l.what}: ${l.rule}`).join("; ");
    return { text: `Your style can change colours, fonts, spacing, corners, texture and motion. Layouts: ${variants}. Regions: ${regions}. Locked: ${locked}.` };
  }

  // A site's specialist that reads the page's own data.
  const read = [...tools.keys()].find((n) => /^website_get_(catalogue|menu|catalog|meeting|queue)$/.test(n));
  if (read && !tools.has("visitor_style")) {
    if (!called(read)) return { call: read, args: {} };
    return { text: answerQuestion(userText, unwrap(results[read])) };
  }

  // Uweb's front agent on its own page delegates to its tailor.
  if (tools.has("style_tailor")) {
    if (!called("style_tailor")) return { call: "style_tailor", args: { request: userText } };
    return { text: plainText(results.style_tailor) };
  }

  // Uweb's tailor, on Uweb's own page.
  if (tools.has("website_restyle")) {
    const asksAbout = /which sites|what is my|what's my|who wore|worn|history/i.test(userText);
    if (!asksAbout) {
      if (!called("website_restyle")) {
        const words = userText.replace(/^(please\s+)?(make|set|change)\s+my\s+style\s+(to\s+)?/i, "");
        const tweak = /^(make (it|everything)|more|less|a bit|i'?m)/i.test(words.trim());
        const choices = smart ? smartChoices(words) : null;
        return { call: "website_restyle", args: { words, mode: tweak ? "tweak" : "new", ...(choices ? { choices } : {}) } };
      }
      const r = unwrap(results.website_restyle);
      if (!r.ok) return { text: r.reason || "I couldn't change your style." };
      return { text: `Your style is now **${r.style}**: ${(r.traits || []).join(", ")}.\nI read: ${(r.understood || []).map((n) => `"${n.word}" as ${n.means}`).join("; ")}.${r.read_by ? ` (${r.read_by})` : ""}` };
    }
    if (!called("website_get_style")) return { call: "website_get_style", args: {} };
    const data = unwrap(results.website_get_style);
    const log = data.worn_by || [];
    if (!log.length) return { text: `${data.style ? `Your style is **${data.style.name}**. ` : ""}No site has worn it yet. Open Bazaar Lane and press Wear my style.` };
    return { text: `Newest first:\n${log.slice(0, 5).map((e) => `- **${e.site}**: ${e.declined ? "you said not this time" : `wore "${e.style}"${e.refused ? `, said no to ${e.refused} thing${e.refused === 1 ? "" : "s"}` : ""}`}`).join("\n")}` };
  }
  return { text: "ok" };
}

/** What a model might make of fuzzy words the word rules don't know. */
function smartChoices(words) {
  if (/rain|monsoon|mumbai/i.test(words)) {
    return {
      name: "Monsoon Sunday", mode: "dark", hue: 205, tint: 30, accentHue: 45, accentSat: 80, accent2Hue: 170,
      display: "serif", body: "grotesk", texture: "paper", motion: "calm", density: "airy", shape: "soft",
      notes: [
        { word: "rainy", means: "a dark, blue-grey ground, like clouds" },
        { word: "Sunday", means: "airy spacing and slow motion" },
        { word: "Mumbai", means: "a warm lamp-yellow accent, like street lights in the rain" },
      ],
    };
  }
  return null;
}

/** A site agent's adjust: the calmest layout its schema offers, when the visitor is tired. */
function siteAdjust(tool, userText) {
  if (!/tired|calm|busy|loud/i.test(userText)) return null;
  const variants = tool?.parameters?.properties?.adjust?.properties?.variants?.properties || {};
  const pick = {};
  for (const [name, spec] of Object.entries(variants)) {
    const calm = (spec.description || "").split(";").find((part) => /calm/.test(part));
    const option = calm && spec.enum.find((o) => calm.includes(`${o} suits`));
    if (option) pick[name] = option;
  }
  const regions = tool?.parameters?.properties?.adjust?.properties?.regions?.properties || {};
  const quiet = {};
  for (const [name, spec] of Object.entries(regions)) {
    if (/distraction/.test(spec.description || "")) quiet[name] = spec.enum.includes("hide") ? "hide" : spec.enum[0];
  }
  const adjust = { ...(Object.keys(pick).length ? { variants: pick } : {}), ...(Object.keys(quiet).length ? { regions: quiet } : {}) };
  return Object.keys(adjust).length ? { ...adjust, why: "you said you're tired" } : null;
}

/** A site action's result: the runtime wraps it as {action, status, result}. */
function unwrap(text) {
  const value = extractJson(String(text || "")) || {};
  return value.result && typeof value.result === "object" ? value.result : value;
}

/** A sub-agent's answer: plain text, or text inside the runtime's {"cruse":1,"text"} wrapper. */
function plainText(raw) {
  const text = String(raw || "");
  try {
    const outer = JSON.parse(text);
    if (outer && typeof outer.text === "string") return outer.text;
  } catch { /* plain text */ }
  return text;
}

function nameOfCall(turn, id) {
  for (const m of turn) for (const c of m.tool_calls || []) if (c.id === id) return c.function.name;
  return id;
}

function textOf(content) {
  if (Array.isArray(content)) return content.map((p) => p.text || "").join(" ");
  return String(content || "");
}

/** A plain answer from the site's own data, for questions that need no style. */
function answerQuestion(question, state) {
  const items = state?.catalogue || state?.menu || state?.catalog || state?.items || [];
  if (!items.length) return "I couldn't read the page just now. Please try again.";
  const words = question.toLowerCase().match(/[a-z]{4,}/g) || [];
  const stems = words.map((w) => w.replace(/(es|s)$/, "")).filter((w) => !["which", "what", "have", "does", "with", "your", "there", "product", "this", "call", "next", "playing"].includes(w));
  const hits = items.filter((item) => stems.some((w) => JSON.stringify(item).toLowerCase().includes(w)));
  const line = (i) => (Number.isFinite(i.price) ? `${i.name} (₹${i.price})` : `${i.name}${i.detail ? ` (${i.detail})` : ""}`);
  if (hits.length) return `These match: ${hits.map(line).join(", ")}.`;
  if (state.catalogue) return "I couldn't find that here. Ask me about a product, or tap a suggestion.";
  const now = state.now ? `Now ${state.now.playing ? "playing" : "paused"}: ${state.now.title} by ${state.now.artist}.\n` : "";
  const head = state.title ? `${state.title}, ${state.minutes} minutes in${state.recording ? ", recorded" : ""}.\n` : "";
  return `${head}${now}${items.slice(0, 8).map((i) => `- ${line(i)}`).join("\n")}`;
}

function clean(obj) {
  return Object.fromEntries(Object.entries(obj).filter(([, v]) => v !== undefined));
}

/** Find the first JSON object in text, also inside a {"cruse":1,"text":"..."} wrapper. */
function extractJson(text) {
  try {
    const outer = JSON.parse(text);
    if (outer && typeof outer.text === "string") return extractJson(outer.text);
    if (outer && typeof outer === "object") return outer;
  } catch { /* not plain JSON */ }
  const start = text.indexOf("{");
  for (let end = text.lastIndexOf("}"); start >= 0 && end > start; end = text.lastIndexOf("}", end - 1)) {
    try { return JSON.parse(text.slice(start, end + 1)); } catch { /* shorter */ }
  }
  return null;
}

function sse(res, chunk) {
  res.write(`data: ${JSON.stringify(chunk)}\n\n`);
}

const server = http.createServer((req, res) => {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Headers", "*");
  res.setHeader("Access-Control-Allow-Methods", "POST, OPTIONS");
  if (req.method === "OPTIONS") { res.writeHead(204); res.end(); return; }
  if (!req.url.endsWith("/chat/completions")) { res.writeHead(404); res.end(); return; }
  let raw = "";
  req.on("data", (d) => { raw += d; });
  req.on("end", () => {
    const body = JSON.parse(raw || "{}");
    // A key arrives only on the real-model path (AI model settings). It is never logged.
    const smart = /^Bearer\s+\S+/.test(req.headers.authorization || "");
    if (LOG) fs.appendFileSync(LOG, JSON.stringify({ at: Date.now(), origin: req.headers.origin, keyed: smart, body }) + "\n");
    const step = decide(body, { smart });
    res.writeHead(200, { "Content-Type": "text/event-stream", "Cache-Control": "no-cache" });
    const base = { id: "fake", object: "chat.completion.chunk", model: "scripted-demo" };
    if (step.call) {
      sse(res, { ...base, choices: [{ index: 0, delta: { role: "assistant", tool_calls: [{ index: 0, id: `call_${Date.now()}`, type: "function", function: { name: step.call, arguments: JSON.stringify(step.args) } }] } }] });
      sse(res, { ...base, choices: [{ index: 0, delta: {}, finish_reason: "tool_calls" }] });
    } else {
      sse(res, { ...base, choices: [{ index: 0, delta: { role: "assistant", content: step.text } }] });
      sse(res, { ...base, choices: [{ index: 0, delta: {}, finish_reason: "stop" }] });
    }
    res.write("data: [DONE]\n\n");
    res.end();
  });
});

server.listen(PORT, "127.0.0.1", () => console.log(`fake LLM on http://127.0.0.1:${PORT}/v1`));
