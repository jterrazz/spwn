import { realKernel } from '@spwn/core/engine/system';
import { writeFileSync } from 'node:fs';

import { declaredActs } from '../../declared.ts';
import { actsFile, emitActs } from './acts.ts';
import { emit, generated } from './stored.ts';
import {
    contributionsFile,
    emitContributions,
    emitQuestions,
    programContributions,
    programQuestions,
    questionsFile,
} from './window.ts';

const kernel = realKernel((code) => {
    throw new Error(`the declaration asked to exit ${String(code)}`);
});

// invariant: `make generate` writes the module of the store the engine carries from the store's folder, the acts the
// desktop's process lets through from the pages of the program's declaration, and the questions and the contributions
// the window imports from the program's declarations, and nothing else.
writeFileSync(generated, emit());
writeFileSync(actsFile, emitActs(declaredActs(kernel)));
writeFileSync(questionsFile, emitQuestions(programQuestions(kernel)));
writeFileSync(contributionsFile, emitContributions(programContributions()));
