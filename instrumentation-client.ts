// A browser can offer installation before React hydrates the first screen.
import { deferPrompt } from "./lib/installation";

window.addEventListener("beforeinstallprompt", deferPrompt);
