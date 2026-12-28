import { settled } from '@spwn/test/double';

import type { Machine } from '../../../../../engine/__tests__/extensiontest/machine.adapter.ts';
import type { Extension } from '../../../../../extension/extension.ts';
import { defineKey } from '../../../../../extension/key.ts';
import { given, isGiven, named } from '../../../../../kernel/confirmation/confirmation.ts';
import { background } from '../../../../../kernel/confirmation/context.ts';
import type { Context } from '../../../../../kernel/confirmation/context.ts';
import { wire } from '../../../../../kernel/schema/schema.ts';
import { writes } from '../../../../../kernel/step/step.ts';
import { leftOf } from '../../../__tests__/machinefile/listed.ts';
import {
    admin,
    chores,
    fails,
    greeting,
    machineOf,
    projectOf,
    refusedOf,
    shownDigest,
    words,
} from '../../../__tests__/machinefile/proofs.ts';
import { repository } from '../../../__tests__/machinefile/repository.ts';
import { Held } from '../../../__tests__/machinefile/root.adapter.ts';
import { compose } from '../../../composition.ts';

// value: a key of the proof that carries its one step itself, as the key `plugins` carries a plugin changed since its
// install: only on a person's word, and with none it runs nothing and answers why.
const consenting = defineKey({
    name: 'consenting',
    wanted: wire.text(),
    items: (wanted: string) => [wanted],
    prepare: async (_context, machine, wanted) => {
        const step = writes(`say ${wanted ?? ''}`, ['say', wanted ?? '']);
        return await Promise.resolve({
            carry: async (context) => {
                if (!isGiven(context)) {
                    return [[], new Error('consenting: no word was given')];
                }
                const ran = await machine.run(context, ...step.run());
                return [[{ does: step.does(), output: ran.output }], undefined];
            },
            removes: [],
            steps: wanted === undefined ? [] : [step],
        });
    },
});

// value: a key of the proof whose plan only says what it leaves undone, as the key `plugins` tells of an MCP server
// skipped for its account, and the carries it was handed, counted.
function noting(): { readonly key: ReturnType<typeof defineKey>; readonly carried: () => number } {
    let carried = 0;
    const key = defineKey({
        name: 'noting',
        wanted: wire.text(),
        items: (wanted: string) => [wanted],
        prepare: async (_context, _machine, wanted) =>
            await Promise.resolve({
                carry: async () => {
                    carried += 1;
                    return await Promise.resolve([[], undefined] as const);
                },
                notices: wanted === undefined ? [] : [`${wanted} is left, and why`],
                removes: [],
                steps: [],
            }),
    });
    return { carried: () => carried, key };
}

// value: a time with no offset is this computer's own, as the hour of a nightly update is.
function at(local: string): Date {
    return new Date(local);
}

// value: the beat of the job `nightly` at a time: what ran on the machine, and what the job threw, if anything.
async function beat(
    part: Extension,
    machine: Machine,
    when: Date,
    context: Context = background(),
): Promise<readonly [readonly string[], string]> {
    const nightly = (part.jobs ?? []).find((job) => job.name === 'nightly');
    const before = machine.ran.length;
    try {
        await nightly?.run(context, machine, when);
        return [machine.ran.slice(before), ''];
    } catch (error) {
        return [machine.ran.slice(before), fails(error)];
    }
}

describe('nightly', () => {
    afterEach(settled);

    test('testTheNightlyUpdateTakesEachNightOnceAtABeat: setting the hour runs nothing, each night runs once, missed nights once', async () => {
        // Given - a machine that follows no file yet
        const project = await projectOf();
        const library = repository('words: [hello]\n');
        const part = compose(project.files, [words], undefined, library);
        const dev = machineOf('dev', part);
        const unfollowed = await beat(part, dev, at('2026-12-01T03:30'));

        // When - it follows the file with an hour, then beats come, then the hour is stopped and a beat comes
        const followed = refusedOf(
            await dev.command(
                'machinefile',
                'follow',
                '--on',
                'dev',
                '@studio/dev',
                '--nightly',
                '03:00',
            ),
        );
        const beats = [];
        for (const when of [
            '2026-12-01T15:00',
            '2026-12-02T02:59',
            '2026-12-02T03:00',
            '2026-12-02T03:30',
            '2026-12-05T10:00',
            '2026-12-05T11:00',
        ]) {
            beats.push(await beat(part, dev, at(when)));
        }
        const stopped = refusedOf(
            await dev.command(
                'machinefile',
                'follow',
                '--on',
                'dev',
                '@studio/dev',
                '--no-nightly',
            ),
        );
        const after = await beat(part, dev, at('2026-12-07T04:00'));

        // Then - the plan of the file ran at the night that came and at the first beat after nights were missed alone
        expect([unfollowed, followed, stopped, after]).toStrictEqual([[[], ''], '', '', [[], '']]);
        expect(beats).toStrictEqual([
            [[], ''],
            [[], ''],
            [['say hello'], ''],
            [[], ''],
            [['say hello'], ''],
            [[], ''],
        ]);
    });

    test('testANightThatFailsIsNotRunAgain: a night that failed ran to its end, and is not run again', async () => {
        // Given - a machine that follows a file whose step fails, with an hour
        const project = await projectOf();
        const library = repository('chores: shout\n');
        const part = compose(project.files, [chores], undefined, library);
        const dev = machineOf('dev', part);
        const followed = refusedOf(
            await dev.command(
                'machinefile',
                'follow',
                '--on',
                'dev',
                '@studio/dev',
                '--nightly',
                '03:00',
            ),
        );

        // When - beats come through two nights
        const ran = [];
        for (const when of [
            '2026-12-01T12:00',
            '2026-12-02T03:00',
            '2026-12-02T03:30',
            '2026-12-02T09:00',
            '2026-12-03T03:00',
        ]) {
            const [said] = await beat(part, dev, at(when));
            ran.push(said);
        }

        // Then - the night that failed is not run again, and the next night runs as any other
        expect([followed, ran]).toStrictEqual(['', [[], ['say shout'], [], [], ['say shout']]]);
    });

    // invariant: the night acts on its machine (an archive read, an update, an apply), so the job says it acts, and the
    // beat runs it as an act under its own bound of three hours, never as a reading whose guest commands are cut at 2 s
    // (apt's archive read took about 5 s).
    test('the job nightly acts, under a bound of three hours', async () => {
        // Given - the brick composed
        const project = await projectOf();
        const library = repository('words: [hello]\n');
        const part = compose(project.files, [words], undefined, library);

        // When - its job nightly is read
        const nightly = (part.jobs ?? []).find((job) => job.name === 'nightly');

        // Then - it acts, for three hours at most
        expect(nightly?.acts).toStrictEqual({ bound: 3 * 60 * 60 });
    });

    test("the night hands a key's carry no word, where a day's apply --seen hands it a person's: a key that runs only on a person's word runs nothing at night and throws, and runs by day", async () => {
        // Given - a machine that follows a file whose key carries its step only on a person's word, with an hour
        const project = await projectOf();
        const library = repository('consenting: hi\n');
        const part = compose(project.files, [consenting], undefined, library);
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

        // When - the night comes, then a person applies the plan by its digest
        await beat(part, dev, at('2026-12-01T12:00'));
        const [ran, refused] = await beat(part, dev, at('2026-12-02T03:00'));
        const shown = refusedOf(
            await dev.command('machinefile', 'apply', '--on', 'dev', '@studio/dev', '--yes'),
        );
        const before = dev.ran.length;
        const applied = await dev.command(
            'machinefile',
            'apply',
            '--on',
            'dev',
            '@studio/dev',
            '--seen',
            shownDigest(shown),
            '--yes',
        );

        // Then - the night ran nothing and threw the key's refusal; the day's apply ran its step
        expect([
            ran,
            refused.includes('consenting: no word was given'),
            applied[0],
            dev.ran.slice(before),
        ]).toStrictEqual([[], true, 0, ['say hi']]);
    });

    test.each([
        ['given', given(background())],
        ['named', named(background(), 'dev')],
    ])(
        'a beat %s the word still hands the night none: a key that runs only on the word runs nothing and throws',
        async (_how, worded) => {
            // Given - a machine that follows a file whose key carries its step only on the word, with an hour
            const project = await projectOf();
            const library = repository('consenting: hi\n');
            const part = compose(project.files, [consenting], undefined, library);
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

            // When - the night comes at a beat whose call carries the word, as `engine beat --yes` does
            await beat(part, dev, at('2026-12-01T12:00'), worded);
            const [ran, refused] = await beat(part, dev, at('2026-12-02T03:00'), worded);

            // Then - nothing ran, and the key's refusal was thrown
            expect([ran, refused.includes('consenting: no word was given')]).toStrictEqual([
                [],
                true,
            ]);
        },
    );

    test('a plan of notices alone is a machine that matches its file: the plan shows the notices and no step, and the night carries nothing', async () => {
        // Given - a machine that follows a file whose key only says what it leaves, with an hour
        const project = await projectOf();
        const library = repository('noting: hi\n');
        const noted = noting();
        const part = compose(project.files, [noted.key], undefined, library);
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

        // When - the plan is read, then the night comes
        const [, planned] = await dev.command('machinefile', 'plan', '--on', 'dev', '@studio/dev');
        await beat(part, dev, at('2026-12-01T12:00'));
        const [ran, refused] = await beat(part, dev, at('2026-12-02T03:00'));

        // Then - no step and the notice in the plan; the night ran and carried nothing, and refused nothing
        const read: unknown = JSON.parse(planned);
        expect([
            typeof read === 'object' && read !== null ? Reflect.get(read, 'steps') : undefined,
            typeof read === 'object' && read !== null ? Reflect.get(read, 'notices') : undefined,
            ran,
            refused,
            noted.carried(),
        ]).toStrictEqual([[], [{ key: 'noting', says: 'hi is left, and why' }], [], '', 0]);
    });

    test('testANightWithAnAdminStepRunsNothing: nobody is there to give the rights', async () => {
        // Given - a machine that follows a file with an admin step, with an hour
        const project = await projectOf();
        const library = repository('greeting: hello\nadmin: git\n');
        const root = new Held();
        const part = compose(project.files, [greeting, admin], root.port, library);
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

        // When - the night comes
        await beat(part, dev, at('2026-12-01T12:00'));
        const [ran, refused] = await beat(part, dev, at('2026-12-02T03:00'));

        // Then - it is refused, nothing ran and no right was asked
        expect([
            ran,
            refused.startsWith('machinefile.night-refused: @studio/dev on dev'),
            root.asked,
        ]).toStrictEqual([[], true, []]);
    });

    // invariant: an admin step of the plan the night refuses is left for a person, and the morning's listing says it by
    // its key, behind and needing you by day.
    test('an admin step of the plan the night refuses is said the next morning by the listing', async () => {
        // Given - a machine that follows a file whose plan alone holds an admin step, with an hour
        const rooted = defineKey({
            name: 'rooted',
            wanted: wire.text(),
            plan: async (_context, _machine, wanted) =>
                await Promise.resolve([
                    writes(`install ${wanted ?? ''}`, [
                        'apt-get',
                        'install',
                        wanted ?? '',
                    ]).asRoot(),
                ]),
        });
        const project = await projectOf();
        const library = repository('rooted: git\n');
        const root = new Held();
        const part = compose(project.files, [rooted], root.port, library);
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

        // When - the night comes, then the machine is listed in the morning
        await beat(part, dev, at('2026-12-01T12:00'));
        const [ran, refused] = await beat(part, dev, at('2026-12-02T03:00'));
        const [, morning] = await dev.command('machinefile', 'list', '--on', 'dev');

        // Then - refused, nothing ran, and the admin step is said left by its key
        expect([ran, refused.startsWith('machinefile.night-refused'), root.asked]).toStrictEqual([
            [],
            true,
            [],
        ]);
        expect(leftOf(morning)).toStrictEqual([
            {
                key: 'rooted',
                says: 'install git: it needs an administrator, so the night left it for you',
            },
        ]);
    });
});
