import { readdirSync, readFileSync } from "node:fs";
const dir = "apps/web/dist/";
for (const file of readdirSync(dir, { recursive: true })) {
  if (!/\.(html|js|css|json)$/.test(file)) continue;
  const text = readFileSync(dir + file, "utf8");
  if (
    /-----BEGIN (?:RSA |EC )?PRIVATE KEY|gh[pousr]_[A-Za-z0-9]{32,}|github_pat_|AKIA[A-Z0-9]{16}|CW_SECRET_PROBE_657191|New_Game_Compiled_Content/.test(
      text,
    )
  )
    throw Error("Private data or raw bundle in " + file);
}
