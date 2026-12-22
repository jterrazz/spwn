import { settled } from '@spwn/test/double';

import type { Machine } from '../../../../../engine/specs/extensiontest/__setup__/machine.adapter.ts';
import type { Extension } from '../../../../../extension/extension.ts';
import { moving } from '../../../../../extension/filed.ts';
import { defineKey } from '../../../../../extension/key.ts';
import type { Prepared } from '../../../../../extension/key.ts';
import { isWithheld } from '../../../../../kernel/confirmation/confirmation.ts';
import { background } from '../../../../../kernel/confirmation/context.ts';
import type { Context } from '../../../../../kernel/confirmation/context.ts';
import { wire } from '../../../../../kernel/schema/schema.ts';
import { writes } from '../../../../../kernel/step/step.ts';
import { compose } from '../../../composition.ts';
import { leftOf } from '../__setup__/listed.ts';
import { fails, machineOf, projectOf, refusedOf, shownDigest, words } from '../__setup__/proofs.ts';
import { repository } from '../__setup__/repository.ts';
import { Held } from '../__setup__/root.adapter.ts';

// value: a key of the proof that carries out its own update, as the key `plugins` does: by day it moves a tool as the
// user and a package as root, through the root it is handed; at night, with the word withheld, the package is left and said, unless told to keep it
// (`stubborn`), which a key that breaks the night's rule would do.
function updating(stubborn = false, moved?: () => void): ReturnType<typeof defineKey> {
    const key = defineKey({
        name: 'apps',
        wanted: wire.text(),
        items: (wanted: string) => [wanted],
        prepare: async () => await Promise.resolve({ removes: [], steps: [] }),
    });
    return moving(key, async (context: Context, machine): Promise<Prepared> => {
        const night = isWithheld(context) && !stubborn;
        const steps = [
            writes('move the tool', ['move', 'tool']),
            ...(night ? [] : [writes('move the package', ['move', 'package']).asRoot()]),
        ];
        return await Promise.resolve({
            carry: async (carrying, root) => {
                const done = [];
                for (const step of steps) {
                    const ran = step.root()
                        ? await root(carrying, step)
                        : await machine.run(carrying, ...step.run());
                    done.push({ does: step.does(), output: ran.output });
                }
                moved?.();
                return [done, undefined];
            },
            removes: [],
            steps,
            ...(night ? { notices: ['the package is behind, and needs you by day'] } : {}),
        });
    });
}

function at(local: string): Date {
    return new Date(local);
}

// value: the beat of the job `nightly` at a time: what ran on the machine, and what the job threw, if anything.
async function beat(
    part: Extension,
    machine: Machine,
    when: Date,
): Promise<readonly [readonly string[], string]> {
    const nightly = (part.jobs ?? []).find((job) => job.name === 'nightly');
    const before = machine.ran.length;
    try {
        await nightly?.run(background(), machine, when);
        return [machine.ran.slice(before), ''];
    } catch (error) {
        return [machine.ran.slice(before), fails(error)];
    }
}

// value: a machine that follows a file of the text given, at the hour given, none for no `--nightly`, and the brick.
async function following(
    text: string,
    hour: string | undefined,
    stubborn = false,
    shared = false,
): Promise<{
    readonly part: Extension;
    readonly dev: Machine;
    readonly held: Held;
    readonly followed: string;
}> {
    const project = await projectOf({ Machinefile: text });
    const held = new Held();
    const part = compose(
        project.files,
        [words, updating(stubborn)],
        held.port,
        shared ? repository(text) : undefined,
    );
    const dev = machineOf('dev', part);
    const flags = hour === undefined ? [] : ['--nightly', hour];
    const [, followed] = await dev.command(
        'machinefile',
        'follow',
        '--on',
        'dev',
        shared ? '@studio/dev' : 'Machinefile',
        ...flags,
    );
    return { dev, followed, held, part };
}

// value: what `machinefile follow` answers, of the hour given, none for no night.
function answer(hour: string | undefined): string {
    const nightly = hour === undefined ? '' : `,"nightly":"${hour}"`;
    return `{"machine":"dev","file":"@studio/dev","was":""${nightly}}\n`;
}

describe('updating', () => {
    afterEach(settled);

    // invariant: `machinefile update` hands a key that carries out its own update the one plan it answers: its steps are
    // shown with their digest, and its act runs them once that digest is given back, admin steps included by day, each
    // through the plan's one authorization.
    test('an update by day shows the steps a key carries out itself, then runs them under their digest', async () => {
        // Given - a machine that follows a file holding the key
        const { dev, held } = await following('apps: all\n', undefined);

        // When - the update is asked with no digest, then with the digest it showed
        const shown = refusedOf(await dev.command('machinefile', 'update', '--on', 'dev', '--yes'));
        const ran = refusedOf(
            await dev.command(
                'machinefile',
                'update',
                '--on',
                'dev',
                '--seen',
                shownDigest(shown),
                '--yes',
            ),
        );

        // Then - shown first, the tool moved as the user, the package through the one authorization, which named it
        expect(shown).toContain('machinefile.unseen');
        expect(ran).toBe('');
        expect(dev.ran.filter((line) => line.startsWith('move'))).toStrictEqual(['move tool']);
        expect([held.asked, held.ran]).toStrictEqual([
            [['apps: move the package (move package)']],
            ['move package'],
        ]);
    });

    // invariant: the night updates only installed items for a project. New work
    // runs nothing, and no right is asked.
    test('a local night moves the installed tool and leaves new work for review', async () => {
        // Given - a machine that follows a file holding the key and a word, at 03:00
        const { dev, part } = await following('apps: all\nwords: [hello]\n', '03:00');
        await beat(part, dev, at('2026-12-01T12:00'));

        // When - the night comes
        const night = await beat(part, dev, at('2026-12-02T03:00'));

        // Then - the tool moved, the package and the new word were left
        expect(night).toStrictEqual([['move tool'], '']);
    });

    test('a source revision cannot change between update and apply', async () => {
        // Given - the Library advances as the installed tool moves
        const project = await projectOf();
        const raw = new TextEncoder().encode('kind: machinefile\napps: all\nwords: [hello]\n');
        let pin = 'a'.repeat(40);
        const part = compose(
            project.files,
            [
                words,
                updating(false, () => {
                    pin = 'b'.repeat(40);
                }),
            ],
            undefined,
            async () => await Promise.resolve([raw, true, pin] as const),
        );
        const dev = machineOf('dev', part);
        await dev.command(
            'machinefile',
            'follow',
            '--on',
            'dev',
            '@studio/dev',
            '--nightly',
            '03:00',
        );
        await beat(part, dev, at('2026-12-01T12:00'));

        // Then - the new revision waits
        const [ran, refused] = await beat(part, dev, at('2026-12-02T03:00'));
        expect(ran).toStrictEqual(['move tool']);
        expect(refused).toContain('machinefile.plan-changed');
    });

    // invariant: what the night leaves for a person is kept on the night, and the morning's listing says it by its key,
    // behind and needing you by day (ADR-027); before any night, the listing says nothing left.
    test('what the night left is said the next morning by the listing, by its key', async () => {
        // Given - a machine that follows a file holding the key and a word, at 03:00, listed before any night
        const { dev, part } = await following('apps: all\nwords: [hello]\n', '03:00');
        await beat(part, dev, at('2026-12-01T12:00'));
        const [, before] = await dev.command('machinefile', 'list', '--on', 'dev');

        // When - the night comes, then the machine is listed in the morning
        await beat(part, dev, at('2026-12-02T03:00'));
        const [, morning] = await dev.command('machinefile', 'list', '--on', 'dev');

        // Then - nothing was left before; in the morning, the package the night left by its key, and the new work that waits
        expect([leftOf(before), leftOf(morning)]).toStrictEqual([
            undefined,
            [
                { key: 'apps', says: 'the package is behind, and needs you by day' },
                {
                    key: '',
                    says: 'new work waits for you, since the night applies no file of a project: words; run `spwn machinefile apply --on dev` to review it',
                },
            ],
        ]);
    });

    // invariant: an update that still holds an admin step at night runs nothing, `machinefile.night-refused`.
    test('a night whose update still holds an admin step runs nothing, and is refused', async () => {
        // Given - a key that keeps its admin step at night, followed at 03:00
        const { dev, part } = await following('apps: all\n', '03:00', true);
        await beat(part, dev, at('2026-12-01T12:00'));

        // When - the night comes
        const [ran, refused] = await beat(part, dev, at('2026-12-02T03:00'));

        // Then - nothing ran, and the night was refused
        expect(ran).toStrictEqual([]);
        expect(refused).toContain('machinefile.night-refused');
    });

    // invariant: the hour of the night is read in one place: the file's `update-at` is the hour, `never` turns the night
    // off, `--nightly` is the hour of a file that declares none, and with neither there is none. Follow answers the hour
    // the night reads.
    test.each([
        {
            does: "update-at: '03:00'",
            hour: undefined,
            ran: [['say hello'], []],
            read: '03:00',
            said: "update-at: '03:00'\n",
        },
        {
            does: "update-at: '05:00'",
            hour: undefined,
            ran: [[], ['say hello']],
            read: '05:00',
            said: "update-at: '05:00'\n",
        },
        {
            does: 'update-at: never',
            hour: undefined,
            ran: [[], []],
            read: undefined,
            said: 'update-at: never\n',
        },
        {
            does: '--nightly 03:00 alone',
            hour: '03:00',
            ran: [['say hello'], []],
            read: '03:00',
            said: '',
        },
        {
            does: '--nightly 05:00 alone',
            hour: '05:00',
            ran: [[], ['say hello']],
            read: '05:00',
            said: '',
        },
        { does: 'neither', hour: undefined, ran: [[], []], read: undefined, said: '' },
    ])('$does', async ({ hour, ran, read, said }) => {
        // Given - a machine that follows a file holding a word and what is given of its hour
        const { dev, followed, part } = await following(
            `words: [hello]\n${said}`,
            hour,
            false,
            true,
        );
        await beat(part, dev, at('2026-12-01T12:00'));

        // When - 03:00 comes, then 05:00
        const [three] = await beat(part, dev, at('2026-12-02T03:00'));
        const [five] = await beat(part, dev, at('2026-12-02T05:00'));

        // Then - follow answered the hour read, and the plan ran at that hour alone
        expect(followed).toBe(answer(read));
        expect([three, five]).toStrictEqual(ran.map((one) => [...one]));
    });

    // invariant: a file whose chain declares `update-at` holds the hour alone: `--nightly` or `--no-nightly` given to
    // follow it is refused under that key, nothing is followed, and the night runs at the file's hour.
    test.each([
        [
            '--nightly 05:00',
            ['--nightly', '05:00'],
            'machinefile.bad-nightly: --nightly 05:00 was given, while update-at of the file sets the hour to 03:00',
        ],
        [
            '--no-nightly',
            ['--no-nightly'],
            'machinefile.bad-nightly: --no-nightly was given, while update-at of the file sets the hour to 03:00',
        ],
    ] as const)('%s against update-at: 03:00 is refused', async (_does, flags, refused) => {
        // Given - a machine that follows a file whose update-at says 03:00
        const { dev, part } = await following(
            "words: [hello]\nupdate-at: '03:00'\n",
            undefined,
            false,
            true,
        );
        await beat(part, dev, at('2026-12-01T12:00'));

        // When - it is followed again with the flag, then 03:00 comes
        const answered = await dev.command(
            'machinefile',
            'follow',
            '--on',
            'dev',
            '@studio/dev',
            ...flags,
        );
        const [night] = await beat(part, dev, at('2026-12-02T03:00'));

        // Then - refused under update-at, and the night ran at the file's hour
        expect(refusedOf(answered)).toBe(refused);
        expect(night).toStrictEqual(['say hello']);
    });

    // invariant: a machine whose hour was kept by `--nightly` and that then follows a file declaring `update-at` is
    // answered the file's hour, the one its night reads.
    test("follow answers update-at's hour over the one kept by --nightly", async () => {
        // Given - a machine that followed a file of no update-at at 05:00
        const project = await projectOf({
            Machinefile: "words: [hello]\nupdate-at: '03:00'\n",
            'plain.yaml': 'words: [hello]\n',
        });
        const part = compose(project.files, [words], undefined);
        const dev = machineOf('dev', part);
        refusedOf(
            await dev.command(
                'machinefile',
                'follow',
                '--on',
                'dev',
                'plain.yaml',
                '--nightly',
                '05:00',
            ),
        );

        // When - it follows the file whose update-at says 03:00, with no flag
        const [, answered] = await dev.command(
            'machinefile',
            'follow',
            '--on',
            'dev',
            'Machinefile',
        );

        // Then - the hour answered is the file's
        expect(answered).toBe(
            '{"machine":"dev","file":"Machinefile","was":"plain.yaml","nightly":"03:00"}\n',
        );
    });

    // invariant: `update-at` is a time of day as HH:MM or `never`; anything else refuses the file when it is read.
    test.each([
        ['a time with no minutes', "update-at: '3'\n"],
        ['a word other than never', 'update-at: always\n'],
        ['a number', 'update-at: 300\n'],
    ] as const)('update-at refuses %s', invalidTime);
});

async function invalidTime(_does: string, said: string): Promise<void> {
    const project = await projectOf({ Machinefile: `words: [hello]\n${said}` });
    const part = compose(project.files, [words], undefined);
    const dev = machineOf('dev', part);

    const validating = await dev.command('machinefile', 'validate', '--on', 'dev', 'Machinefile');
    const planning = await dev.command('machinefile', 'plan', '--on', 'dev', 'Machinefile');
    const validated = validating[2];
    const planned = planning[2];

    expect([validated, planned].map((one) => one.split(':').slice(0, 2).join(':'))).toStrictEqual([
        'machinefile.invalid: Machinefile',
        'machinefile.key-refused: update-at',
    ]);
}
