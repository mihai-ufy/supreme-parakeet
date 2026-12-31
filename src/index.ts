import { fileURLToPath } from "node:url";
import path from "node:path";
import { createServer, installShutdownHandlers } from "./server.ts";
import { createStore } from "./store.ts";

export function greet(name: string): string {
  return `Hello, ${name}!`;
}

function main(): void {
  const port = Number(process.env.PORT) || 3000;
  const messages = createStore();
  const server = createServer(messages);
  // SIGTERM/SIGINT: stop accepting connections, flush the persisted
  // store, then exit (see shutdownServer in server.ts).
  installShutdownHandlers(server, messages);
  server.listen(port, () => {
    console.log(`Parakeet Messenger listening on port ${port}`);
  });
}

const entryPoint = process.argv[1] ? path.resolve(process.argv[1]) : "";
if (entryPoint === fileURLToPath(import.meta.url)) {
  main();
}
