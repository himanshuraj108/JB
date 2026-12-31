import { spawn } from "node:child_process";
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
// Preview tools sometimes pass Vite-style server flags. Next uses --hostname.
const flags = process.argv
  .slice(2)
  .filter((s) => s !== "--strictPort")
  .map((s) => (s === "--host" ? "--hostname" : s));
const proc = spawn(
  process.execPath,
  [require.resolve("next/dist/bin/next"), "dev", "--webpack", ...flags],
  { stdio: "inherit" },
);
for (const signal of ["SIGTERM", "SIGINT"])
  process.on(signal, () => proc.kill(signal));
proc.on("exit", (code) => process.exit(code ?? 0));
