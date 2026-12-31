// Minimal ambient declarations for the Node globals/modules used by
// src/. Kept local so the pinned devDependencies (typescript
// only) do not need @types/node added.
interface ImportMeta {
  readonly url: string;
}

declare const process: {
  argv: string[];
  env: Record<string, string | undefined>;
  on(signal: NodeJS.Signals, listener: (signal: NodeJS.Signals) => void): void;
  removeListener(signal: NodeJS.Signals, listener: (signal: NodeJS.Signals) => void): void;
  exit(code?: number): never;
};

declare namespace NodeJS {
  type Signals = "SIGTERM" | "SIGINT" | string;
}

declare const console: {
  log(...args: unknown[]): void;
};

declare class URL {
  constructor(url: string, base?: string);
  pathname: string;
  readonly searchParams: {
    get(name: string): string | null;
  };
}

interface Buffer {
  toString(encoding?: string): string;
}

declare const Buffer: {
  concat(chunks: Buffer[]): Buffer;
};

declare module "node:url" {
  export function fileURLToPath(url: string): string;
}

declare module "node:path" {
  const path: {
    resolve(...segments: string[]): string;
    dirname(path: string): string;
    join(...segments: string[]): string;
  };
  export default path;
  export function dirname(path: string): string;
  export function join(...segments: string[]): string;
}

declare module "node:fs" {
  export function existsSync(path: string): boolean;
  export function readFileSync(path: string, encoding: string): string;
  export function writeFileSync(path: string, data: string, encoding: string): void;
}

declare module "node:crypto" {
  export function randomUUID(): string;
}

declare module "node:http" {
  export interface IncomingMessage {
    url?: string;
    method?: string;
    on(event: string, listener: (...args: never[]) => void): void;
  }

  export interface ServerResponse {
    statusCode: number;
    headersSent: boolean;
    setHeader(name: string, value: string): void;
    end(body?: string): void;
  }

  export interface ServerAddress {
    address: string;
    family: string;
    port: number;
  }

  export interface Server {
    listen(port: number, callback?: () => void): void;
    address(): ServerAddress | string | null;
    close(callback?: (err?: Error) => void): void;
    closeIdleConnections(): void;
    closeAllConnections(): void;
  }

  export function createServer(
    handler: (req: IncomingMessage, res: ServerResponse) => void,
  ): Server;
}

declare function setTimeout(
  callback: (...args: never[]) => void,
  delay?: number,
  ...args: never[]
): { unref?: () => void };

declare function clearTimeout(handle: unknown): void;
