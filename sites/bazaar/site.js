// Bazaar Lane: mounts the shop, the assistant drawer and the Uweb style dock.
import { Shop } from "./script.js";
import { startSite } from "./kit/site-page.js";

Shop.start();
await startSite({
  site: "Bazaar Lane",
  greeting: "Hi! I can help you find things here, and if you'd like, I'll ask your Uweb to dress this shop in your own style.",
});
