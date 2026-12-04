import { realKernel } from '@spwn/core/engine/system';
import { writeFileSync } from 'node:fs';

import { declaredActs } from '../../declared.ts';
import { actsFile, emitActs } from './acts.ts';
import { emit, generated } from './stored.ts';

// invariant: `make generate` writes the module of the store the engine carries from the store's folder, and the acts
// the desktop's process lets through from the pages of the program's declaration, and nothing else.
writeFileSync(generated, emit());
writeFileSync(actsFile, emitActs(declaredActs(realKernel((code) => process.exit(code)))));
