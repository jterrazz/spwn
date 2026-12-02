import { join } from 'node:path';

// value: the data the package shares with the Go oracle, at the root of the repository: the cases of its programs,
// what real runs attested of them, and its ledgers, which `make oracle-shared` copies where the oracle reads them.

export const kitFolder = join(import.meta.dir, '..', '..', 'specs', 'systems');

// value: the package's own source, whose models a check holds apart from one another.

export const sourceFolder = import.meta.dir;
