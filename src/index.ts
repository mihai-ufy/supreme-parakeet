import { fileURLToPath } from "node:url";
import path from "node:path";

export function greet(name: string): string {
  return `Hello, ${name}!`;
}

function main(): void {
  console.log(greet("world"));
}

const entryPoint = process.argv[1] ? path.resolve(process.argv[1]) : "";
if (entryPoint === fileURLToPath(import.meta.url)) {
  main();
}
