// Loop Radio's operations, exposed to its assistant as website_* tools.
import { Player } from "./player.js";
import { registerStyleActions, loadContract } from "./kit/style-actions.js";

const CONTRACT = await loadContract(import.meta.url);

export const registerActions = (actions) => {
  actions.register({
    name: "get_queue",
    description: "Read what is playing now (title, artist, playing or paused, position) and the queue (id, title, artist and length of each track). Changes nothing.",
    effect: "read",
    inputSchema: { type: "object", properties: {}, additionalProperties: false },
    execute: () => ({ ok: true, ...Player.summary() }),
  });
  actions.register({
    name: "play",
    description: "Play or pause, and optionally switch to a track by its id from get_queue. Only when the visitor asks. In this demo no audio is played.",
    effect: "write",
    inputSchema: {
      type: "object", additionalProperties: false,
      properties: { id: { type: "string", maxLength: 40 }, playing: { type: "boolean" } },
    },
    execute: (args) => Player.play(args),
  });
  registerStyleActions(actions, { site: "Loop Radio", brand: "#e0368a", contract: CONTRACT });
};
