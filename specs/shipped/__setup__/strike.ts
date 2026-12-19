import { createHash } from 'node:crypto';
import { chmodSync, existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { join } from 'node:path';

import { struck } from './struck.ts';

const [target, copy] = process.argv.slice(2);
const host = `bun-${process.platform}-${process.arch}`;

// value: the runtime of this Bun for a target: this Bun itself for the system it runs on; for another, the one Bun
// keeps once it has built a program for that target, fetched by building an empty one when it is not there. Bun 1.4.5
// keeps it in the cache of its installs, which is the folder `bun pm cache` names or `.bun/install/cache` of the home.
function runtimeOf(wanted: string): string {
    if (wanted === host) {
        return process.execPath;
    }
    const name = `${wanted.replace('arm64', 'aarch64')}-v${Bun.version}`;
    const seeded = process.env.BUN_INSTALL_CACHE_DIR;
    if (seeded !== undefined && seeded !== '') {
        return join(seeded, name);
    }
    const kept = (): string => {
        const told = Bun.spawnSync([process.execPath, 'pm', 'cache']).stdout.toString().trim();
        const places = [told, join(homedir(), '.bun/install/cache')].map((cache) =>
            join(cache, name),
        );
        return places.find((place) => existsSync(place)) ?? places[0] ?? name;
    };
    if (!existsSync(kept())) {
        const folder = mkdtempSync(join(tmpdir(), 'strike-'));
        writeFileSync(join(folder, 'empty.ts'), '');
        Bun.spawnSync(
            [
                process.execPath,
                'build',
                '--compile',
                `--target=${wanted}`,
                `--outfile=${join(folder, 'empty')}`,
                join(folder, 'empty.ts'),
            ],
            { cwd: folder },
        );
        rmSync(folder, { force: true, recursive: true });
    }
    return kept();
}

function refusals(): readonly string[] {
    if (target === undefined || copy === undefined) {
        return [
            'refused: the strike is given a target of Bun, or `host`, and where to write its runtime',
        ];
    }
    const runtime = runtimeOf(target === 'host' ? host : target);
    if (!existsSync(runtime)) {
        return [
            `refused: the runtime of Bun for ${target} is not at ${runtime}, so no program is built from it`,
        ];
    }
    const sums: Readonly<Record<string, string>> = {
        'bun-darwin-arm64': 'e2984124f1514e1e6bbda20adedbf07a02c443c6a5828853a15c7c7abf78e19f',
        'bun-linux-arm64': '04778f1f42399a69d086853e9c7af4acf574b2f21a43d0dc673853d8b84a2923',
    };
    const bytes = readFileSync(runtime);
    if (
        createHash('sha256').update(bytes).digest('hex') !== sums[target === 'host' ? host : target]
    ) {
        return [`refused: the SHA-256 of the Bun runtime for ${target} differs from its pin`];
    }
    const made = struck(bytes);
    if (made.refused.length === 0) {
        writeFileSync(copy, made.runtime);
        chmodSync(copy, 0o755);
    }
    return made.refused;
}

const found = refusals();
for (const refusal of found) {
    process.stderr.write(`${refusal}\n`);
}
process.exitCode = found.length === 0 ? 0 : 1;
