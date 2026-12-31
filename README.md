# supreme-parakeet

## Development stack

Pinned exactly (campaign R-4) — do not use ranges or other versions:

| Tool       | Version |
|------------|---------|
| Node.js    | 24.13.0 |
| TypeScript | 6.0.3   |
| Bun        | 1.4.5   |

The pins live in the files each tool auto-discovers:

- Node: `.nvmrc`, `.node-version`, `mise.toml`, `.tool-versions`, `package.json` (`engines.node`)
- Bun: `mise.toml`, `.tool-versions`, `package.json` (`packageManager`, `engines.bun`)
- TypeScript: `package.json` (`devDependencies.typescript`, exact `6.0.3`)
