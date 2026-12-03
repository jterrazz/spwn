import { writeFileSync } from 'node:fs';

import { emit, generated } from './stored.ts';

// invariant: `make generate` writes the module of the store the engine carries from the store's folder, and nothing else.
writeFileSync(generated, emit());
