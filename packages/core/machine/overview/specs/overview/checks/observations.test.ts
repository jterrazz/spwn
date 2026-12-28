import { settled } from '@spwn/test/double';

import { newMachine } from '../../../../../engine/__tests__/extensiontest/machine.adapter.ts';
import { background } from '../../../../../kernel/confirmation/context.ts';
import { expecting, library } from '../../../__tests__/overview/library.ts';
import { backing, compose, judging } from '../../../composition.ts';

const context = background();
const part = compose(undefined, []);

describe('observations', () => {
    afterEach(settled);

    test.each([
        ['[OK] test passed', 'as expected'],
        ['{failed} test', 'needs a look'],
        ['{"ok":false}', 'needs a look'],
        ['extra {"ok":false}', 'unknown'],
    ] as const)('a mixed check reads %s according to each declaration', async (output, state) => {
        // Given - literals and a structured result share a check
        const shelf = library({
            '@spwn/job': `kind: plugin
summary: Job.
checks:
    - name: job
      summary: Read the result.
      read: [job, status]
      values: { ready: '[OK]', failed: '{failed}', stopped: '{"ok":false}' }
      fix: Repair it.
`,
        });
        const dev = newMachine('dev', part).answer(output, 0, 'job', 'status');
        const result = await judging({
            ...shelf,
            plugins: async () => await Promise.resolve(['@spwn/job']),
            declared: expecting({ job: 'ready' }),
        })(context, dev);

        // Then - only the valid object requires a complete JSON result
        expect(result.rows[0]?.state).toBe(state);
    });

    // invariant: the repair a check prints works as it is pasted: a removal names every plugin that needs what it takes back.
    test.each([
        [['@spwn/shell', '@spwn/agent', '@spwn/box'], '@spwn/shell @spwn/agent @spwn/box'],
        [[], '@spwn/box'],
    ] as const)('a fix that takes a plugin back names %j', async (installed, names) => {
        // Given - a check whose fix removes a plugin others need
        const shelf = library({
            '@spwn/job': `kind: plugin
summary: Job.
checks:
    - name: job
      summary: Read the result.
      read: [job, status]
      values: { ready: ready, broken: broken }
      fix: 'Run remove <@spwn/box and what needs it> --on <machine> --confirm "<@spwn/box and what needs it>"'
`,
        });
        const dev = newMachine('dev', part).answer('broken', 0, 'job', 'status');
        const asked: string[] = [];
        const { rows } = await judging({
            ...shelf,
            declared: expecting({ job: 'ready' }),
            needing: async (_context, machine, plugin) => {
                asked.push(`${plugin} on ${machine.name()}`);
                return await Promise.resolve(installed);
            },
            plugins: async () => await Promise.resolve(['@spwn/job']),
        })(context, dev);

        // Then - the fix names the machine and each of them, in both places
        expect(asked).toStrictEqual(['@spwn/box on dev']);
        expect(rows[0]?.fix).toBe(`Run remove ${names} --on dev --confirm "${names}"`);
    });

    test.each([
        ['AC Power:\n sleep 0\n', 0, 'as expected'],
        ['Battery Power:\n sleep 5\nAC Power:\n sleep 0\n', 0, 'needs a look'],
        ['AC Power:\n displaysleep 0\n', 0, 'unknown'],
        ['AC Power:\n sleep 0\n', 1, 'unknown'],
    ] as const)('manual power evidence %s', async (output, exit, state) => {
        // Given - power settings changed outside the application
        const dev = newMachine('This Mac', part)
            .answer(output, exit, 'pmset', '-g', 'custom')
            .answer('You need administrator access', 0, 'systemsetup', '-getrestartpowerfailure');
        const read = judging({
            declared: async (_c, _m, key) =>
                await Promise.resolve([
                    'host.yaml',
                    key === 'settings'
                        ? '{"never-sleeps":"on","restart-after-power-cut":"on"}'
                        : '',
                    true,
                ] as const),
        });
        const result = await read(context, dev);

        // Then - only the two reads ran and denied access cannot count as a mismatch
        expect([result.rows.map((row) => row.state), dev.ran]).toStrictEqual([
            [state, 'unknown'],
            ['pmset -g custom', 'systemsetup -getrestartpowerfailure'],
        ]);
        expect(result.rows[0]?.fix?.includes('Sleep') ?? false).toBe(state === 'needs a look');
    });

    test('a sleeping machine supplies no manual evidence and cannot be woken by a check', async () => {
        // Given - an unreachable guest
        const guest = newMachine('dev', part).hosted().unplug();
        const read = judging({
            declared: async (_c, _m, key) =>
                await Promise.resolve([
                    'dev.yaml',
                    key === 'settings' ? '{"never-sleeps":"on"}' : '',
                    true,
                ] as const),
        });
        const result = await read(context, guest);

        // Then - it remains unresolved
        expect([result.rows[0]?.state, guest.ran]).toStrictEqual(['unknown', []]);
    });

    test('a manual restart setting and host disk report direct observations', async () => {
        // Given - a Mac with both prerequisites met
        const host = newMachine('This Mac', part)
            .answer('Restart After Power Failure: On', 0, 'systemsetup', '-getrestartpowerfailure')
            .answer('FileVault is On.', 0, 'fdesetup', 'status');
        const read = judging({
            declared: async (_c, _m, key) =>
                await Promise.resolve([
                    'host.yaml',
                    key === 'settings'
                        ? '{"restart-after-power-cut":"on"}'
                        : '{"disk-encrypted":"on"}',
                    true,
                ] as const),
        });
        const result = await read(context, host);
        const lost = await read(context, host.unplug());

        // Then - lack of access cannot preserve a previous pass
        expect([
            result.rows.map((row) => row.state),
            lost.rows.map((row) => row.state),
        ]).toStrictEqual([
            ['as expected', 'as expected'],
            ['unknown', 'unknown'],
        ]);
    });

    test('only an explicit host observation can establish backing disk encryption', async () => {
        // Given - a guest that would answer on and a host that answers off
        const guest = newMachine('dev', part)
            .hosted()
            .answer('FileVault is On.', 0, 'fdesetup', 'status');
        const host = newMachine('This Mac', part).answer(
            'FileVault is Off.',
            0,
            'fdesetup',
            'status',
        );
        const declared = expecting({ 'disk-encrypted': 'on' });
        const unknown = await judging({ declared })(context, guest);
        const tested = await judging({ declared, host: async () => await Promise.resolve(host) })(
            context,
            guest,
        );
        const wrong = await judging({ declared, host: async () => await Promise.resolve(guest) })(
            context,
            guest,
        );

        // Then - an unresolved host remains unknown and the guest was never asked
        expect([
            unknown.rows[0]?.state,
            tested.rows[0]?.state,
            wrong.rows[0]?.state,
            guest.ran,
            host.ran,
        ]).toStrictEqual(['unknown', 'needs a look', 'unknown', [], ['fdesetup status']]);
        expect(unknown.rows[0]?.why).toContain('host');
        expect(tested.rows[0]?.fix).toContain('FileVault');
    });

    test('only the Mac that made a machine answers for its disk', async () => {
        // Given - a guest that would answer on, on a Mac that answers off, and machines made elsewhere
        const guest = newMachine('dev', part)
            .hosted()
            .answer('FileVault is On.', 0, 'fdesetup', 'status');
        const mac = newMachine('This Mac', part).answer(
            'FileVault is Off.',
            0,
            'fdesetup',
            'status',
        );
        const asked = async (isMac: boolean, made: boolean) => {
            const given = {
                made: async () => await Promise.resolve(made),
                open: () => async () => await Promise.resolve(mac),
            };
            const read = judging({
                declared: expecting({ 'disk-encrypted': 'on' }),
                host: backing(isMac, given, part),
            });
            const judged = await read(context, guest);
            return judged.rows[0]?.state;
        };

        // Then - the guest is never asked, and no other computer stands in for the Mac
        expect([
            await asked(true, true),
            await asked(true, false),
            await asked(false, true),
            guest.ran,
        ]).toStrictEqual(['needs a look', 'unknown', 'unknown', []]);
    });

    test.each([
        ['{ "ok" : true }', 0, 'as expected', undefined],
        ['{"ok":false}', 0, 'needs a look', undefined],
        ['{"ok":true}', 1, 'unknown', 'failed'],
        ['', 126, 'unknown', 'inaccessible'],
        ['', 127, 'unknown', 'absent'],
        ['{"ok":true} garbage', 0, 'unknown', 'did not say'],
        [`${' '.repeat(65_537)}{"ok":true}`, 0, 'unknown', 'too large'],
    ] as const)(
        'a declared home tool reports a bounded structured answer at exit $1',
        async (output, exit, state, reason) => {
            // Given - a carried check with an explicit location and JSON values
            const shelf = library({
                '@spwn/job': `kind: plugin
summary: Job.
checks:
    - name: job
      summary: Read the result.
      read: ['~/.local/bin/job', status]
      values: { ready: '{"ok":true}', stopped: '{"ok":false}' }
      fix: Repair it.
`,
            });

            const dev = newMachine('dev', part)
                .answer('/home/dev\n', 0, '/usr/bin/printenv', 'HOME')
                .answer(output, exit, '/home/dev/.local/bin/job', 'status');
            const result = await judging({
                ...shelf,
                plugins: async () => await Promise.resolve(['@spwn/job']),
                declared: expecting({ job: 'ready' }),
            })(context, dev);
            // Then - only a matching successful read passes
            expect([result.rows[0]?.state, dev.ran]).toStrictEqual([
                state,
                ['/usr/bin/printenv HOME', '/home/dev/.local/bin/job status'],
            ]);
            expect(result.rows[0]?.why?.includes(reason ?? '') ?? false).toBe(reason !== undefined);
        },
    );
});
