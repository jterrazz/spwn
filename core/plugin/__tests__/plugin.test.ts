import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { writesUnknown } from '../../kernel/step/step.ts';
import * as plugin from '../plugin.ts';
import { Block, Effect, said, writes } from '../plugin.ts';
import type { Step } from '../plugin.ts';

const zone = join(import.meta.dir, '..');
const source = readFileSync(join(zone, 'plugin.ts'), 'utf8');
const api = readFileSync(join(zone, 'api.txt'), 'utf8');

// value: what `plugin.go` declares of the plugin API, by its Go names: the rest of `api.txt`, the manifest, is
// T3-API's to port (PLAN-TS amendment 49).
const ported = ['API', 'Block', 'Effect', 'Said', 'Step', 'Writes'];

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
    const at = source.indexOf(`export class ${name} {`);
    const body = source.slice(at, source.indexOf('\n}\n', at));
    return [...body.matchAll(/^ {4}readonly (?<name>\w+)\??:/gmu)].map((one) => one.groups?.name ?? '');
}

describe('plugin', () => {
    test('testAnEffectIsHeldOnlyWithItsTakingBackEachStepSayingItsWrites', () => {
        // Given - an effect whole, and effects that miss a part
        const set = (): readonly Step[] => [];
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
        // Given - effects of blocks
        const blocks = (): readonly Block[] => [];

        // Then - one of blocks alone is held, one that also sets or undoes by steps is not
        expect(
            [
                new Effect({ blocks, name: 'shell' }),
                new Effect({ blocks, name: 'shell', set: () => [] }),
                new Effect({ blocks, name: 'shell', undo: [writes('undo', ['x'])] }),
            ].map((one) => one.sound()?.message ?? ''),
        ).toStrictEqual([
            '',
            'it sets by steps and by blocks: an effect is one or the other',
            'it takes blocks back by steps: the core takes back the blocks it wrote',
        ]);
    });

    test('a block lands in a clean file of the home, outside Spwn own folders, closed to others, with lines', () => {
        // Given - a sound block, and blocks that each break one rule
        const sound = { comment: '#', file: '.zshrc', lines: ['export A=1'], mode: 0o600 };
        const cases: readonly (readonly [Partial<Block>, string])[] = [
            [{}, ''],
            [{ file: '.config/spwn-next.bak/rc' }, ''],
            [{ file: '' }, 'its file "" is no clean path from the home'],
            [{ file: '/etc/zshrc' }, 'its file "/etc/zshrc" is no clean path from the home'],
            [{ file: 'a/../b' }, 'its file "a/../b" is no clean path from the home'],
            [{ file: 'a/' }, 'its file "a/" is no clean path from the home'],
            [{ file: '..' }, 'its file ".." is no clean path from the home'],
            [{ file: '../x' }, 'its file "../x" is no clean path from the home'],
            [{ file: '.spwn' }, 'its file .spwn is in a folder Spwn keeps its own files in'],
            [
                { file: '.config/spwn-next/rc' },
                'its file .config/spwn-next/rc is in a folder Spwn keeps its own files in',
            ],
            [
                { mode: 0o644 },
                'its file .zshrc takes the mode 644, and a file a setting makes is its user\'s to read and write alone',
            ],
            [
                { mode: 0o400 },
                'its file .zshrc takes the mode 400, and a file a setting makes is its user\'s to read and write alone',
            ],
            [
                { mode: 0o1600 },
                'its file .zshrc takes the mode 1600, and a file a setting makes is its user\'s to read and write alone',
            ],
            [{ comment: '' }, 'its file .zshrc has no comment to mark a block with'],
            [{ lines: [] }, 'its block in .zshrc holds no line'],
            [{ lines: ['a\rb'] }, 'a line of its block in .zshrc holds a line end'],
        ];

        // Then - each is sound, or says why it is not
        expect(
            cases.map(([given]) => new Block({ ...sound, ...given }).sound()?.message ?? ''),
        ).toStrictEqual(cases.map(([, says]) => says));
    });

    test('a step of an effect says its writes, or is refused', () => {
        // Then - a step that says its writes is said, one that cannot is refused with why
        expect([
            said(writes('set it', ['defaults'], '.x')),
            said(writesUnknown('run', ['bash'], 'a script'))?.message,
        ]).toStrictEqual([
            undefined,
            'it cannot say what it writes (a script), and a step of an effect says every file it changes',
        ]);
    });

    test('the port gives what plugin.go declares of api.txt, by the same names, and says its number', () => {
        // Then - the number is the one api.txt says
        expect(api).toContain(`const API = ${String(plugin.api)}\n`);
        expect(plugin.api).toBe(7);

        // Then - each name api.txt declares for plugin.go is given, a value in camelCase and a type by its own name
        expect(ported.map((name) => declared(name).length > 0)).toStrictEqual(
            ported.map(() => true),
        );
        expect(Object.keys(plugin).toSorted()).toStrictEqual([
            'Block',
            'Effect',
            'api',
            'said',
            'writes',
        ]);
        expect(source).toContain('export type Step = ');

        // Then - the fields of its two structs are the fields of the port's two classes
        expect(['Block', 'Effect'].map((name) => portedFields(name))).toStrictEqual(
            ['Block', 'Effect'].map((name) => fieldsOf(declared(name))),
        );
    });

    test('the plugin API imports the step of the kernel alone, as the Go does', () => {
        // Then - its one import is the kernel's step
        expect([...source.matchAll(/ from '(?<path>[^']+)';/gu)].map((one) => one.groups?.path)).toStrictEqual(
            ['../kernel/step/step.ts'],
        );
    });
});
