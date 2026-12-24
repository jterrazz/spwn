import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { writesUnknown } from '../../kernel/step/step.ts';
import type { Block } from '../block.ts';
import { Effect, said, writes } from '../plugin.ts';
import type { Step } from '../plugin.ts';

const zone = join(import.meta.dir, '..');
const sources = ['block.ts', 'plugin.ts', 'quote.ts'].map((file) =>
    readFileSync(join(zone, file), 'utf8'),
);
function set(): readonly Step[] {
    return [];
}

function blocks(): readonly Block[] {
    return [];
}

describe('plugin', () => {
    test('testAnEffectIsHeldOnlyWithItsTakingBackEachStepSayingItsWrites', () => {
        // Given - an effect whole, and effects that miss a part
        const undo = [writes('take it back', ['undo'], '.wallpaper')];
        const cases: readonly (readonly [string, Effect, string])[] = [
            ['a whole effect', new Effect({ name: 'wallpaper', set, undo }), ''],
            [
                'no name',
                new Effect({ set, undo }),
                'its name is not lowercase letters, digits and dashes',
            ],
            ['nothing set', new Effect({ name: 'wallpaper', undo }), 'it sets nothing'],
            [
                'no undo',
                new Effect({ name: 'wallpaper', set }),
                'it has no undo: every effect has its taking back',
            ],
            [
                'an undo that runs nothing',
                new Effect({ name: 'wallpaper', set, undo: [writes('nothing', [])] }),
                'its undo, step 1: it says or runs nothing',
            ],
            [
                'an undo that cannot say its writes',
                new Effect({
                    name: 'wallpaper',
                    set,
                    undo: [writesUnknown('run a script', ['bash'], 'a script')],
                }),
                'its undo, step 1: it cannot say what it writes (a script), and a step of an effect says every file it changes',
            ],
        ];

        // Then - each is held, or says why it is not
        expect(cases.map(([does, given]) => [does, given.sound()?.message ?? ''])).toStrictEqual(
            cases.map(([does, , says]) => [does, says]),
        );
    });

    test('an effect of blocks sets no step and takes nothing back by steps', () => {
        // Given - an effect of blocks alone, one that also sets by steps, one that also undoes by steps
        const effects = [
            new Effect({ blocks, name: 'shell' }),
            new Effect({ blocks, name: 'shell', set }),
            new Effect({ blocks, name: 'shell', undo: [writes('undo', ['x'])] }),
        ];

        // Then - the first is held, the two others are not
        expect(effects.map((one) => one.sound()?.message ?? '')).toStrictEqual([
            '',
            'it sets by steps and by blocks: an effect is one or the other',
            'it takes blocks back by steps: the core takes back the blocks it wrote',
        ]);
    });

    test('a step of an effect says its writes, or is refused', () => {
        // Given - a step that says its writes, and one that cannot
        const writing = writes('set it', ['defaults'], '.x');
        const unknown = writesUnknown('run', ['bash'], 'a script');

        // Then - the first is said, the second is refused with why
        expect([said(writing), said(unknown)?.message]).toStrictEqual([
            undefined,
            'it cannot say what it writes (a script), and a step of an effect says every file it changes',
        ]);
    });

    test('the plugin API exports its values, and no other', async () => {
        // Given - every value the two files of the API export
        const given = { ...(await import('../block.ts')), ...(await import('../plugin.ts')) };

        // Then - they are the ones a plugin is written with
        expect(Object.keys(given).toSorted()).toStrictEqual([
            'Block',
            'Effect',
            'api',
            'restartOf',
            'restarts',
            'said',
            'writes',
        ]);
    });

    test('the plugin API imports the step of the kernel alone, and itself', () => {
        // Given - every module the three files import or give again
        const reached = sources.flatMap((source) =>
            [...source.matchAll(/ from '(?<path>[^']+)';/gu)].map((one) => one.groups?.path ?? ''),
        );

        // Then - each is the kernel's step or a file of the plugin API, the restart a default and an effect share among them
        expect(new Set(reached)).toStrictEqual(
            new Set(['../kernel/step/step.ts', './block.ts', './quote.ts', './restart.ts']),
        );
    });
});
