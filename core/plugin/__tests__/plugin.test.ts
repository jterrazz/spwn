import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { writesUnknown } from '../../kernel/step/step.ts';
import type { Block } from '../block.ts';
import { Effect, api as number, said, writes } from '../plugin.ts';
import type { Step } from '../plugin.ts';

const zone = join(import.meta.dir, '..');
const sources = ['block.ts', 'plugin.ts', 'quote.ts'].map((file) =>
    readFileSync(join(zone, file), 'utf8'),
);
// value: the surface the Go wrote of the plugin API, frozen where the port keeps the Go's lists.
const api = readFileSync(join(zone, '../../specs/port/api/plugin.txt'), 'utf8');

// value: what `plugin.go` declares of the plugin API, by its Go names: the rest of the Go's surface, the manifest, is
// T3-API's to port (PLAN-TS amendment 49).
const ported = ['API', 'Block', 'Effect', 'Said', 'Step', 'Writes'];

function set(): readonly Step[] {
    return [];
}

function blocks(): readonly Block[] {
    return [];
}

// value: the line of `api.txt` that declares one of the names `plugin.go` gives, with the body of a struct; none for
// a name it does not declare.
function declared(name: string): string {
    const at = api.search(new RegExp(String.raw`^(?:const|func|type) ${name}\b`, 'mu'));
    if (at === -1) {
        return '';
    }
    const rest = api.slice(at);
    return rest.slice(0, rest.indexOf(rest.startsWith(`type ${name} struct`) ? '\n}' : '\n'));
}

function fieldsOf(declaration: string): readonly string[] {
    return [...declaration.matchAll(/^\t(?<name>\w+)\t/gmu)].map((one) =>
        (one.groups?.name ?? '').replace(/^[A-Z]/u, (letter) => letter.toLowerCase()),
    );
}

function portedFields(name: string): readonly string[] {
    const source = sources.find((one) => one.includes(`export class ${name} {`)) ?? '';
    const at = source.indexOf(`export class ${name} {`);
    const body = source.slice(at, source.indexOf('\n}\n', at));
    return [...body.matchAll(/^ {4}readonly (?<name>\w+)\??:/gmu)].map(
        (one) => one.groups?.name ?? '',
    );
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

    test('the port gives what plugin.go declares of api.txt, by the same names, and its number', async () => {
        // Given - every value the two files of the port export
        const given = { ...(await import('../block.ts')), ...(await import('../plugin.ts')) };

        // Then - the number is the one the port gives, where the Go said 7, and each name plugin.go declares is the Go's
        expect([number, api.includes('const API = 7\n')]).toStrictEqual([14, true]);
        expect(ported.filter((name) => declared(name) === '')).toStrictEqual([]);

        // Then - the values are those names in camelCase, a struct written as a class, the type again, and two fields more
        expect(Object.keys(given).toSorted()).toStrictEqual([
            'Block',
            'Effect',
            'api',
            'restartOf',
            'restarts',
            'said',
            'writes',
        ]);
        expect(['Block', 'Effect'].map((name) => portedFields(name))).toStrictEqual([
            fieldsOf(declared('Block')),
            [...fieldsOf(declared('Effect')), 'admin', 'thisMac'],
        ]);
    });

    test('the plugin API imports the step of the kernel alone, as the Go does, and itself', () => {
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
