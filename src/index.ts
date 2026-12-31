import { fileURLToPath } from "node:url";
import path from "node:path";
import { createServer } from "./server.ts";

export function greet(name: string): string {
  return `Hello, ${name}!`;
}

function main(): void {
  const port = Number(process.env.PORT) || 3000;
  const server = createServer();
  server.listen(port, () => {
    console.log(`Parakeet Messenger listening on port ${port}`);
  });
}

const entryPoint = process.argv[1] ? path.resolve(process.argv[1]) : "";
if (entryPoint === fileURLToPath(import.meta.url)) {
  main();
}
