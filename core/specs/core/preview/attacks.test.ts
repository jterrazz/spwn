import { settled } from '@spwn/test/double';
import { join } from 'node:path';

import { defineExtension, machineSpace, runOnMachine } from '../../../extension/extension.ts';
import { defineKey } from '../../../extension/key.ts';
import { wire } from '../../../kernel/schema/schema.ts';
import { writes } from '../../../kernel/step/step.ts';
import { uncovered } from '../../../machine/machinefile/internal/domain/covering.ts';
import type { Held } from '../../../machine/machinefile/internal/domain/covering.ts';
import { lay } from '../__setup__/laid.ts';
import { released } from '../__setup__/machines.ts';
import { covered, create, file, pressing, preview, written } from './__setup__/pressing.ts';
import type { Pressing } from './__setup__/pressing.ts';

afterEach(settled);

const tool = (rest: string): string =>
    `kind: plugin\nsummary: 'A tool.'\napp:\n    install:\n        apt: [tool]\n${rest}`;

const setup = (run: string, rest = ''): string =>
    `kind: plugin\nsummary: 'Sets the tool up.'\nrequires: [tool]\napp:\n    install:\n        script:\n            - run: '${run}'\n              installed-if: { path: /opt/setup }\n${rest}`;

const same = 'curl -fsSL https://tools.example/setup.tgz -o setup.tgz';

const stranger = (name: string): string =>
    `${name} is not a machine this engine just created with a preview and left as it was made`;

// value: a step that asks apt for `tool` at a version.
const asks = (version: string): Held => ({
    asked: { name: 'tool', version, way: 'apt' },
    does: `install tool (${version}) with apt for tool`,
    key: 'plugins',
    run: ['apt-get', 'install', `tool=${version}`],
});

// value: each edit of a source between the preview and the plan, what does it, and every difference it is named by.
const edits: readonly (readonly [string, (pressed: Pressing) => void, readonly string[]])[] = [
    [
        'the Machinefile names one more plugin',
        ({ on }) => {
            lay(join(on.project, file), written.replace('[setup]', '[setup, asked]'));
        },
        [
            `the file ${file} changed since the preview`,
            'the plugin asked was read, and the preview read none',
            'the preview showed no such step',
        ],
    ],
    [
        'the Machinefile changes by a comment alone',
        ({ on }) => {
            lay(join(on.project, file), `${written}# a word\n`);
        },
        [`the file ${file} changed since the preview`],
    ],
    [
        'the pack holds one more plugin',
        ({ shelf }) => {
            shelf.pack.set('kit', "kind: pack\nsummary: 'A kit.'\nplugins: [tool, asked]\n");
        },
        [
            'the pack kit changed since the preview',
            'the plugin asked was read, and the preview read none',
            'the preview showed no such step',
        ],
    ],
    [
        "a plugin's script changes one word",
        ({ shelf }) => {
            shelf.plugin.set('setup', setup(same.replace('setup.tgz -o', 'other.tgz -o')));
        },
        [
            'the plugin setup changed since the preview',
            'run the install script of setup: the preview showed it with a difference in its words, its command',
        ],
    ],
    [
        "a plugin's script asks administrator rights",
        ({ shelf }) => {
            shelf.plugin.set('setup', setup(same, '              sudo: true\n'));
        },
        [
            'the plugin setup changed since the preview',
            'the preview showed it with a difference in its words, whether it runs as administrator',
        ],
    ],
    [
        'a plugin changes by a comment alone',
        ({ shelf }) => {
            shelf.plugin.set('tool', tool('# a word\n'));
        },
        ['the plugin tool changed since the preview'],
    ],
];

describe('attacks', () => {
    afterEach(released);

    // invariant: whatever source changes between the preview and the plan, by one byte, the plan is not covered, and
    // the source is named with every step it changed.
    test.each(edits)('not covered when %s, and it is named', async (_edit, change, named) => {
        // Given - a machine made with a preview, then the edit
        const pressed = await pressing();
        const { digest } = await preview(pressed.on);
        await create(pressed.on, digest);
        change(pressed);

        // When - its plan is held to the preview
        const said = await covered(pressed.on, digest);

        // Then - not covered, by each difference named
        expect(said.covered).toBe(false);
        expect(
            named.filter((one) => !said.differences.some((each) => each.includes(one))),
        ).toStrictEqual([]);
    });

    // invariant: an edit taken back before the plan leaves the bytes the person read, so the plan is covered by them.
    test('an edit undone before the plan is covered: the bytes are the ones previewed', async () => {
        // Given - a machine made with a preview, and a source changed then changed back
        const { on, shelf } = await pressing();
        const { digest } = await preview(on);
        const before = shelf.plugin.get('setup') ?? '';
        await create(on, digest);
        shelf.plugin.set('setup', setup('true'));
        shelf.plugin.set('setup', before);

        // Then - covered
        const held = await covered(on, digest);
        expect(held).toMatchObject({ covered: true, differences: [] });
    });

    // invariant: a script fetched from its address is not known before the machine reads it: the preview says so, and
    // its plan is never covered, so the person reads the script the machine read.
    test('a script fetched from its address is said unknown, and never covered', async () => {
        // Given - a file whose plugin is a script its maker serves
        const { on } = await pressing();
        lay(join(on.project, file), written.replace('[setup]', '[asked]'));
        const seen = await preview(on);
        await create(on, seen.digest);

        // Then - the preview names it, and the plan differs by its command
        expect(seen.unknown.map((one) => one.says)).toContain(
            'the script https://tools.example/install.sh serves',
        );
        const said = await covered(on, seen.digest);
        expect(said.covered).toBe(false);
        expect(said.differences).toStrictEqual([
            expect.stringMatching(/asked.*with a difference in its command$/u),
            'the preview could not show it: the script https://tools.example/install.sh serves',
        ]);
        expect(seen.coverable).toBe(false);
    });

    // invariant: a key that plans on the machine alone is named by the preview, and a step it then plans is outside it.
    test('a step of a key the preview could not plan is outside it', async () => {
        // Given - an extension whose key plans a step on the machine
        const greeting = defineKey({
            name: 'greeting',
            plan: async (_context, _machine, word) =>
                await Promise.resolve([writes(`say ${word}`, ['say', word])]),
            wanted: wire.text(),
        });
        const { on } = await pressing([
            defineExtension({
                grants: [runOnMachine],
                keys: [greeting],
                name: 'greeter',
                space: machineSpace,
                summary: 'Greets.',
            }),
        ]);
        lay(join(on.project, file), `${written}greeting: hello\n`);
        const seen = await preview(on);
        await create(on, seen.digest);

        // Then - it is unknown before, and named after
        expect(seen.unknown).toContainEqual({
            key: 'greeting',
            kind: 'key',
            says: 'what this key does is planned on the machine itself, once it exists',
        });
        const held = await covered(on, seen.digest);
        expect(held).toMatchObject({
            covered: false,
            differences: [
                'greeting: say hello: the preview showed no such step',
                'the preview could not show it: greeting: what this key does is planned on the machine itself, once it exists',
            ],
        });
    });

    // invariant: a preview is held to the one machine its create made: not to another of the same file, one made with
    // another preview, one made with none, one made again under the name, nor one of another image.
    test('the digest replayed on another machine, or on one made again under the name, covers nothing', async () => {
        // Given - dev made with a preview, web with none, and lab with the preview of another file
        const { on } = await pressing();
        const { digest } = await preview(on);
        lay(join(on.project, 'machines/lab.yaml'), written);
        const other = await preview(on, 'machines/lab.yaml');
        await create(on, digest);
        await create(on, '', { name: 'web' });
        await create(on, other.digest, { from: 'machines/lab.yaml', name: 'lab' });

        // When - the digest is asked on each, then dev is deleted and made again with none, then followed by hand
        const web = await covered(on, digest, 'web');
        const lab = await covered(on, digest, 'lab');
        await on.run('machines', 'stop', 'dev', '--yes');
        await on.run('machines', 'delete', 'dev', '--confirm', 'dev');
        await create(on, '');
        const again = await covered(on, digest);
        await on.run('machinefile', 'follow', '--on', 'web', file);
        const followed = await covered(on, digest, 'web');

        // Then - none is covered, each by its reason
        expect([web, lab, again, followed].map((one) => one.covered)).toStrictEqual(
            Array.from({ length: 4 }, () => false),
        );
        expect(web.differences).toStrictEqual([stranger('web')]);
        expect(lab.differences.slice(0, 2)).toStrictEqual([
            'lab was created with another preview',
            `the preview is of ${file}, not of machines/lab.yaml`,
        ]);
        expect(again.differences).toStrictEqual([stranger('dev')]);
        expect(followed.differences).toStrictEqual([stranger('web')]);
    });

    // invariant: a word tells one create from every other of the same preview: a machine someone else made meanwhile
    // under the same name, with the same preview, is not the one this press made, even when they give its word again.
    test('a machine made again under the name with the same preview is covered for no other press', async () => {
        // Given - dev made by one press, deleted, and made again with the same preview by another
        const { on } = await pressing();
        const { digest } = await preview(on);
        await create(on, digest, { press: 'mine' });
        const mine = await covered(on, digest, 'dev', 'mine');
        const unsaid = await covered(on, digest, 'dev', '');
        const again = async (press: string) => {
            await on.run('machines', 'stop', 'dev', '--yes');
            await on.run('machines', 'delete', 'dev', '--confirm', 'dev');
            await create(on, digest, { press });
            return await covered(on, digest, 'dev', 'mine');
        };

        // Then - the first is covered for its press alone, and neither the second nor one given the word again is
        expect([mine.covered, mine.differences]).toStrictEqual([true, []]);
        expect(unsaid.differences).toStrictEqual(['dev was created by another press']);
        const theirs = await again('theirs');
        await on.run('machines', 'stop', 'dev', '--yes');
        await on.run('machines', 'delete', 'dev', '--confirm', 'dev');
        expect(theirs).toMatchObject({
            covered: false,
            differences: ['dev was created by another press'],
        });
        const twice = await create(on, digest, { press: 'mine' }).then(
            () => 'made',
            (error: unknown) => String(error),
        );
        expect(twice).toContain('machine.press-needed');
    });

    test('a machine made with another image than its file names is not covered', async () => {
        // Given - a machine made with the preview and an image typed
        const { on } = await pressing();
        const { digest } = await preview(on);
        await create(on, digest, { image: 'ubuntu-24.04' });

        // Then - the preview is not held to it
        const held = await covered(on, digest);
        expect(held).toMatchObject({ covered: false });
    });

    test.each([
        [
            'version',
            { release: '26.04' },
            'the preview is for the version 24.04, and the machine says 26.04',
        ],
        [
            'architecture',
            { arch: 'x86_64' },
            'the preview is for the architecture arm64, and the machine says x86_64',
        ],
    ])(
        'a machine of another %s than the one previewed is not covered',
        async (_part, is, named) => {
            // Given - a guest that says it is another
            const { guest, on } = await pressing();
            Object.assign(guest, is);
            const { digest } = await preview(on);
            await create(on, digest);

            // Then - the difference is named
            const held = await covered(on, digest);
            expect(held).toMatchObject({ covered: false, differences: [named] });
        },
    );

    // invariant: the guest fills a version and nothing else: words that are no version leave the plan uncovered.
    test('a guest that answers words in place of a version is not covered', async () => {
        // Given - a guest whose manager answers more than a version
        const { guest, on } = await pressing();
        guest.version = '1.0;reboot';
        const { digest } = await preview(on);
        await create(on, digest, { press: 'mine' });

        // Then - its plan is refused, or answered as not covered: never covered
        const [exit, out] = await on.run(
            'machinefile',
            'covered',
            digest,
            '--on',
            'dev',
            '--press',
            'mine',
        );
        expect(exit === 0 && out.includes('"covered":true')).toBe(false);
    });

    // invariant: a version a preview named in words of its own is not one it left to the guest: only the version said to
    // be chosen at install may be filled, so a file that pins another version between the two is not covered.
    test('a version the preview did not leave to the machine is filled by none', () => {
        // Given - a step previewed at a version, and one previewed at the version the guest chooses
        const mark = 'chosen-at-install';
        const strange = (seen: Held, real: Held) => uncovered([seen], [real], mark).strange.length;

        // Then - the plan at another version is outside the first and within the second, and never as administrator
        expect([
            strange(asks('1.0'), asks('2.0')),
            strange(asks(mark), asks('2.0')),
            strange(asks(mark), { ...asks('2.0'), root: true }),
            strange(asks(mark), {
                ...asks('2.0'),
                asked: { name: 'other', version: '2.0', way: 'apt' },
            }),
        ]).toStrictEqual([1, 0, 1, 1]);
    });

    // invariant: an act on the machine, even one that ran nothing, ends the press.
    test.each([
        ['an apply that failed or was refused', ['apply', '--seen', 'no-such-plan', '--yes']],
        ['a follow of the same file', ['follow', file]],
        ['an unfollow then a follow', ['unfollow', '--yes']],
    ])('after %s nothing is covered', async (_act, args) => {
        // Given - a machine covered, then the act
        const { on } = await pressing();
        const { digest } = await preview(on);
        await create(on, digest);
        const before = await covered(on, digest);
        const [verb = '', ...rest] = args;
        await on.run('machinefile', verb, '--on', 'dev', ...rest);
        if (verb === 'unfollow') {
            await on.run('machinefile', 'follow', '--on', 'dev', file);
        }

        // Then - it was, and is no longer
        const after = await covered(on, digest);
        expect([before.covered, after.covered]).toStrictEqual([true, false]);
    });

    test('an hour after the create nothing is covered', async () => {
        // Given - a machine covered an hour after its create
        const { clock, on } = await pressing();
        const { digest } = await preview(on);
        await create(on, digest);
        clock.at += 3_600_000;
        const kept = await covered(on, digest);

        // When - a second passes
        clock.at += 1000;
        const late = await covered(on, digest);

        // Then - it is no longer
        expect(kept.covered).toBe(true);
        expect(late).toMatchObject({
            covered: false,
            differences: ['dev was created more than an hour ago'],
        });
    });

    test('a digest this engine never showed covers nothing', async () => {
        // Given - a machine made with none, and a digest made up
        const { on } = await pressing();
        await create(on, '');

        // Then - it is said so, and the plan is still answered for the person to read
        const said = await covered(on, 'a'.repeat(64));
        expect(said).toMatchObject({
            covered: false,
            differences: [
                'this engine showed no preview of that digest: read the preview again',
                stranger('dev'),
            ],
        });
        expect(said.plan.steps).toHaveLength(3);
    });
});
