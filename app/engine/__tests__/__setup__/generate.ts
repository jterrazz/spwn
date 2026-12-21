import { realKernel } from '@spwn/core/engine/system';
import { writeFileSync } from 'node:fs';

import { declared, declaredActs } from '../../declared.ts';
import { actsFile, emitActs } from './acts.ts';
import { emitRefusals, refusalsFile } from './refusals.ts';
import { emitSkill, skillFile, skillPages, skillText } from './skills.ts';
import { emit, generated, pluginsFile } from './stored.ts';
import {
    contributionsFile,
    createFile,
    emitContributions,
    emitCreate,
    emitQuestions,
    programContributions,
    programQuestions,
    questionsFile,
} from './window.ts';

const kernel = realKernel((code) => {
    throw new Error(`the declaration asked to exit ${String(code)}`);
});

// invariant: `make generate` writes the module of the store the engine carries from the store's folder, the acts the
// desktop's process lets through from the pages of the program's declaration, and the create outcome, questions and contributions
// the window imports from the program's declarations, and the page of each brick an agent reads from the calls it
// declares, and nothing else.
const embedded = emit();
writeFileSync(pluginsFile, embedded.plugins);
writeFileSync(generated, embedded.store);
writeFileSync(actsFile, emitActs(declaredActs(kernel)));
writeFileSync(refusalsFile, emitRefusals());
writeFileSync(createFile, emitCreate());
writeFileSync(questionsFile, emitQuestions(programQuestions(kernel)));
writeFileSync(contributionsFile, emitContributions(programContributions()));
const metas = new Map(declared(kernel).map((call) => [call.meta().name, call.meta()]));
for (const page of skillPages()) {
    writeFileSync(skillFile(page), emitSkill(skillText(page), metas));
}
