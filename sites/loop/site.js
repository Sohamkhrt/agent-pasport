// Loop Radio: mounts the player, the assistant drawer and the Uweb style dock.
import { Player } from "./player.js";
import { startSite } from "./kit/site-page.js";

Player.start();
await startSite({
  site: "Loop Radio",
  greeting: "Hi! I can tell you what's playing and what's up next, and if you'd like, I'll ask your Uweb to dress this player in your own style.",
});
