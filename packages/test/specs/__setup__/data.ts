import { join } from 'node:path';

import { loadPackageData } from '../../double/src/data.ts';
import type { Folder } from '../../double/src/data.ts';

let read: Folder | undefined;

// invariant: the package's data, which it shares with the Go oracle at `specs/systems/`: the cases of its programs and
// their grounds, what real runs attested of them, and its ledgers. The package reads the files at the path named here
// (PLAN-TS amendment 43), once, so every machine holds one value of it; a machine takes no other folder for the
// package's, and a copy of this one is not it.

export function packageData(): Folder {
    read ??= loadPackageData(
        join(import.meta.dir, '..', '..', '..', '..', 'specs', 'systems'),
        'specs/systems',
    );
    return read;
}
