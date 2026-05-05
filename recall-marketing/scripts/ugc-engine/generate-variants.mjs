#!/usr/bin/env node

const scriptName = "ugc:generate";
const scaffoldMessage =
  "This command is scaffolded and will be implemented by a later UGC engine task.";

if (process.argv.includes("--help") || process.argv.includes("-h")) {
  console.log(`Usage: npm run ${scriptName} -- [options]`);
  console.log(scaffoldMessage);
  process.exit(0);
}

console.error(scaffoldMessage);
process.exit(1);
