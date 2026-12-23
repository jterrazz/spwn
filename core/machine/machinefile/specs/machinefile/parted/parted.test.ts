import { settled } from '@spwn/test/double';

import { defineKey, Key } from '../../../../../extension/key.ts';
import { progressingOn } from '../../../../../kernel/call/progress.ts';
import { named } from '../../../../../kernel/confirmation/confirmation.ts';
import { background, recordedPart, recording } from '../../../../../kernel/confirmation/context.ts';
import { writes } from '../../../../../kernel/step/step.ts';
import { compose } from '../../../composition.ts';
import {
    greeting,
    imaged,
    listOfWords,
    machineOf,
    projectOf,
    shownDigest,
    words,
} from '../__setup__/proofs.ts';

// value: a key each step of which is about the word it says, as the plugins key is about its plugins.
const about = new Key(
    defineKey({
        name: 'about',
        plan: async (_context, _machine, wanted: readonly string[]) =>
            await Promise.resolve(
                wanted.map((word) => writes(`say ${word}`, ['say', word]).of(`@spwn/${word}`)),
            ),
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
        const refused = await applies?.invoke(named(background(), 'dev'), worded(null)).then(
            () => '',
            (error: unknown) => (error instanceof Error ? error.message : ''),
        );
        await applies?.invoke(on, worded(shownDigest(refused ?? '')));
        return { recorded: recordedPart(context), told };
    };
    return { dev, project, saidBy };
}

describe('parted', () => {
    afterEach(settled);

    test.each([
        [undefined, 'whole', 3],
        ['about', '@spwn/a,@spwn/b', 2],
        ['greeting', 'greeting', 1],
        ['about,greeting', '@spwn/a,@spwn/b,greeting', 3],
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
