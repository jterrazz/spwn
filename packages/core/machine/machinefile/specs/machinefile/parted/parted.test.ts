import { settled } from '@spwn/test/double';

import { witnessOf } from '../../../../../engine/host/told.ts';
import { defineKey, Key } from '../../../../../extension/key.ts';
import { progressingOn } from '../../../../../kernel/call/progress.ts';
import { named } from '../../../../../kernel/confirmation/confirmation.ts';
import { background, recordedPart, recording } from '../../../../../kernel/confirmation/context.ts';
import { writes } from '../../../../../kernel/step/step.ts';
import {
    greeting,
    imaged,
    listOfWords,
    machineOf,
    projectOf,
    shownDigest,
    words,
} from '../../../__tests__/machinefile/proofs.ts';
import { compose } from '../../../composition.ts';

// value: a key that tells the witness of the plan the plugin of each step but its first, as the plugins key does, whose
// first step refreshes a manager's lists and is of none.
const about = new Key(
    defineKey({
        name: 'about',
        plan: async (context, _machine, wanted: readonly string[]) => {
            const steps = wanted.map((word) => writes(`say ${word}`, ['say', word]));
            for (const [at, step] of steps.entries()) {
                witnessOf(context)?.owned(step, `@spwn/${wanted[at] ?? ''}`);
            }
            return await Promise.resolve([writes('refresh', ['say', 'done']), ...steps]);
        },
        wanted: listOfWords,
    }),
);

const asking = { machinefile: 'Machinefile', only: null, phase: '', remove: '' };

async function ground(file: string) {
    const project = await projectOf({ Machinefile: file });
    const part = compose(project.files, [about, greeting, words, imaged], undefined);
    const dev = machineOf('dev', part);
    const applies = (part.calls ?? [])
        .map((bound) => bound(dev))
        .find((one) => one.meta().name === 'machinefile.apply');
    const saidBy = async (asked: { only?: string; phase?: string; remove?: string } = {}) => {
        const told: string[] = [];
        const context = recording(background(), 'machinefile.apply');
        const on = progressingOn(named(context, 'dev'), {
            measure: () => undefined,
            part: (name) => {
                told.push(name);
            },
            step: () => undefined,
        });
        const worded = (seen: null | string) => JSON.stringify({ ...asking, ...asked, seen });
        const refused = await applies
            ?.invoke(named(background(), 'dev'), worded(null))
            .then(() => '')
            .catch((error: unknown) => (error instanceof Error ? error.message : ''));
        await applies?.invoke(on, worded(shownDigest(refused ?? '')));
        return { recorded: recordedPart(context), told };
    };
    return { dev, project, saidBy };
}

describe('parted', () => {
    afterEach(settled);

    test.each([
        [undefined, 'whole', 4],
        ['about', '@spwn/a,@spwn/b', 3],
        ['greeting', 'greeting', 1],
        ['about,greeting', '@spwn/a,@spwn/b,greeting', 4],
    ])('an apply of the rows %s says it did %s', async (only, part, ran) => {
        // Given - a file of a key about its items and of one that names none
        const { dev, saidBy } = await ground('about: [b, a]\ngreeting: hello\n');

        // When - those rows are applied
        const said = await saidBy(only === undefined ? {} : { only });

        // Then - its line and its operation say the same part
        expect(said).toStrictEqual({ recorded: part, told: [part] });
        expect(dev.ran).toHaveLength(ran);
    });

    test('an apply that takes back or of another phase says no part, so no time is made of it', async () => {
        // Given - a word applied, then taken out of the file, beside a key of what an image bakes
        const { project, saidBy } = await ground('words: [a]\nbaked: hi\n');
        await saidBy({ only: 'words' });
        project.lay('Machinefile', 'words: []\nbaked: hi\n');

        // When - the word is taken back, and the image phase applied
        const back = await saidBy({ remove: 'true' });
        const baked = await saidBy({ phase: 'image' });

        // Then - nothing is said of how much either did
        expect([back, baked]).toStrictEqual([
            { recorded: undefined, told: [] },
            { recorded: undefined, told: [] },
        ]);
    });
});
