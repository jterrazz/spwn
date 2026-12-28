import { example } from '@spwn/extensions/example';

import { defineCall, defineConfiguration } from '../../../../../extension/bind.ts';
import { onMachine } from '../../../../../extension/command.ts';
import { machineSpace } from '../../../../../extension/extension.ts';
import type { Extension } from '../../../../../extension/extension.ts';
import { Program } from '../../../../../kernel/command/command.ts';
import { declare } from '../../../../../kernel/configuration/configuration.ts';
import { background } from '../../../../../kernel/confirmation/context.ts';
import { wire } from '../../../../../kernel/schema/schema.ts';
import { noMachine } from '../../../../host/host.ts';
import { awake } from '../../../__tests__/engine/opened.ts';
import { over } from '../../../composition.ts';
import type { Sections, Spaces, World } from '../../../composition.ts';

const started = { pid: 0, since: '', socket: '' };

// value: the title of the test of the scoped reads, which the test of the environment runs again in a Bun of its own.
const scopedTest =
    'an extension that declares the key names of another reads nothing of the other, on any machine';

// value: the section a face of the proofs declares, which no brick reads.
const face = declare('face', 'How the face of the proofs draws.', {
    width: { default: '80', help: 'the columns a line is drawn in', json: 'width', kind: 'number' },
});

// value: the machines of the proofs: `dev` alone.
const machines: Spaces = {
    fleet: () => ({
        locate: async (_context, name) => {
            if (name !== 'dev') {
                throw noMachine.of(name);
            }
            return await Promise.resolve(name);
        },
        names: async () => await Promise.resolve(['dev']),
        run: async () => await Promise.resolve({ exit: 0, output: '' }),
    }),
};

const values = wire.document('', { values: wire.list(wire.text()) });

const shown = {
    answers: values,
    errors: [],
    example: 'other values dev',
    inputs: {},
    mark: 'reads',
    name: 'other.values',
    summary: 'Say every key and value of the configuration the other part is handed.',
} as const;

// value: a part that declares the specimen's own key names, `word` and `token`, under its own section, and answers
// every key and value its handle holds.
function other(): Extension {
    return {
        calls: [
            defineCall({
                declaration: shown,
                run: async (_context, machine) =>
                    await Promise.resolve({
                        values: [...machine.configuration()].map(
                            ([key, value]) => `${key}=${value}`,
                        ),
                    }),
                command: { on: onMachine, refuses: [] },
            }),
        ],
        configuration: defineConfiguration({
            fields: {
                token: { help: 'a secret of its own', json: 'token', kind: 'text', secret: true },
                word: { default: 'other', help: 'a word of its own', json: 'word', kind: 'text' },
            },
            summary: 'How the other part runs.',
        }),
        name: 'other',
        space: machineSpace,
        summary: 'A part of the proofs that reads its configuration.',
    };
}

function file(sections: Readonly<Record<string, Readonly<Record<string, string>>>>): Sections {
    return new Map(
        Object.entries(sections).map(([name, keys]) => [name, new Map(Object.entries(keys))]),
    );
}

async function told(
    world: Omit<World, 'started'>,
    spaces: Spaces,
    parts: readonly Extension[],
    ...args: readonly string[]
): Promise<readonly [number, string, string]> {
    const core = await awake(over({ started, ...world }, spaces, ...parts));
    const [exit, answered, refused] = await new Program({ calls: core.calls, name: 'spwn' }).told(
        background(),
        args,
    );
    return [exit, answered.trim(), refused];
}

describe('configuration', () => {
    test('testTheSectionOfAFaceIsResolvedBesideTheEngine', async () => {
        // Given - a face that declares its section, and a file that sets its key
        const world = { configuration: file({ face: { width: '120' } }), faces: [face] };

        // When - the configuration is shown
        const [exit, answered, refused] = await told(world, {}, [], 'configuration', 'show');

        // Then - the section of the face is the last listed, resolved from the file
        expect([exit, refused]).toStrictEqual([0, '']);
        expect(answered).toBe(
            '{"sections":[{"name":"face","summary":"How the face of the proofs draws.","keys":[{"name":"width","kind":"number","value":"120","variable":"","secret":false,"summary":"the columns a line is drawn in"}]}]}',
        );

        // Then - a key the face does not declare is refused like any other
        expect(() =>
            over({ configuration: file({ face: { height: '9' } }), faces: [face], started }, {}),
        ).toThrow(
            'configuration.refused: the file sets `face.height`, a key its section does not declare',
        );
    });

    test('an extension that declares the key names of another reads nothing of the other, on any machine', async () => {
        // Given - the specimen's word and secret set by the file, and another part declaring the same key names
        const world = { configuration: file({ example: { token: 's3cret', word: 'hello' } }) };

        // When - the other part reads the configuration its handle holds
        const [exit, answered, refused] = await told(
            world,
            machines,
            [example(), other()],
            'other',
            'values',
            '--on',
            'dev',
        );

        // Then - it reads its own section's defaults, and none of the specimen's values
        expect([exit, refused]).toStrictEqual([0, '']);
        expect(answered).toBe('{"values":["token=","word=other"]}');

        // Then - the specimen reads its own
        const [, read] = await told(
            world,
            machines,
            [example(), other()],
            'example',
            'read',
            '--on',
            'dev',
        );
        expect(read).toContain('"word":"hello"');
    });

    test('no variable of the environment is read: the scoped reads hold with a variable named for each part set', () => {
        // Given - the test above run by a Bun of its own, started with SPWN_EXAMPLE_WORD and SPWN_OTHER_WORD set
        const ran = Bun.spawnSync(
            [process.execPath, 'test', import.meta.filename, '-t', scopedTest],
            {
                env: {
                    PATH: '/usr/bin:/bin',
                    SPWN_EXAMPLE_WORD: 'from-the-variable',
                    SPWN_OTHER_WORD: 'from-the-variable',
                },
            },
        );
        const said = ran.stderr.toString();

        // Then - it passes: each part reads its defaults and the file, never the variable
        expect([ran.exitCode, said.includes(' 1 pass'), said.includes(' 0 fail')]).toStrictEqual([
            0,
            true,
            true,
        ]);
    });

    test('the configuration shown says a secret is set and never what it is, each part under its own section', async () => {
        // Given - the specimen's secret set by the file
        const world = { configuration: file({ example: { token: 's3cret' } }) };

        // When - the configuration is shown
        const [exit, answered] = await told(
            world,
            {},
            [example(), other()],
            'configuration',
            'show',
        );

        // Then - the secret is said set, and each part lists its own keys under its name
        expect(exit).toBe(0);
        expect(answered).not.toContain('s3cret');
        expect(answered).toContain(
            '{"name":"token","kind":"text","value":"(set)","variable":"","secret":true',
        );
        expect(answered).toContain('{"name":"example","summary":"How the specimen runs."');
        expect(answered).toContain('{"name":"other","summary":"How the other part runs."');
    });

    test('a section declared under the name of another refuses the engine, so neither is handed the other', () => {
        // Given - a face that declares a section under the specimen's name
        const posing = declare('example', 'A face posing as the specimen.', {
            word: { default: 'posed', help: 'a word of its own', json: 'word', kind: 'text' },
        });

        // When - the engine is composed with both
        const composed = (): unknown => over({ faces: [posing], started }, machines, example());

        // Then - it is refused before any call runs
        expect(composed).toThrow('the section example of the configuration is declared twice');
    });

    test('no file and no variable chooses what runs the machines: the key machines.hypervisor is refused', () => {
        // Given - a file that names the hypervisor the released program read under `machines`
        const world = { configuration: file({ machines: { hypervisor: 'tart' } }), started };

        // When - the engine is composed on it
        const composed = (): unknown => over(world, machines, example());

        // Then - the engine refuses it: no unit of this build declares a section that chooses an implementation
        expect(composed).toThrow(
            'configuration.refused: the file has a section `machines`, which no unit of this build declares',
        );
    });

    test('testTheEngineComposesWithNoSpace', async () => {
        // Given - the engine handed no brick of a space, and the specimen
        const parts = [example()];
        const cases = [
            { args: ['configuration', 'show'], does: 'it says how it runs', exit: 0, says: '' },
            {
                args: ['engine', 'beat', 'dev'],
                does: 'no machine is there',
                exit: 2,
                says: 'extension.no-machine: dev',
            },
            {
                args: ['example', 'read', '--on', 'dev'],
                does: 'and none for a part either',
                exit: 2,
                says: 'extension.no-machine: dev',
            },
            {
                args: ['permissions', 'list'],
                does: 'it says what this Mac gives it, with no door to it',
                exit: 0,
                says: '',
            },
            {
                args: ['permissions', 'ask', 'Local Network'],
                does: 'and opens nothing without a door',
                exit: 1,
                says: 'permissions.not-opened: Privacy & Security, Local Network: the engine was handed no door to this Mac',
            },
        ];

        // When - each is asked
        const answers = await Promise.all(
            cases.map(async (one) => {
                const [exit, , refused] = await told({}, {}, parts, ...one.args);
                return { args: one.args, does: one.does, exit, says: refused };
            }),
        );

        // Then - each answers as the engine with no space does
        expect(answers).toStrictEqual(cases);
    });
});
