// A scripted OpenAI-compatible router for testing the passport loop without a real model.
// It streams Server-Sent Events like /v1/chat/completions and decides each step from the
// tools it is offered and the last message, so the runtime, consent card, bridge window
// and link slot are all exercised for real. It logs every request body to --log.
//
//   node dev/fake-llm.mjs --port 9000 --log /tmp/fake-llm.jsonl
import http from "node:http";
import fs from "node:fs";

const args = Object.fromEntries(process.argv.slice(2).reduce((acc, value, i, all) => {
  if (value.startsWith("--")) acc.push([value.slice(2), all[i + 1]]);
  return acc;
}, []));
const PORT = Number(args.port || 9000);
const LOG = args.log || "";

// What each passport fact becomes in a shop's apply_preferences arguments.
const FACT_TO_ARG = { meal_budget: "max_price", clothes_budget: "max_price", clothing_size: "size" };

const REPLIES = {
  Marathi: (n, total, list) => `तुमच्या पासपोर्टनुसार ${total} पैकी ${n} पर्याय तुम्हाला जुळतात: ${list}. पेजवरची यादी आता तुमच्यासाठी क्रमाने लावली आहे.`,
  Hindi: (n, total, list) => `आपके पासपोर्ट के हिसाब से ${total} में से ${n} विकल्प आपके लिए सही हैं: ${list}. पेज की सूची अब आपके लिए सजा दी गई है।`,
  English: (n, total, list) => `${n} of ${total} fit you: ${list}. I've sorted the page for you.`,
};

function decide(body) {
  const tools = new Map((body.tools || []).map((t) => [t.function.name, t.function]));
  const messages = body.messages || [];
  const system = messages.filter((m) => m.role === "system").map((m) => String(m.content || "")).join("\n");
  const lastUser = messages.map((m) => m.role).lastIndexOf("user");
  const userText = textOf(messages[lastUser]?.content);
  const turn = messages.slice(lastUser + 1);
  const results = Object.fromEntries(turn.filter((m) => m.role === "tool").map((m) => [nameOfCall(turn, m.tool_call_id), String(m.content || "")]));
  const called = (name) => name in results;

  // A shop's front agent.
  if (tools.has("visitor_passport")) {
    const read = [...tools.keys()].find((n) => /^website_get_(menu|catalog)$/.test(n));
    const recommend = /order|recommend|suggest|what should|tonight|find me|for a|tailor|fit me|hungry|wedding|gift/i.test(userText);
    if (!recommend) {
      const expert = [...tools.keys()].find((n) => /_expert$/.test(n));
      if (expert && !called(expert)) return { call: expert, args: { request: userText } };
      if (expert) return { text: plainText(results[expert]) };
      if (read && !called(read)) return { call: read, args: {} };
      return { text: answerQuestion(userText, unwrap(results[read])) };
    }
    if (!called("visitor_passport")) {
      const asked = /visitor_passport once with the request "([^"]+)"/.exec(system)?.[1] || "What does the visitor need?";
      return { call: "visitor_passport", args: { request: asked } };
    }
    const answer = results.visitor_passport;
    const facts = extractJson(answer);
    const shared = facts && typeof facts === "object" && !Array.isArray(facts) && Object.keys(facts).length ? facts : null;
    if (!shared) {
      if (/did not link/i.test(answer)) return { text: "Your passport isn't linked yet, so here's everything we have. Link your Agent Passport above and ask again: I'll sort the page around what you share." };
      return { text: "Your passport didn't share anything this time, and that's fine. Everything on the page is open to you, and I can answer any question about it." };
    }
    const apply = tools.get("website_apply_preferences");
    if (apply && !called("website_apply_preferences")) {
      const props = apply.parameters?.properties || {};
      const args = {};
      for (const [key, value] of Object.entries(shared)) {
        const arg = FACT_TO_ARG[key] || key;
        if (arg in props) args[arg] = value;
      }
      return { call: "website_apply_preferences", args };
    }
    const applied = unwrap(results.website_apply_preferences);
    const summary = String(applied.summary || "");
    const match = /^(\d+) of (\d+) [^:]*fit: (.*)\.$/.exec(summary);
    const lang = REPLIES[shared.language] ? shared.language : "English";
    const facts_text = Object.entries(shared).map(([k, v]) => `${k.replace(/_/g, " ")} ${Array.isArray(v) ? v.join(", ") : v}`).join("; ");
    const reply = match ? REPLIES[lang](match[1], match[2], match[3]) : "I've sorted the page around what you shared.";
    return { text: `From your passport: ${facts_text}.\n\n${reply}` };
  }

  // The passport's front agent, running inside a shop's tab as its peer.
  if (tools.has("website_share_needs")) {
    if (!called("website_share_needs")) return { call: "website_share_needs", args: { request: userText.slice(0, 200) } };
    const result = extractJson(results.website_share_needs) || {};
    const shared = result.shared || result.result?.shared;
    return { text: shared && Object.keys(shared).length ? JSON.stringify(shared) : "The visitor chose not to share." };
  }

  // A shop's specialist: answers from the page's own data.
  const read = [...tools.keys()].find((n) => /^website_get_(menu|catalog)$/.test(n));
  if (read && !tools.has("visitor_passport")) {
    if (!called(read)) return { call: read, args: {} };
    return { text: answerQuestion(userText, unwrap(results[read])) };
  }

  // The passport's front agent on its own page delegates to its clerk.
  if (tools.has("disclosure_clerk")) {
    if (!called("disclosure_clerk")) return { call: "disclosure_clerk", args: { request: userText } };
    return { text: plainText(results.disclosure_clerk) };
  }

  // The passport's clerk, on the passport's own page.
  if (tools.has("website_get_passport")) {
    if (!called("website_get_passport")) return { call: "website_get_passport", args: {} };
    const data = unwrap(results.website_get_passport);
    const log = data.shared_log || [];
    if (!log.length) return { text: "No site has asked your passport anything yet. When one does, you'll approve it in your passport's window and it shows up under Stamps." };
    const lines = log.slice(0, 5).map((e) => `- **${e.site}**: ${e.shared.length ? e.shared.join(", ") : "nothing (you declined)"}${e.profile ? ` (as ${e.profile})` : ""}`);
    return { text: `Here's what you've shared, newest first:\n${lines.join("\n")}` };
  }
  return { text: "ok" };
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

/** A plain answer from the shop's own data, for questions that need no passport. */
function answerQuestion(question, state) {
  const items = state?.menu || state?.catalog || [];
  const words = question.toLowerCase().match(/[a-z]{4,}/g) || [];
  const stems = words.map((w) => w.replace(/(es|s)$/, "")).filter((w) => !["which", "what", "have", "does", "kurta", "dishe", "with", "your", "there"].includes(w));
  const hits = items.filter((item) => stems.some((w) => JSON.stringify(item).toLowerCase().includes(w)));
  if (!items.length) return "I couldn't read the page just now. Please try again.";
  if (!hits.length) return "I couldn't find that on this page. Ask me about a dish or kurta, or tap a suggestion.";
  return `These match: ${hits.map((i) => `${i.name} (₹${i.price})`).join(", ")}.`;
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
    if (LOG) fs.appendFileSync(LOG, JSON.stringify({ at: Date.now(), origin: req.headers.origin, body }) + "\n");
    const step = decide(body);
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
