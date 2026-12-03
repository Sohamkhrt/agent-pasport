// Huddle's operations, exposed to its assistant as website_* tools.
import { Call } from "./call.js";
import { registerStyleActions, loadContract } from "./kit/style-actions.js";

const CONTRACT = await loadContract(import.meta.url);

export const registerActions = (actions) => {
  actions.register({
    name: "get_meeting",
    description: "Read this call: its title, how long it has run, whether it is recorded, the agenda, who is here (name and role, who is speaking, who is muted) and your own mic, camera and hand. Changes nothing.",
    effect: "read",
    inputSchema: { type: "object", properties: {}, additionalProperties: false },
    execute: () => ({ ok: true, ...Call.summary() }),
  });
  actions.register({
    name: "set_devices",
    description: "Turn the visitor's own microphone or camera on or off, or raise or lower their hand. Only when the visitor asks. In this demo no real device is opened.",
    effect: "write",
    inputSchema: {
      type: "object", additionalProperties: false,
      properties: { mic: { type: "boolean" }, camera: { type: "boolean" }, hand: { type: "boolean" } },
    },
    execute: (args) => Call.set(args),
  });
  registerStyleActions(actions, { site: "Huddle", brand: "#e5484d", contract: CONTRACT });
};
