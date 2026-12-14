import { describe, expect, test } from 'vitest';

import { isUnserved } from '../../../../../application/fleet/read.ts';
import { engineFleet } from '../fleet.ts';
import { clock, heard, holding, last, line, readNow, valueOf } from './bench.ts';

const APPLY = { inputs: { machines: ['dev'] }, name: 'machinefile.apply' };

describe('fleet', () => {
    test('the reads no engine call serves answer unserved at once, and ask nothing', () => {
        // Given - an engine
        const engine = holding();
        const fleet = engineFleet({ timer: clock(), transport: engine.transport });

        // When - health, rules, journal and usage are read
        const reads: unknown[] = [
            readNow(fleet.health),
            readNow(fleet.rules),
            readNow(fleet.journal),
            readNow(fleet.usage('dev', 'cpu', '1h')),
        ];

        // Then - each unserved, nothing asked for them
        expect(reads.map((read) => isUnserved(read))).toStrictEqual([true, true, true, true]);
        expect(engine.asked).toStrictEqual([]);
    });

    test("each operation the engine tells, its step the one running, its steps' usual length unserved", () => {
        // Given - an engine
        const engine = holding();
        const reads = heard(
            engineFleet({ timer: clock(), transport: engine.transport }).operations,
        );
        const operation = {
            by: 'desktop',
            call: 'machines.create',
            cancellable: true,
            id: 'op1',
            label: 'Spawning dev-2…',
            started: 1000,
            state: 'running',
            steps: [
                { name: 'The system image', state: 'done' },
                { name: 'Boot', state: 'running' },
            ],
            target: { kind: 'machine', name: 'dev-2' },
        };

        // When - the list answers it
        engine.of('operations.list')[0]?.tell(line({ answer: { operations: [operation] } }));

        // Then - one spawn on step 1
        const [one] = valueOf(last(reads));
        expect([
            one?.id,
            one?.label,
            one?.target,
            one?.step,
            one?.spawn,
            one?.cancellable,
        ]).toStrictEqual(['op1', 'Spawning dev-2…', 'dev-2', 1, true, true]);
        expect(one?.steps.every((step) => isUnserved(step.usual))).toBe(true);
        expect(isUnserved(one?.stepStarted)).toBe(true);
    });

    test('an act is asked once with its word, what it is made on named once as its target, and what it became is said', async () => {
        // Given - an engine
        const engine = holding();
        const fleet = engineFleet({ timer: clock(), transport: engine.transport });

        // When - a stop is run with the yes, then a delete with the name typed, and the engine answers both
        const stopped = fleet.run(
            { inputs: { names: ['development-linux'] }, name: 'machines.stop' },
            { kind: 'yes' },
        );
        engine
            .of('machines.stop')[0]
            ?.tell(line({ answer: { id: 'm1', name: 'development-linux', state: 'stopped' } }));
        const deleted = fleet.run(
            { inputs: { name: 'dev' }, name: 'machines.delete' },
            { kind: 'typed', name: 'dev' },
        );
        engine
            .of('machines.delete')[0]
            ?.tell(
                line({ failure: { code: 'machine.no-machine', when: 'no machine is named dev' } }),
            );

        // Then - the target never written in the input too, the word carried, the outcome said
        expect(engine.of('machines.stop').map(({ input, word }) => [input, word])).toStrictEqual([
            [{}, { confirmed: true, target: 'development-linux' }],
        ]);
        expect(engine.of('machines.delete').map(({ input, word }) => [input, word])).toStrictEqual([
            [{}, { target: 'dev', typed: 'dev' }],
        ]);
        await expect(stopped).resolves.toStrictEqual({
            kind: 'done',
            said: 'Stopped development-linux',
        });
        await expect(deleted).resolves.toStrictEqual({
            kind: 'refused',
            said: 'no machine is named dev',
        });
    });

    test.each([
        [
            { inputs: { name: 'dev' }, name: 'machines.start' },
            ['machines.start', {}, { confirmed: true, target: 'dev' }],
        ],
        [
            { inputs: { name: 'dev' }, name: 'machines.restart' },
            ['machines.restart', {}, { confirmed: true, target: 'dev' }],
        ],
        [
            { inputs: { device: 'old-mac' }, name: 'devices.forget' },
            ['devices.forget', {}, { target: 'old-mac', typed: 'old-mac' }],
        ],
        [
            { inputs: { machine: 'dev', machinefile: 'webdev' }, name: 'machinefile.follow' },
            ['machinefile.follow', { machinefile: 'webdev' }, { confirmed: true, target: 'dev' }],
        ],
        [
            {
                inputs: { bare: 'yes', for: 'dev', name: 'awake', value: 'off' },
                name: 'settings.set',
            },
            ['settings.set', { name: 'awake', value: 'off' }, { confirmed: true, target: 'dev' }],
        ],
        [
            { inputs: { for: 'dev', name: 'network' }, name: 'settings.unset' },
            ['settings.unset', { name: 'network' }, { confirmed: true, target: 'dev' }],
        ],
        [
            { inputs: { account: 'github', on: 'dev' }, name: 'accounts.sign-in' },
            ['accounts.sign-in', { service: 'github' }, { confirmed: true, target: 'dev' }],
        ],
        [
            { inputs: { image: 'macos-tahoe-base' }, name: 'images.update' },
            ['images.update', { image: 'macos-tahoe-base' }, { confirmed: true }],
        ],
        [
            { inputs: { id: '0f3a' }, name: 'operations.cancel' },
            ['operations.cancel', { id: '0f3a' }, { confirmed: true }],
        ],
        [
            { inputs: { device: 'dev', need: '3f2a9c1e' }, name: 'storage.free' },
            ['needs.fix', { id: '3f2a9c1e' }, { confirmed: true }],
        ],
    ] as const)('%o is asked as its contract declares it', async (call, [name, input, word]) => {
        // Given - an engine
        const engine = holding();
        const fleet = engineFleet({ timer: clock(), transport: engine.transport });

        // When - the act is run with the name typed, and the engine answers
        const ran = fleet.run(call, { kind: 'typed', name: String(Object.values(call.inputs)[0]) });
        engine.asked[0]?.tell(line({ answer: {} }));

        // Then - one asking, by the contract's name, input and word; the form is carried
        expect(engine.asked.map((one) => [one.call, one.input, one.word])).toStrictEqual([
            [name, input, word],
        ]);
        await expect(ran).resolves.toMatchObject({ kind: 'done' });
        expect(fleet.built(call.name, call)).toBe(true);
    });

    test.each([
        { inputs: { for: 'all', name: 'network', value: 'Tailnet only' }, name: 'settings.set' },
        {
            inputs: { for: 'mac-mini', name: 'network', value: 'x', with: 'machines' },
            name: 'settings.set',
        },
        { inputs: { for: 'all', name: 'network' }, name: 'settings.unset' },
        { inputs: { for: 'mac-mini', name: 'network', with: 'machines' }, name: 'settings.unset' },
        { inputs: { device: 'mac-mini', leftovers: 'yes' }, name: 'storage.free' },
        { inputs: { device: 'mac-mini', image: 'an-image' }, name: 'storage.free' },
        { inputs: { machines: ['dev'], only: ['node'] }, name: 'machinefile.apply' },
        { inputs: { keep: 'htop', machines: ['dev'] }, name: 'machinefile.apply' },
        { inputs: { machines: ['dev'], remove: 'htop' }, name: 'machinefile.apply' },
        { inputs: { machinefile: 'webdev' }, name: 'machinefile.apply' },
        { inputs: { code: 'K7P2QX' }, name: 'devices.link' },
        { inputs: {}, name: 'devices.link' },
        { inputs: { name: 'dev', key: 'ssh-ed25519 AAAA' }, name: 'devices.pair' },
        {
            inputs: {
                count: '1',
                machinefile: 'webdev',
                name: 'dev-2',
                names: ['dev-2'],
                on: 'mac-mini',
            },
            name: 'machines.create',
        },
        { inputs: { name: '' }, name: 'machines.start' },
        { inputs: { name: 'dev', force: 'yes' }, name: 'machines.restart' },
        { inputs: { device: 'old' }, name: 'devices.reach' },
        { inputs: { machine: 'dev' }, name: 'checks.run' },
        { inputs: { name: 'dev' }, name: 'machines.rebuild' },
        { inputs: { name: 'dev' }, name: 'machines.backup' },
        { inputs: { name: 'dev' }, name: 'machines.keep' },
        { inputs: { rule: '1' }, name: 'rules.enable' },
        { inputs: { rule: '1' }, name: 'rules.disable' },
        { inputs: { at: '03:00' }, name: 'upkeep.set' },
        { inputs: { id: 'n1' }, name: 'needs.fix' },
    ] as const)('%o is a form no contract carries: never asked, drawn closed', async (call) => {
        // Given - an engine
        const engine = holding();
        const fleet = engineFleet({ timer: clock(), transport: engine.transport });

        // When - it is run with the owner's yes
        const ran = await fleet.run(call, { kind: 'yes' });

        // Then - nothing asked, refused as not built, and its form says so before the press
        expect(ran).toStrictEqual({ kind: 'refused', said: 'not built yet' });
        expect(engine.asked).toStrictEqual([]);
        expect(fleet.built(call.name, call)).toBe(false);
    });

    test('a name typed for a contract that takes the yes is carried as the yes, never as a name', async () => {
        // Given - an engine
        const engine = holding();
        const fleet = engineFleet({ timer: clock(), transport: engine.transport });

        // When - a restart is run with a name typed, and a delete with the yes alone
        void fleet.run(
            { inputs: { name: 'dev' }, name: 'machines.restart' },
            { kind: 'typed', name: 'x' },
        );
        void fleet.run({ inputs: { name: 'dev' }, name: 'machines.delete' }, { kind: 'yes' });
        await Promise.resolve();

        // Then - the restart carries the yes; the delete carries no name it was not given, for the engine to refuse
        expect(engine.asked.map((one) => [one.call, one.word])).toStrictEqual([
            ['machines.restart', { confirmed: true, target: 'dev' }],
            ['machines.delete', { confirmed: true, target: 'dev' }],
        ]);
    });

    test('an apply of a machine whose plan was not read here is never asked', async () => {
        // Given - an engine, and no Machinefile read
        const engine = holding();
        const fleet = engineFleet({ timer: clock(), transport: engine.transport });

        // When - an apply is run with the yes
        const early = await fleet.run(APPLY, { kind: 'yes' });

        // Then - nothing asked, and why
        expect(early).toStrictEqual({
            kind: 'refused',
            said: 'the plan of dev was not read here: open its Machinefile tab, then apply',
        });
        expect(engine.asked).toStrictEqual([]);
    });

    test('an apply runs the plan the window read, handed by its digest, and that plan once', async () => {
        // Given - an engine, and the Machinefile of dev read: the list, then the plan, both with no word
        const engine = holding();
        const fleet = engineFleet({ timer: clock(), transport: engine.transport });
        const reads = heard(fleet.machinefile('dev'));
        engine.of('machinefile.list')[0]?.tell(
            line({
                answer: { files: [{ file: 'dev.yaml', matches: false, source: 'project' }] },
            }),
        );
        engine.of('machinefile.plan')[0]?.tell(
            line({
                answer: {
                    digest: '6f5fd6b874e3a3ad',
                    file: 'dev.yaml',
                    machine: 'dev',
                    steps: [
                        { does: 'install bun 1.3', key: 'plugins', run: 'mise use bun@1.3' },
                        { does: 'set the timezone to UTC', key: 'settings', run: 'timedatectl' },
                    ],
                },
            }),
        );

        // When - the apply is run with the yes and the engine answers, then it is run again
        const ran = fleet.run(APPLY, { kind: 'yes' });
        engine.of('machinefile.apply')[0]?.tell(line({ answer: {} }));
        const done = await ran;
        const again = await fleet.run(APPLY, { kind: 'yes' });

        // Then - the plan served in the engine's words, its digest handed on that machine, and spent once it ran
        expect(valueOf(last(reads)).plan).toStrictEqual({
            digest: '6f5fd6b874e3a3ad',
            steps: ['install bun 1.3', 'set the timezone to UTC'],
        });
        expect(done).toStrictEqual({ kind: 'done', said: 'Applied its Machinefile to dev' });
        expect(again.kind).toBe('refused');
        expect(engine.asked.map((one) => [one.call, one.input, one.word])).toStrictEqual([
            ['machinefile.list', { machine: 'dev' }, {}],
            ['machinefile.plan', { machine: 'dev' }, {}],
            ['machinefile.apply', { seen: '6f5fd6b874e3a3ad' }, { confirmed: true, target: 'dev' }],
        ]);
    });

    test('a plan the engine refuses, or one this desktop cannot read, leaves the file drawn and no apply to run', async () => {
        // Given - an engine whose plan fails for dev and has no digest for web
        const engine = holding();
        const fleet = engineFleet({ timer: clock(), transport: engine.transport });
        const dev = heard(fleet.machinefile('dev'));
        const web = heard(fleet.machinefile('web'));
        const listed = line({
            answer: { files: [{ file: 'a.yaml', matches: true, source: 'project' }] },
        });

        // When - both lists answer, then the plans
        engine.of('machinefile.list')[0]?.tell(listed);
        engine.of('machinefile.list')[1]?.tell(listed);
        engine
            .of('machinefile.plan')[0]
            ?.tell(
                line({ failure: { code: 'machinefile.follows-none', when: 'it follows no file' } }),
            );
        engine.of('machinefile.plan')[1]?.tell(line({ answer: { digest: '', steps: [] } }));

        // Then - each file stays read with no plan, and neither apply is asked
        expect(valueOf(last(dev)).plan).toBeUndefined();
        expect(valueOf(last(web)).plan).toBeUndefined();
        await expect(
            fleet.run(
                { inputs: { machines: ['dev', 'web'] }, name: 'machinefile.apply' },
                { kind: 'yes' },
            ),
        ).resolves.toMatchObject({ kind: 'refused' });
        expect(engine.of('machinefile.apply')).toStrictEqual([]);
    });

    test('a call no engine has is never asked, and is refused as not built', async () => {
        // Given - an engine
        const engine = holding();
        const fleet = engineFleet({ timer: clock(), transport: engine.transport });

        // When - a rebuild is run
        const ran = await fleet.run(
            { inputs: { name: 'dev' }, name: 'machines.rebuild' },
            { kind: 'typed', name: 'dev' },
        );

        // Then - nothing asked
        expect(ran).toStrictEqual({ kind: 'refused', said: 'not built yet' });
        expect(engine.asked).toStrictEqual([]);
        expect(fleet.built('machines.rebuild')).toBe(false);
    });
});
