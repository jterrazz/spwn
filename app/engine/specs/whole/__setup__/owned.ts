import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { homed, inTree } from './homes.ts';
import type { Place } from './homes.ts';

// value: the marker the owner makes in the one account whose engine may run machines of its own, laid in a home of the
// proofs.
export function marked(home: string): void {
    const folder = join(home, '.config', 'spwn-next');
    mkdirSync(folder, { mode: 0o700, recursive: true });
    writeFileSync(join(folder, 'own-machines'), '', { mode: 0o600 });
}

// invariant: the engine's own `tart` of a proof is a program of the system the proof runs on, built by the Bun that
// runs it from the source handed, laid where the engine finds its own copy, closed to others, with the sum its place
// records beside it, so the engine runs it as it runs the one it placed.
export function ownTart(place: Place, source: string): void {
    const work = homed();
    const script = join(work, 'tart.ts');
    const built = join(work, 'tart');
    writeFileSync(script, source);
    const build = inTree(['bun', 'build', '--compile', script, '--outfile', built]);
    if (build.exit !== 0) {
        throw new Error(`the engine's own tart of the proof was not built: ${build.stderr}`);
    }
    const bytes = readFileSync(built);
    const folder = join(place.data, 'tart', 'tart.app', 'Contents', 'MacOS');
    mkdirSync(folder, { mode: 0o700, recursive: true });
    writeFileSync(join(folder, 'tart'), bytes, { mode: 0o700 });
    writeFileSync(
        join(place.data, 'tart', 'tart.sum'),
        new Bun.CryptoHasher('sha256').update(bytes).digest('hex'),
        { mode: 0o600 },
    );
}
