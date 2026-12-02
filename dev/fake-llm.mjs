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

function decide(body) {
  const tools = new Set((body.tools || []).map((t) => t.function.name));
  const messages = body.messages || [];
  const last = messages[messages.length - 1] || {};
  const firstUser = messages.find((m) => m.role === "user")?.content || "";
  const toolMsgs = messages.filter((m) => m.role === "tool");
  const called = new Set(messages.flatMap((m) => (m.tool_calls || []).map((c) => c.function.name)));

  // The shop's front agent.
  if (tools.has("visitor_passport")) {
    if (!called.has("visitor_passport")) {
      return { call: "visitor_passport", args: { request: "Dinner order at a veg restaurant: diet, allergies, budget, language?" } };
    }
    const answer = String(toolMsgs[0]?.content || "");
    const prefs = extractJson(answer);
    if (prefs && tools.has("website_apply_preferences") && !called.has("website_apply_preferences")) {
      const { diet, allergies, avoid, max_price } = prefs;
      return { call: "website_apply_preferences", args: clean({ diet, allergies, avoid, max_price }) };
    }
    if (prefs) {
      return { text: `From your passport: ${JSON.stringify(prefs)}. I re-ranked the menu: dishes that clash are greyed out.` };
    }
    return { text: `Your passport did not share anything (${answer.slice(0, 120)}). Here is the full menu.` };
  }
  // The passport's front agent, running inside the shop's tab.
  if (tools.has("website_share_needs")) {
    if (!called.has("website_share_needs")) {
      return { call: "website_share_needs", args: { request: String(firstUser).slice(0, 200) } };
    }
    const result = extractJson(String(last.content || "")) || {};
    const shared = result.shared || result.result?.shared;
    return { text: shared ? JSON.stringify(shared) : "The visitor chose not to share." };
  }
  return { text: "ok" };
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
    const base = { id: "fake", object: "chat.completion.chunk", model: "spike-model" };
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
