import fs from "node:fs";
import path from "node:path";
import { runWeeklyDigest } from "../src/lib/research/workflow";

function parseArgs(argv: string[]) {
  let noLlm = false;
  let out: string | null = null;
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === "--no-llm") noLlm = true;
    else if (arg === "--out") {
      const next = argv[i + 1];
      if (!next) throw new Error("--out needs a path");
      out = next;
      i += 1;
    }
  }
  return { noLlm, out };
}

async function main() {
  const { noLlm, out } = parseArgs(process.argv.slice(2));
  const { markdown } = await runWeeklyDigest({ noLlm });
  if (out) {
    const resolved = path.resolve(out);
    fs.mkdirSync(path.dirname(resolved), { recursive: true });
    fs.writeFileSync(resolved, markdown);
    console.error(`Wrote ${resolved}`);
  }
  process.stdout.write(markdown);
}

main().catch((error) => {
  const message = error instanceof Error ? error.message : String(error);
  console.error(message);
  process.exit(1);
});
