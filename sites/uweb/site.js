// The Uweb page: the studio, plus Uweb's own assistant in a drawer.
import { Studio } from "./studio.js";
import { startSite } from "./kit/site-page.js";

Studio.start();
await startSite({
  site: "Uweb",
  dock: false,
  greeting: "I'm your Uweb. Tell me how you want the web to feel, like \"dark and cosy\" or \"easier to read\", and I'll make it your style. Sites you visit can then ask to wear it.",
});
