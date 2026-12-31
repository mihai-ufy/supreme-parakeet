// Minimal ambient declarations for the Node globals/modules used by
// src/index.ts. Kept local so the pinned devDependencies (typescript
// only) do not need @types/node added.
interface ImportMeta {
  readonly url: string;
}

declare const process: {
  argv: string[];
};

declare const console: {
  log(...args: unknown[]): void;
};

declare module "node:url" {
  export function fileURLToPath(url: string): string;
}

declare module "node:path" {
  const path: {
    resolve(...segments: string[]): string;
  };
  export default path;
}
