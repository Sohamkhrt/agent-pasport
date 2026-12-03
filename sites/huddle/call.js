// Huddle's call page: the tiles, the side chat, floating reactions and the controls.
// A demo: no camera or microphone is ever opened; faces are drawn.
export const PEOPLE = [
  { id: "asha", name: "Asha Kulkarni", role: "Design lead", hue: 18, speaking: true, muted: false },
  { id: "ravi", name: "Ravi Menon", role: "Engineering", hue: 200, muted: true },
  { id: "sana", name: "Sana Noor", role: "Research", hue: 312, muted: false },
  { id: "jonas", name: "Jonas Peters", role: "Product", hue: 140, muted: true },
  { id: "mei", name: "Mei Lin", role: "Marketing", hue: 48, muted: true },
];
export const AGENDA = ["Homepage hero: two options", "Launch checklist", "Open questions"];
const CHAT = [
  ["Mei Lin", "Option B reads better on phones 👀"],
  ["Ravi Menon", "Checklist is in the doc, 3 items left"],
  ["Jonas Peters", "Can we keep the hero video under 2 MB?"],
  ["Sana Noor", "Research notes are up, link in the doc"],
];
const EMOJI = ["👏", "🎉", "❤️", "😂", "🔥", "👍"];

const $ = (s) => document.querySelector(s);
const initials = (name) => name.split(" ").map((w) => w[0]).join("").slice(0, 2);

export class Call {
  static you = { mic: true, camera: true, hand: false };
  static started = Date.now() - 23 * 60 * 1000;

  static start() {
    Call.renderTiles();
    Call.renderChat();
    for (const b of document.querySelectorAll("[data-device]")) b.addEventListener("click", () => Call.set({ [b.dataset.device]: !Call.you[b.dataset.device] }));
    for (const b of document.querySelectorAll("[data-react]")) b.addEventListener("click", () => Call.float(b.dataset.react, true));
    $("#leave").addEventListener("click", () => { $("#left").hidden = false; $("#left").focus(); });
    $("#rejoin").addEventListener("click", () => { $("#left").hidden = true; $("#leave").focus(); });
    $("#chat-form").addEventListener("submit", (e) => { e.preventDefault(); const t = $("#chat-text").value.trim(); if (t) { Call.post("You", t); $("#chat-text").value = ""; } });
    Call.tick();
    setInterval(Call.tick, 1000);
    // Other people react now and then, like a real call. Motion "none" stops it in CSS.
    setInterval(() => { if (!document.hidden) Call.float(EMOJI[Math.floor(Math.random() * EMOJI.length)]); }, 2600);
    // The speaker moves around the room.
    setInterval(Call.rotateSpeaker, 7000);
    Call.sync();
  }

  static tile(p) {
    const li = document.createElement("li");
    li.className = "tile";
    li.dataset.person = p.id;
    li.style.setProperty("--h", p.hue);
    li.innerHTML = `
      <span class="face" aria-hidden="true"><span class="face-ring"></span>${initials(p.name)}</span>
      <span class="tag"><span class="mic" aria-hidden="true"></span><span class="tag-name"></span></span>`;
    li.querySelector(".tag-name").textContent = p.id === "you" ? "You" : p.name;
    return li;
  }

  static renderTiles() {
    $("#tiles").replaceChildren(...[...PEOPLE, { id: "you", name: "You", hue: 260, muted: false }].map(Call.tile));
  }

  static rotateSpeaker() {
    const talkers = PEOPLE.filter((p) => !p.muted);
    const now = talkers.findIndex((p) => p.speaking);
    for (const p of PEOPLE) p.speaking = false;
    talkers[(now + 1) % talkers.length].speaking = true;
    Call.sync();
  }

  static sync() {
    for (const p of [...PEOPLE, { id: "you", muted: !Call.you.mic, speaking: false }]) {
      const el = document.querySelector(`[data-person="${p.id}"]`);
      if (!el) continue;
      el.classList.toggle("speaking", !!p.speaking);
      el.classList.toggle("muted", !!p.muted);
      el.setAttribute("aria-label", `${p.id === "you" ? "You" : p.name}${p.speaking ? ", speaking" : ""}${p.muted ? ", muted" : ""}`);
    }
    const you = document.querySelector('[data-person="you"]');
    you.classList.toggle("camera-off", !Call.you.camera);
    you.classList.toggle("hand", Call.you.hand);
    for (const b of document.querySelectorAll("[data-device]")) {
      const on = Call.you[b.dataset.device];
      b.setAttribute("aria-pressed", String(b.dataset.device === "hand" ? on : !on));
      b.querySelector(".ctl-label").textContent = { mic: on ? "Mute" : "Unmute", camera: on ? "Stop video" : "Start video", hand: on ? "Lower hand" : "Raise hand" }[b.dataset.device];
    }
    const speaker = PEOPLE.find((p) => p.speaking);
    $("#speaking").textContent = speaker ? `${speaker.name} is speaking` : "";
  }

  /** Change your own devices. Returns what is now on. */
  static set(change) {
    for (const key of ["mic", "camera", "hand"]) if (typeof change[key] === "boolean") Call.you[key] = change[key];
    Call.sync();
    return { ok: true, ...Call.you };
  }

  static tick() {
    const s = Math.floor((Date.now() - Call.started) / 1000);
    $("#timer").textContent = `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
  }

  static float(emoji, mine = false) {
    const layer = $("#reactions");
    if (!layer || getComputedStyle(layer).display === "none") return;
    const b = document.createElement("span");
    b.className = "bubble";
    b.textContent = emoji;
    b.style.left = `${mine ? 50 : 8 + Math.random() * 80}%`;
    b.setAttribute("aria-hidden", "true");
    layer.append(b);
    setTimeout(() => b.remove(), 3200);
  }

  static renderChat() {
    $("#chat-list").replaceChildren();
    for (const [who, text] of CHAT) Call.post(who, text);
  }

  static post(who, text) {
    const li = document.createElement("li");
    const b = document.createElement("b");
    b.textContent = who;
    li.append(b, document.createTextNode(text));
    $("#chat-list").append(li);
    const list = $("#chat-list");
    list.scrollTop = list.scrollHeight;
  }

  static summary() {
    const s = Math.floor((Date.now() - Call.started) / 60000);
    return {
      title: "Thursday design sync",
      minutes: s,
      recording: true,
      agenda: AGENDA,
      you: { ...Call.you },
      items: PEOPLE.map(({ name, role, speaking, muted }) => ({ name, detail: `${role}${speaking ? ", speaking now" : ""}${muted ? ", muted" : ""}` })),
    };
  }
}
