import { createHash } from 'node:crypto';
import { chmodSync, existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { join } from 'node:path';

import { struck } from './struck.ts';

const [target, copy] = process.argv.slice(2);
const host = `bun-${process.platform}-${process.arch}`;

// value: the runtime of this Bun for a target: this Bun itself for the system it runs on; for another, the one Bun
// keeps once it has built a program for that target, fetched by building an empty one when it is not there. Bun 1.5.0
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

// invariant: the struck runtime compiles the programs of its own system, and a Mac runs no program whose bytes moved
// since it was signed, so there it is signed again, ad hoc: it never ships, and what it builds is signed on its own.
function signed(runtime: string): readonly string[] {
    if (process.platform !== 'darwin') {
        return [];
    }
    const { exitCode, stderr } = Bun.spawnSync([
        '/usr/bin/codesign',
        '--force',
        '--sign',
        '-',
        runtime,
    ]);
    return exitCode === 0
        ? []
        : [`refused: ${runtime} could not be signed again, so it cannot run: ${stderr.toString()}`];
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
        'bun-darwin-arm64': '1a41a4c12c8d5ea97ae760da50fdd914a8c912214ac12581026530f75f3a3a00',
        'bun-linux-arm64': '7f88e16aa5cf5a683d25b6896d10f1c9bd3d3c060055f668c309904da4d04a29',
    };
    const bytes = readFileSync(runtime);
    if (
        createHash('sha256').update(bytes).digest('hex') !== sums[target === 'host' ? host : target]
    ) {
        return [`refused: the SHA-256 of the Bun runtime for ${target} differs from its pin`];
    }
    const made = struck(bytes);
    if (made.refused.length > 0) {
        return made.refused;
    }
    writeFileSync(copy, made.runtime);
    chmodSync(copy, 0o755);
    return signed(copy);
}

const found = refusals();
for (const refusal of found) {
    process.stderr.write(`${refusal}\n`);
}
process.exitCode = found.length === 0 ? 0 : 1;
