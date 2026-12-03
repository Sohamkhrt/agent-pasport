// Huddle: mounts the call, the assistant drawer and the Uweb style dock.
import { Call } from "./call.js";
import { startSite } from "./kit/site-page.js";

Call.start();
await startSite({
  site: "Huddle",
  greeting: "Hi! I can tell you who's here and what's on the agenda, and if you'd like, I'll ask your Uweb to dress this call in your own style.",
});
