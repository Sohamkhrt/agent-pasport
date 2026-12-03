// The Uweb page: the studio, plus Uweb's own assistant in a drawer.
import { Studio } from "./studio.js";
import { startSite } from "./kit/site-page.js";
import { AssistantMount } from "./kit/assistant-mount.js";

Studio.start();
const engine = await startSite({
  site: "Uweb",
  dock: false,
  greeting: "I'm your Uweb. Tell me how you want the web to feel, like \"dark and cosy\" or \"easier to read\", and I'll make it your style. Sites you visit can then ask to wear it.",
});

// With a real AI model connected, the studio's words also go to Uweb's assistant, which
// reads fuzzy phrases the word rules miss. Without one, the word rules are the whole answer.
if (engine && AssistantMount.realModel()) {
  Studio.refine = (words, mode) => AssistantMount.ask(`${mode === "tweak" ? "Tweak my style" : "Make my style"}: ${words}`, { open: true });
}
