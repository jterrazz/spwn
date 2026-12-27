import { writeFileSync } from 'node:fs';

import { emit, generated } from './emit.ts';

// invariant: `make generate` writes the module of the shells' templates from their files, and nothing else.
writeFileSync(generated, emit());
