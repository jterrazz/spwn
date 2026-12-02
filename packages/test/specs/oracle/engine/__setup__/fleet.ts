import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { packageData } from '../../../../case/own.ts';
import { bin } from '../../../../double/src/bin.ts';
import type { Bin } from '../../../../double/src/bin.ts';
import { macOS } from '../../../../double/src/held-systems.ts';
import { RefusedError } from '../../../../double/src/refused.ts';
import { mirrored } from './mirror.ts';

const standIn = join(import.meta.dir, 'own-tart.ts');

// value: the image a fleet a story owns is made from: one machine of the system's `tart`, stopped, under the name
// `base`, with a configuration as tart 2.42.0 writes one for Linux.

export const image = 'base';

const configuration = `{
  "arch" : "arm64",
  "cpuCount" : 4,
  "cpuCountMin" : 4,
  "diskFormat" : "raw",
  "display" : {
    "height" : 768,
    "width" : 1024
  },
  "macAddress" : "6a:ba:40:14:85:bc",
  "machineIdentifier" : "YnBsaXN0MDDRAQJUVVVJRE8QELwwwJI7fEVlkJU9XiqmtloICxAAAAAAAAABAQAAAAAAAAADAAAAAAAAAAAAAAAAAAAAIw==",
  "memorySize" : 4294967296,
  "memorySizeMin" : 4294967296,
  "os" : "linux",
  "version" : 1
}`;

// value: what an engine of a fleet a story owns is handed beside its HOME and PATH: its hypervisor is its own `tart`.

export const ownHypervisor = { SPWN_MACHINES_HYPERVISOR: 'tart' };

// value: the places in a home the engine reads its own fleet from, as core/kernel/configuration/place.go and
// core/machine/hypervisor/internal/infrastructure/tart/installed.go draw them, and the marker its owner makes.

const marker = '.config/spwn-next/own-machines';
const data = '.local/share/spwn-next';
const program = `${data}/tart/tart.app/Contents/MacOS/tart`;
const sum = `${data}/tart/tart.sum`;

function laid(home: string, file: string, content: string | Uint8Array, mode: number): void {
    const at = join(home, file);
    mkdirSync(join(at, '..'), { mode: 0o700, recursive: true });
    writeFileSync(at, content, { mode });
}

// invariant: a fleet a story owns is a bin of a Mac whose engine runs machines of its own: the home holds its
// owner's marker, the engine's own `tart` is the system's (a program of the system it runs on, owned by the account,
// closed to others, with the sum recorded at its place), and the system's `tart` holds one stopped image. Every run of
// that `tart` is the system's, so a run no case proved fails the story at `close`, as any run of a bin does.

export async function fleet(): Promise<Bin> {
    const owned = await bin(macOS(packageData()), {
        ground: { [`.tart/vms/${image}/config.json`]: configuration },
    });
    const built = join(owned.folder, 'own-tart');
    const build = Bun.spawnSync(
        [process.execPath, 'build', '--compile', standIn, '--outfile', built],
        { stderr: 'pipe', stdout: 'ignore' },
    );
    if (build.exitCode !== 0) {
        throw new RefusedError(
            `the engine's tart of a bin was not built: ${build.stderr.toString()}`,
        );
    }
    const bytes = readFileSync(built);
    laid(owned.home, marker, '', 0o600);
    laid(owned.home, program, bytes, 0o700);
    laid(owned.home, sum, new Bun.CryptoHasher('sha256').update(bytes).digest('hex'), 0o600);
    mirrored(owned.folder);
    return owned;
}
