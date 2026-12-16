#!/bin/bash
set -euo pipefail

node --input-type=module <<'JS'
import { readFileSync, writeFileSync } from 'node:fs';
const manifest = JSON.parse(readFileSync('package.json', 'utf8'));
let lock = readFileSync('pnpm-lock.yaml', 'utf8');
for (const name of ['@jterrazz/test', '@jterrazz/typescript']) {
    if (manifest.devDependencies[name]?.startsWith('file:.artifacts/packages/')) {
        delete manifest.devDependencies[name];
        lock = lock.replace(new RegExp("^      '" + name + "':\\n        specifier: file:.*\\n        version: .*\\n", 'm'), '');
    }
}
writeFileSync('package.json', JSON.stringify(manifest, null, 4) + '\n');
writeFileSync('pnpm-lock.yaml', lock);
JS
make install

if [[ ! -e node_modules/@jterrazz/typescript ]]; then
    presets=node_modules/@jterrazz/typescript/tsconfig
    mkdir -p "$presets"
    cd "$presets"
    source_url=https://raw.githubusercontent.com/jterrazz/package-typescript/cdbad6565913cc67d13169ff480fefb863584c76/src/presets/tsconfig
    for target in node bun; do
        curl -fsSL --proto '=https' "$source_url/$target.json" -o "$target.json"
    done
    shasum -a 256 -c <<'SUMS'
b45759e63c0aeb35ee64fed14024628fd4b7b3c2f9f5c2c082329d93a44d1d32  node.json
d126b1b544e868fc1752aaf9cad08e605e56e648fd047e681a5ae6f56f3d7be3  bun.json
SUMS
fi
