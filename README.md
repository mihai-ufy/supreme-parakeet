# supreme-parakeet

supreme-parakeet is a small TypeScript project whose entry point,
`src/index.ts`, exports a `greet(name)` function that returns
``Hello, <name>!``. Run directly, the entry point prints
`greet("world")`, i.e. `Hello, world!`.

## Layout

- `src/` — source code; `src/index.ts` contains `greet(name)` and the
  program entry point.
- `test/` — tests; `test/greet.test.ts` covers `greet`.
- `package.json` — package metadata, scripts, `packageManager`
  (`bun@1.4.5`), engine pins, and devDependencies.
- `tsconfig.json` — TypeScript configuration.

## Install

Requires Bun 1.4.5, as pinned by `packageManager` in `package.json`
(Node 24.13.0 and TypeScript 6.0.3 are also pinned there):

```sh
bun install
```

## Run

```sh
bun run start
```

This runs the `start` script from `package.json`, `node src/index.ts`,
which prints:

```text
Hello, world!
```

## Test

```sh
bun run test
```

This runs the `test` script from `package.json`,
`tsx --test test/greet.test.ts`.

## Development stack

Pinned exactly — do not use ranges or other versions:

| Tool       | Version |
|------------|---------|
| Node.js    | 24.13.0 |
| TypeScript | 6.0.3   |
| Bun        | 1.4.5   |

The pins live in the files each tool auto-discovers:

- Node: `.nvmrc`, `.node-version`, `mise.toml`, `.tool-versions`, `package.json` (`engines.node`)
- Bun: `mise.toml`, `.tool-versions`, `package.json` (`packageManager`, `engines.bun`)
- TypeScript: `package.json` (`devDependencies.typescript`, exact `6.0.3`)
