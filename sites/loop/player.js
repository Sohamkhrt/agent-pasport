// Loop Radio's player: the now-playing panel, the queue and the station row.
// A demo: no audio is played; the progress bar keeps time.
export const TRACKS = [
  { id: "night-drive", title: "Night Drive", artist: "Mira Sol", writers: "M. Sol, J. Okafor", length: 222, hue: 280 },
  { id: "paper-moons", title: "Paper Moons", artist: "The Lanterns", writers: "A. Rao, The Lanterns", length: 185, hue: 40 },
  { id: "slow-tide", title: "Slow Tide", artist: "Kavi & Ode", writers: "K. Iyer, O. Brandt", length: 258, hue: 190 },
  { id: "neon-rain", title: "Neon Rain", artist: "Hollow Arcade", writers: "Hollow Arcade", length: 176, hue: 320 },
  { id: "cardamom-sky", title: "Cardamom Sky", artist: "Tara Venn", writers: "T. Venn", length: 211, hue: 95 },
  { id: "static-hearts", title: "Static Hearts", artist: "Polaroid Kids", writers: "L. Moreau, P. Diaz", length: 192, hue: 0 },
  { id: "lighthouse", title: "Lighthouse", artist: "North Fields", writers: "North Fields", length: 242, hue: 215 },
  { id: "monsoon-radio", title: "Monsoon Radio", artist: "Dev Ray", writers: "D. Ray, S. Kapoor", length: 227, hue: 160 },
];
export const STATIONS = [
  { name: "Late Night Loops", note: "Slow beats after dark", hue: 270 },
  { name: "Chai & Chill", note: "Warm, easy, acoustic", hue: 28 },
  { name: "Retro Arcade FM", note: "Chiptune and synthwave", hue: 320 },
  { name: "Focus Flow", note: "No words, just flow", hue: 180 },
];

const $ = (s) => document.querySelector(s);
const time = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;

/** Cover art: rings and a wave, drawn from the site's colours so a style recolours it. */
export function cover(track, size = "") {
  return `<svg class="cover ${size}" viewBox="0 0 100 100" aria-hidden="true" style="--h:${track.hue}">
    <rect width="100" height="100" class="cv-bg"/>
    <circle cx="68" cy="34" r="22" class="cv-a"/>
    <circle cx="68" cy="34" r="12" class="cv-ground"/>
    <path d="M0 72 Q12 58 25 72 T50 72 T75 72 T100 72 V100 H0z" class="cv-b"/>
    <path d="M0 84 Q12 72 25 84 T50 84 T75 84 T100 84 V100 H0z" class="cv-ink"/>
  </svg>`;
}

export class Player {
  static index = 0;
  static playing = false;
  static pos = 47;

  static start() {
    Player.renderQueue();
    Player.renderStations();
    $("#play").addEventListener("click", () => Player.play({ playing: !Player.playing }));
    $("#prev").addEventListener("click", () => Player.skip(-1));
    $("#next").addEventListener("click", () => Player.skip(1));
    $("#queue").addEventListener("click", (e) => { const b = e.target.closest("[data-track]"); if (b) Player.play({ id: b.dataset.track, playing: true }); });
    setInterval(Player.tick, 1000);
    Player.render();
  }

  static get track() { return TRACKS[Player.index]; }

  static tick() {
    if (!Player.playing) return;
    Player.pos += 1;
    if (Player.pos >= Player.track.length) { Player.skip(1); return; }
    Player.renderTime();
  }

  static skip(step) {
    Player.index = (Player.index + step + TRACKS.length) % TRACKS.length;
    Player.pos = 0;
    Player.render();
  }

  /** Play or pause, optionally switching to a track by id. */
  static play({ id, playing } = {}) {
    if (id) {
      const i = TRACKS.findIndex((t) => t.id === id);
      if (i < 0) return { ok: false, reason: `No track called ${id} in the queue.` };
      if (i !== Player.index) { Player.index = i; Player.pos = 0; }
    }
    Player.playing = typeof playing === "boolean" ? playing : true;
    Player.render();
    return { ok: true, playing: Player.playing, track: Player.track.title, artist: Player.track.artist };
  }

  static render() {
    const t = Player.track;
    document.documentElement.classList.toggle("is-playing", Player.playing);
    $("#art").innerHTML = cover(t);
    $("#label").style.setProperty("--h", t.hue);
    $("#title").textContent = t.title;
    $("#artist").textContent = t.artist;
    $("#writers").textContent = `Written by ${t.writers}`;
    $("#play").setAttribute("aria-label", Player.playing ? "Pause" : "Play");
    $("#play").querySelector("use, path").setAttribute("d", Player.playing ? "M7 5h4v14H7zM13 5h4v14h-4z" : "M8 5v14l11-7z");
    $("#progress").max = t.length;
    for (const li of document.querySelectorAll("#queue li")) li.classList.toggle("current", li.dataset.id === t.id);
    Player.renderTime();
  }

  static renderTime() {
    $("#progress").value = Player.pos;
    $("#pos").textContent = time(Player.pos);
    $("#len").textContent = time(Player.track.length);
  }

  static renderQueue() {
    $("#queue").innerHTML = TRACKS.map((t, i) => `
      <li data-id="${t.id}">
        <button type="button" class="q-row" data-track="${t.id}">
          <span class="q-n">${i + 1}</span>${cover(t, "small")}
          <span class="q-text"><b>${t.title}</b><span>${t.artist}</span></span>
          <span class="q-len">${time(t.length)}</span>
        </button>
      </li>`).join("");
  }

  static renderStations() {
    $("#station-list").innerHTML = STATIONS.map((s) => `
      <li class="station osp-raised" style="--h:${s.hue}"><b>${s.name}</b><span>${s.note}</span></li>`).join("");
  }

  static summary() {
    const t = Player.track;
    return {
      now: { title: t.title, artist: t.artist, playing: Player.playing, at: time(Player.pos), length: time(t.length) },
      items: TRACKS.map((x) => ({ id: x.id, name: x.title, detail: `${x.artist}, ${time(x.length)}` })),
    };
  }
}
