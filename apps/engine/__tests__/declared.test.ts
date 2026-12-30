import { realKernel } from '@spwn/core/engine/system';
import { FailureError } from '@spwn/core/kernel/failure/failure';
import { heldFolder } from '@spwn/test/run';
import { readFileSync, rmSync } from 'node:fs';

import { declared, declaredActs } from '../declared.ts';
import { anew, composing } from '../shipped.ts';
import { actsFile, emitActs } from './support/acts.ts';
import { entry } from './support/entry.ts';
import { emitRefusals, refusalsFile } from './support/refusals.ts';
import { emitSkill, skillPages, skillText } from './support/skills.ts';
import {
    contributionsFile,
    createFile,
    emitContributions,
    emitCreate,
    emitQuestions,
    programContributions,
    programQuestions,
    questionsFile,
} from './support/window.ts';

function refusals() {
    // Given - the failure codes shared with the desktop
    const shipped = readFileSync(refusalsFile, 'utf8');

    // Then - the entire desktop catalogue matches the declared refusals
    expect(shipped).toBe(emitRefusals());
}

const homes: string[] = [];

afterAll(() => {
    for (const home of homes) {
        rmSync(home, { force: true, recursive: true });
    }
});

const kernel = realKernel((code) => {
    throw new Error('the process was asked to end', { cause: code });
});

// value: a value whose every function, at any depth, writes its path in `opened` before it is run: the kernel a
// declaration is composed over, as a recorder.
function recorder<Value extends object>(of: Value, at: string, opened: string[]): Value {
    return new Proxy(of, {
        get: (target, key, receiver): unknown => {
            const value: unknown = Reflect.get(target, key, receiver);
            const name = `${at}${String(key)}`;
            if (typeof value === 'function') {
                return (...given: unknown[]): unknown => {
                    opened.push(name);
                    return Reflect.apply(value, target, given);
                };
            }
            return typeof value === 'object' && value !== null
                ? recorder(value, `${name}.`, opened)
                : value;
        },
    });
}

// value: the names of the calls the shipped composition composes for a home of the proof's own, started in that home
// as its project.
async function shippedIn(): Promise<readonly string[]> {
    const home = heldFolder('d');
    homes.push(home);
    const shipping = { cwd: home, executable: entry, home, kernel, mac: false };
    const made = anew(shipping);
    const core = await composing(shipping, made, made.world, Promise.resolve([]));
    if (core instanceof FailureError) {
        throw core;
    }
    return core.calls.map((handler) => handler.meta().name).toSorted();
}

function generatedPages(): void {
    // Given - the declared engine calls and the pages distributed with the program
    const metas = new Map(declared(kernel).map((call) => [call.meta().name, call.meta()]));
    const pages = skillPages();

    // When - render the Library page from the current declarations
    const library = emitSkill(skillText('packages/primitives/library/skill/SKILL.md'), metas);

    // Then - each family is present, every page is current and the Library explains how clones are read
    expect(library).toContain('dirty: not counted');
    expect(library).toContain('at the commit its HEAD named when it was added');
    expect(emitSkill(library, metas)).toBe(library);

    expect(
        pages.filter((page) => skillText(page) !== emitSkill(skillText(page), metas)),
    ).toStrictEqual([]);
    const required = [
        'packages/core/machine/machine/skill/SKILL.md',
        'packages/extensions/machines/accounts/skill/SKILL.md',
        'packages/primitives/library/skill/SKILL.md',
    ];
    expect(required.filter((page) => !pages.includes(page))).toStrictEqual([]);
}

describe('declared', () => {
    test('the calls the program declares are the ones the shipped engine composes in a project, each once', async () => {
        // Given - the calls the shipped composition composes in a project
        const shipped = await shippedIn();

        // When - the program's calls are declared, nothing opened
        const metas = declared(kernel).map((handler) => handler.meta());
        const names = metas.map((meta) => meta.name);
        const digests = metas.filter((meta) => meta.confirms && 'seen' in meta.declared);

        // Then - the same calls, none twice, the program's beside the core's and the extensions'
        expect(
            metas
                .filter((meta) => meta.shows?.() === true)
                .map((meta) => meta.name)
                .toSorted(),
        ).toStrictEqual(['machinefile.apply', 'machinefile.update', 'machines.rebuild']);
        expect(digests.map((meta) => meta.name).toSorted()).toStrictEqual([
            'machinefile.apply',
            'machinefile.update',
            'plugins.install',
            'plugins.remove',
            'settings.unset',
        ]);
        expect(names.toSorted()).toStrictEqual([...shipped]);
        expect(new Set(names).size).toBe(names.length);
        expect(
            ['journal.show', 'library.list', 'machines.list', 'ports.list'].filter(
                (one) => !names.includes(one),
            ),
        ).toStrictEqual([]);
    });

    test('every act that takes the name of a secret, or changes the vault, is declared to name one', () => {
        // Given - the acts of the whole program
        const acts = declared(kernel)
            .map((handler) => handler.meta())
            .filter((meta) => meta.plans || meta.confirms || meta.acts);

        // When - those that can name a secret are kept, then those declared to
        const naming = acts.filter(
            (meta) =>
                meta.name.startsWith('vault.') ||
                meta.inputs.some((one) => /secret/u.test(`${one.name} ${one.help}`)),
        );
        const said = acts.filter((meta) => meta.secret === true);

        // Then - they are the same, so no line of a new one reaches another device with its names
        expect(said.map((meta) => meta.name)).toStrictEqual(naming.map((meta) => meta.name));
        expect(said.length).toBeGreaterThan(0);
    });

    test('a declaration of the program opens nothing: no verb of its kernel and no door of its grounds is asked', async () => {
        // Given - a kernel and a door that record every verb and every door asked of them
        const opened: string[] = [];
        const door = async (name: string): Promise<never> => {
            opened.push(`door ${name}`);
            return await Promise.reject(new Error(`the door ${name} was asked`));
        };

        // When - the program's calls are declared over them, and every promise of the turn has settled
        const names = declared(recorder(kernel, '', opened), door).map(
            (handler) => handler.meta().name,
        );
        await Bun.sleep(0);

        // Then - the program's calls are declared, and nothing was asked of the kernel or of a door
        expect([names.length > 0, opened]).toStrictEqual([true, []]);
    });

    test('the acts the desktop’s process lets through are the ones the pages of the program declare, as generated', () => {
        // Given - the file next.rs includes, and what the program's declaration generates
        const written = readFileSync(actsFile, 'utf8');

        // Then - the file is what its source generates: a page's act added and not generated again is red here
        expect(written).toBe(emitActs(declaredActs(kernel)));
    });

    test('the acts of the program are its core parts’ and its extensions’, each once', () => {
        // Given - the kernel of this process, under a declaration that opens nothing
        const under = kernel;

        // When - the program's acts are declared
        const acts = declaredActs(under);

        // Then - an act of the core's parts, of the extensions and of the Library are there, none twice, in name order
        expect(
            [
                'library.copy',
                'library.new',
                'machinefile.apply',
                'needs.fix',
                'sources.add',
                'storage.erase',
            ].filter((one) => !acts.includes(one)),
        ).toStrictEqual([]);
        expect([...new Set(acts)].toSorted()).toStrictEqual([...acts]);
    });

    test('each act is listed once, in the order of its name, as the file next.rs includes', () => {
        // Given - acts given out of order and twice
        const given = ['one.b', 'two.a', 'one.a', 'two.a'];

        // Then - they are written once each, sorted, counted in the array's type
        expect(emitActs(given)).toBe(
            [
                '// value: the calls a button of a page of the program makes, the acts the desktop asks of the engine; written by',
                '// `make generate` from the pages the program lists.',
                'pub const ACTS: [&str; 3] = [',
                '    "one.a",',
                '    "one.b",',
                '    "two.a",',
                '];',
                '',
            ].join('\n'),
        );
    });

    test(
        'the page each brick gives an agent says its calls as the program declares them, as generated',
        generatedPages,
    );

    test('machine help distinguishes a closed command and a session from ordinary calls', () => {
        // Given - the calls declared by this build
        const metas = new Map(declared(kernel).map((call) => [call.meta().name, call.meta()]));

        // Then - confirmation cannot open rebuild and JSON cannot wrap SSH output
        const machines = emitSkill(
            skillText('packages/core/machine/machine/skill/SKILL.md'),
            metas,
        );
        expect(machines).toContain('Accepted for compatibility only. Rebuild always refuses.');
        expect(machines).toContain('SSH passes through its streams and exit status');
    });

    test('the window recognizes the failure codes the program declares', refusals);

    test('the window recognises the kept machine by the generated contract code', () => {
        // Given - the create outcome the desktop reads
        const written = readFileSync(createFile, 'utf8');

        // Then - it matches the failure mode declared by the engine
        expect(written).toBe(emitCreate());
    });

    test('the questions the window says are the ones the program declares, as generated', () => {
        // Given - the file the window imports, and what the program's declarations generate
        const written = readFileSync(questionsFile, 'utf8');

        // Then - the file is what its source generates: a question added to a declaration and not generated is red here
        expect(written).toBe(emitQuestions(programQuestions(kernel)));
    });

    test('the contributions the window draws are the program’s extensions, as generated', () => {
        // Given - the file the window imports, and what the program's list generates
        const written = readFileSync(contributionsFile, 'utf8');

        // Then - the file is what its source generates
        expect(written).toBe(emitContributions(programContributions()));
    });

    test('the program’s questions are its extensions’ and its core bricks’, of calls it declares alone', () => {
        // Given - the program's questions, as its declarations say them
        const questions = programQuestions(kernel);

        // Then - a core brick's, an extension's, and none of a call the program does not declare
        expect([
            questions['machines.delete']?.title,
            questions['storage.erase']?.title,
            questions['machines.burn'],
        ]).toStrictEqual(['Delete this machine?', 'Erase the data of this plugin?', undefined]);
        expect(Object.keys(questions).toSorted()).toStrictEqual(Object.keys(questions));
    });

    test('a question is written in the quotes that need no escape, and each in the order of its call', () => {
        // Given - two questions out of order, one whose words hold an apostrophe
        const given = {
            'two.a': { detail: 'It goes.', loses: 'Nothing.', title: 'Go?' },
            'one.a': { detail: "The machine's disk.", loses: 'All "of" it.', title: 'Erase?' },
        };

        // Then - sorted by call, a text with an apostrophe in double quotes
        expect(emitQuestions(given)).toBe(
            [
                "import type { Question } from '@spwn/core/extension/display';",
                '',
                '/** The question each call that asks says before it runs, by the name of the call; written by `make generate` from the declarations. */',
                'export const questions: Readonly<Record<string, Question>> = {',
                "    'one.a': {",
                '        detail: "The machine\'s disk.",',
                '        loses: \'All "of" it.\',',
                "        title: 'Erase?',",
                '    },',
                "    'two.a': {",
                "        detail: 'It goes.',",
                "        loses: 'Nothing.',",
                "        title: 'Go?',",
                '    },',
                '};',
                '',
            ].join('\n'),
        );
    });

    test.each([
        ['a backslash', String.raw`C:\disk`],
        ['a line’s end', 'One.\nTwo.'],
    ])(
        'a question whose words hold %s is refused, never written as another text',
        (_kind, words) => {
            // Given - a question whose detail holds an escape
            const given = { 'one.a': { detail: words, loses: 'Nothing.', title: 'Go?' } };

            // Then - generating it is refused
            expect(() => emitQuestions(given)).toThrow('holds an escape');
        },
    );

    test('the program’s contributions are its extensions in its order, each with what an engine answers of it', () => {
        // Given - the program's contributions, as its list says them
        const contributions = programContributions();

        // Then - the extensions of the program's list, a page's icon and order where it lists one
        expect(contributions.map((one) => one.name)).toStrictEqual([
            'accounts',
            'activity',
            'awake',
            'automations',
            'ports',
            'servers',
            'storage',
        ]);
        expect(contributions.find((one) => one.name === 'storage')).toStrictEqual({
            checks: ['nearly-full'],
            histories: [],
            listed: { icon: 'database', order: 2 },
            name: 'storage',
            outline: false,
            title: 'Storage',
        });
    });
});
