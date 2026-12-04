import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

// value: the stand-in the fake systems kit builds for the engine's own `tart` in a bin: a program of the system it runs
// on, which answers each run by the bin's own `tart` (`packages/test/specs/oracle/engine/__setup__/own-tart.ts`).
const standIn = join(
    import.meta.dir,
    '../../../../packages/test/specs/oracle/engine/__setup__/own-tart.ts',
);

// value: the places in a home an engine reads its own fleet from, and the marker its owner makes.
const marker = '.config/spwn-next/own-machines';
const program = '.local/share/spwn-next/tart/tart.app/Contents/MacOS/tart';
const sum = '.local/share/spwn-next/tart/tart.sum';

// value: the oracle's machines run by its own `tart`, never those of the program before it, as the port's always are: the oracle's
// configuration said by its variable, which the port reads none of (plan amendment 71: the oracle runs in its `tart`
// mode for the differential and the recordings).
export const ownHypervisor = { SPWN_MACHINES_HYPERVISOR: 'tart' };

function laid(home: string, file: string, content: string | Uint8Array, mode: number): void {
    const at = join(home, file);
    mkdirSync(join(at, '..'), { mode: 0o700, recursive: true });
    writeFileSync(at, content, { mode });
}

// invariant: each home of a differential is a Mac whose engine runs machines of its own: it holds the owner's marker and
// the engine's own `tart` already placed, the kit's stand-in built once with its sum at its place, so both engines
// reach the bin's `tart` alike and neither fetches a release.
export function owned(homes: readonly { readonly folder: string; readonly home: string }[]): void {
    const [first] = homes;
    if (first === undefined) {
        return;
    }
    const built = join(first.folder, 'own-tart');
    const build = Bun.spawnSync(
        [process.execPath, 'build', '--compile', standIn, '--outfile', built],
        { stderr: 'pipe', stdout: 'ignore' },
    );
    if (build.exitCode !== 0) {
        throw new Error(`the engine's own tart of a bin was not built: ${build.stderr.toString()}`);
    }
    const bytes = readFileSync(built);
    const summed = new Bun.CryptoHasher('sha256').update(bytes).digest('hex');
    for (const { home } of homes) {
        laid(home, marker, '', 0o600);
        laid(home, program, bytes, 0o700);
        laid(home, sum, summed, 0o600);
    }
}
