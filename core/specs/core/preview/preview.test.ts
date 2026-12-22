import { settled } from '@spwn/test/double';

import { released } from '../__setup__/machines.ts';
import { covered, create, file, pressing, preview } from './__setup__/pressing.ts';

afterEach(settled);

function readBack(json: string): unknown {
    return JSON.parse(json);
}

describe('preview', () => {
    afterEach(released);

    // invariant: a preview says everything a file would do on a new machine and asks no guest: no machine is made or
    // started, and no run reaches one.
    test('a file is previewed whole with no machine: its sources, its plugins in order, its steps and what only the machine can say', async () => {
        // Given - the composed core with no machine, and a file that names a pack and a plugin
        const { on } = await pressing();
        const before = on.asked.length;

        // When - it is previewed for Ubuntu 24.04 on arm64
        const said = await preview(on);

        // Then - everything is said, the version left to the guest, and the hypervisor was asked nothing
        expect([on.asked.slice(before), said.digest.length]).toStrictEqual([[], 64]);
        expect(said).toMatchObject({
            file,
            plugins: [
                {
                    admin: true,
                    fetches: [],
                    manager: 'apt',
                    name: 'tool',
                    packages: [{ name: 'tool', version: 'chosen at install' }],
                    requires: [],
                    summary: 'A tool.',
                },
                {
                    admin: false,
                    fetches: ['https://tools.example/setup.tgz'],
                    manager: 'a script',
                    name: 'setup',
                    packages: [],
                    requires: ['tool'],
                    summary: 'Sets the tool up.',
                },
            ],
            target: { arch: 'arm64', distro: 'ubuntu', release: '24.04', system: 'linux' },
            values: [
                { key: 'image', value: '@studio/ubuntu-24.04' },
                { key: 'packs', value: ['kit'] },
                { key: 'plugins', value: ['setup'] },
            ],
        });
        expect(said.sources.map((one) => `${one.kind} ${one.name}`)).toStrictEqual([
            `file ${file}`,
            'pack kit',
            'plugin setup',
            'plugin tool',
        ]);
        expect(
            said.steps.map((one) => `${one.key}: ${(one.does.split('\n')[0] ?? '').slice(0, 44)}`),
        ).toStrictEqual([
            'plugins: refresh the lists of apt: each version shown',
            'plugins: install tool (chosen-at-install) with apt fo',
            'plugins: run the install script of setup:',
        ]);
        expect([
            said.coverable,
            ...said.unknown.map((one) => `${one.kind}: ${one.says}`),
        ]).toStrictEqual([
            true,
            'chosen: the version of each package said to be chosen at install',
            'held: what the image already holds: a step it makes needless is left out of the plan',
        ]);
    });

    // invariant: the plan of the machine the previewed create made is covered, and the digest answered is the plan's
    // own, which an apply runs under on its word as any apply does; the preview's own digest applies nothing.
    test('the plan of the machine just created with a preview is covered, and applies by its own digest alone', async () => {
        // Given - a machine made and started with a preview
        const { on, rooted } = await pressing();
        const { digest } = await preview(on);
        await create(on, digest);

        // When - its plan is held to the preview twice, and beside it read as `machinefile plan` reads it
        const first = await covered(on, digest);
        const second = await covered(on, digest);
        const [, planned] = await on.run('machinefile', 'plan', '--on', 'dev');

        // Then - it is covered both times, by the very plan; the preview's digest and a missing word run nothing
        expect(first).toMatchObject({ absent: [], covered: true, differences: [] });
        expect([second, readBack(planned)]).toStrictEqual([first, first.plan]);
        expect(first.plan.steps[1]?.does).toBe('install tool (1.0) with apt for tool');
        const apply = ['machinefile', 'apply', '--on', 'dev', '--seen'];
        const replayed = await on.run(...apply, digest, '--yes');
        const unasked = await on.run(...apply, first.plan.digest);
        const installed = rooted.filter((one) => one.includes('install'));
        expect([replayed[0], unasked[0], installed]).toStrictEqual([2, 2, []]);
        expect(
            ['machinefile.plan-changed', 'confirmation.needed'].map((code, at) =>
                [replayed, unasked][at]?.[2].includes(code),
            ),
        ).toStrictEqual([true, true]);
    });

    // invariant: a plan that needs less than its preview showed is covered, and what it leaves out is named.
    test('a plan the guest makes shorter is covered, and what it leaves out is said', async () => {
        // Given - a guest that already holds what the script leaves
        const { guest, on } = await pressing();
        guest.holds = '/opt/setup';
        const { digest } = await preview(on);
        await create(on, digest);

        // When - its plan is held to the preview
        const said = await covered(on, digest);

        // Then - it is covered, the script said as absent
        expect(said).toMatchObject({ covered: true, differences: [] });
        expect(said.absent).toStrictEqual([
            expect.stringContaining('plugins: run the install script'),
        ]);
    });

    test.each(['apply', 'update'])(
        'the plan of an %s leaves a machine just made as covered as it was',
        async (act) => {
            // Given - a machine just made with a preview
            const { on } = await pressing();
            const { digest } = await preview(on);
            await create(on, digest);

            // When - the plan of the act is asked, and nothing runs
            const [exit] = await on.run('machinefile', act, '--on', 'dev', '--plan');

            // Then - its plan is still held to the preview, with no difference
            const { covered: held, differences } = await covered(on, digest);
            expect([exit, held, differences]).toStrictEqual([0, true, []]);
        },
    );

    test('a system Spwn makes no machine of is refused', async () => {
        // Given - the composed core
        const { on } = await pressing();

        // Then - a preview for it is refused by its own mode
        const refused = await on.run('machinefile', 'preview', file, '--system', 'windows');
        expect(refused).toStrictEqual([2, '', 'machinefile.no-target: windows']);
    });
});
