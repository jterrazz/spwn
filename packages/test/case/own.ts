import { join } from 'node:path';

import { readPackageData } from '../double/src/data.ts';
import type { Folder } from '../double/src/data.ts';

let read: Folder | undefined;

// invariant: the package's data, which it keeps beside its code and shares with the Go oracle: the cases of its
// programs and their grounds, what real runs attested of them, and its ledgers. The package reads the files at the
// path named here (PLAN-TS amendment 43), once, so every machine holds one value of it; a machine takes no other
// folder for the package's, and a copy of this one is not it.

export function packageData(): Folder {
    read ??= readPackageData(join(import.meta.dir, '..', 'systems'), 'packages/test/systems');
    return read;
}
