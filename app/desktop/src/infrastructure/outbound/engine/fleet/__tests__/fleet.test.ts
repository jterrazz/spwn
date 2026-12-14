import { describe, expect, test } from 'vitest';

import { isUnserved } from '../../../../../application/fleet/read.ts';
import { actOf } from '../../../../../application/fleet/acts.ts';
import type { MachineMachinefile } from '../../../../../application/fleet/model.ts';
import type { View } from '../../../../../application/fleet/viewed.ts';
import { engineFleet } from '../fleet.ts';
import { clock, heard, holding, last, line, readNow, valueOf } from './bench.ts';
import { told } from './told.ts';

const DEV = 'development-linux';
const PAIRED = 'macbook-pro';
const FAR = 'far-machine';
const APPLY = { inputs: { machines: [DEV] }, name: 'machinefile.apply' };
const LISTED = line({
    answer: { files: [{ file: 'dev.yaml', matches: false, source: 'project' }] },
});
const PLANNED = line({
    answer: {
        digest: '6f5fd6b874e3a3ad',
        file: 'dev.yaml',
        machine: DEV,
        steps: [
            { does: 'install bun 1.3', key: 'plugins', run: 'mise use bun@1.3' },
            { does: 'set the timezone to UTC', key: 'settings', run: 'timedatectl' },
        ],
    },
});

// value: the view a Machinefile tab says an act from: the file it last read of its machine, and nothing else.
const viewOf = (file: MachineMachinefile): View => ({
    devices: [],
    library: [],
    machinefiles: { [file.machine]: file },
    now: 0,
    operations: [],
});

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
        // Given - an engine whose fleet was told
        const { engine, fleet } = told();

        // When - a stop is run with the yes, then a delete with the name typed, and the engine answers both
        const stopped = fleet.run(
            { inputs: { names: ['development-linux'] }, name: 'machines.stop' },
            { kind: 'yes' },
        );
        engine
            .of('machines.stop')[0]
            ?.tell(line({ answer: { id: 'm1', name: 'development-linux', state: 'stopped' } }));
        const deleted = fleet.run(
            { inputs: { name: 'tmp-bench4' }, name: 'machines.delete' },
            { kind: 'typed', name: 'tmp-bench4' },
        );
        engine
            .of('machines.delete')[0]
            ?.tell(
                line({
                    failure: { code: 'machine.no-machine', when: 'no machine is named tmp-bench4' },
                }),
            );

        // Then - the target never written in the input too, the word carried, the outcome said
        expect(engine.of('machines.stop').map(({ input, word }) => [input, word])).toStrictEqual([
            [{}, { confirmed: true, target: 'development-linux' }],
        ]);
        expect(engine.of('machines.delete').map(({ input, word }) => [input, word])).toStrictEqual([
            [{}, { target: 'tmp-bench4', typed: 'tmp-bench4' }],
        ]);
        await expect(stopped).resolves.toStrictEqual({
            kind: 'done',
            said: 'Stopped development-linux',
        });
        await expect(deleted).resolves.toStrictEqual({
            kind: 'refused',
            said: 'no machine is named tmp-bench4',
        });
    });

    test.each([
        [
            { inputs: { name: DEV }, name: 'machines.start' },
            ['machines.start', {}, { confirmed: true, target: DEV }],
        ],
        [
            { inputs: { name: 'm1' }, name: 'machines.restart' },
            ['machines.restart', {}, { confirmed: true, target: 'm1' }],
        ],
        [
            { inputs: { device: 'old-mac' }, name: 'devices.forget' },
            ['devices.forget', {}, { target: 'old-mac', typed: 'old-mac' }],
        ],
        [
            { inputs: { machine: DEV, machinefile: 'webdev' }, name: 'machinefile.follow' },
            ['machinefile.follow', { machinefile: 'webdev' }, { confirmed: true, target: DEV }],
        ],
        [
            {
                inputs: { bare: 'yes', for: DEV, name: 'awake', value: 'off' },
                name: 'settings.set',
            },
            ['settings.set', { name: 'awake', value: 'off' }, { confirmed: true, target: DEV }],
        ],
        [
            { inputs: { for: DEV, name: 'network' }, name: 'settings.unset' },
            ['settings.unset', { name: 'network' }, { confirmed: true, target: DEV }],
        ],
        [
            { inputs: { account: 'github', on: DEV }, name: 'accounts.sign-in' },
            ['accounts.sign-in', { service: 'github' }, { confirmed: true, target: DEV }],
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
            { inputs: { device: DEV, need: '3f2a9c1e' }, name: 'storage.free' },
            ['needs.fix', { id: '3f2a9c1e' }, { confirmed: true }],
        ],
    ] as const)('%o is asked as its contract declares it', async (call, asking) => {
        // Given - an engine whose fleet was told, and what it asked to read it
        const { engine, fleet } = told();
        const before = engine.asked.length;

        // When - the act is run with the name typed, and the engine answers
        const ran = fleet.run(call, { kind: 'typed', name: String(Object.values(call.inputs)[0]) });
        engine.asked[before]?.tell(line({ answer: {} }));

        // Then - one asking, by the contract's name, input and word; the form is carried
        expect(
            engine.asked.slice(before).map((one) => [one.call, one.input, one.word]),
        ).toStrictEqual([asking]);
        await expect(ran).resolves.toMatchObject({ kind: 'done' });
        expect(fleet.built(call.name, call)).toBe(true);
    });

    test.each([
        { inputs: { for: 'all', name: 'network', value: 'Tailnet only' }, name: 'settings.set' },
        {
            inputs: { for: DEV, name: 'network', value: 'x', with: 'machines' },
            name: 'settings.set',
        },
        { inputs: { for: 'all', name: 'network' }, name: 'settings.unset' },
        { inputs: { for: DEV, name: 'network', with: 'machines' }, name: 'settings.unset' },
        { inputs: { bare: 'yes', for: 'this-mac', name: 'awake', value: 'off' }, name: 'settings.set' },
        { inputs: { bare: 'yes', for: PAIRED, name: 'awake', value: 'off' }, name: 'settings.set' },
        { inputs: { for: FAR, name: 'network', value: 'x' }, name: 'settings.set' },
        { inputs: { for: 'this-mac', name: 'network' }, name: 'settings.unset' },
        { inputs: { for: PAIRED, name: 'network' }, name: 'settings.unset' },
        { inputs: { for: FAR, name: 'network' }, name: 'settings.unset' },
        { inputs: { account: 'github', on: 'this-mac' }, name: 'accounts.sign-in' },
        { inputs: { account: 'github', on: PAIRED }, name: 'accounts.sign-in' },
        { inputs: { account: 'github', on: FAR }, name: 'accounts.sign-in' },
        { inputs: { machines: ['this-mac'], seen: ['6f5f'] }, name: 'machinefile.apply' },
        { inputs: { machines: [PAIRED], seen: ['6f5f'] }, name: 'machinefile.apply' },
        { inputs: { machines: [DEV, FAR], seen: ['6f5f', '0a'] }, name: 'machinefile.apply' },
        { inputs: { machines: [DEV, 'tmp-bench4'], seen: ['6f5f'] }, name: 'machinefile.apply' },
        { inputs: { machine: PAIRED, machinefile: 'webdev' }, name: 'machinefile.follow' },
        { inputs: { name: FAR }, name: 'machines.start' },
        { inputs: { name: 'this-mac' }, name: 'machines.restart' },
        { inputs: { name: FAR }, name: 'machines.delete' },
        { inputs: { names: [DEV, FAR] }, name: 'machines.stop' },
        { inputs: { device: 'mac-mini', leftovers: 'yes' }, name: 'storage.free' },
        { inputs: { device: 'mac-mini', image: 'an-image' }, name: 'storage.free' },
        { inputs: { machines: [DEV] }, name: 'machinefile.apply' },
        { inputs: { machines: [DEV], seen: [] }, name: 'machinefile.apply' },
        { inputs: { machines: [DEV], seen: ['6f5f', '0a'] }, name: 'machinefile.apply' },
        { inputs: { machines: [DEV], only: ['node'], seen: ['6f5f'] }, name: 'machinefile.apply' },
        { inputs: { keep: 'htop', machines: [DEV], seen: ['6f5f'] }, name: 'machinefile.apply' },
        { inputs: { machines: [DEV], remove: 'htop', seen: ['6f5f'] }, name: 'machinefile.apply' },
        { inputs: { machinefile: 'webdev' }, name: 'machinefile.apply' },
        { inputs: { code: 'K7P2QX' }, name: 'devices.link' },
        { inputs: {}, name: 'devices.link' },
        { inputs: { name: DEV, key: 'ssh-ed25519 AAAA' }, name: 'devices.pair' },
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
        { inputs: { name: DEV, force: 'yes' }, name: 'machines.restart' },
        { inputs: { device: 'old' }, name: 'devices.reach' },
        { inputs: { machine: DEV }, name: 'checks.run' },
        { inputs: { name: DEV }, name: 'machines.rebuild' },
        { inputs: { name: DEV }, name: 'machines.backup' },
        { inputs: { name: DEV }, name: 'machines.keep' },
        { inputs: { rule: '1' }, name: 'rules.enable' },
        { inputs: { rule: '1' }, name: 'rules.disable' },
        { inputs: { at: '03:00' }, name: 'upkeep.set' },
        { inputs: { id: 'n1' }, name: 'needs.fix' },
    ] as const)('%o is a form no contract carries: never asked, drawn closed', async (call) => {
        // Given - an engine whose fleet was told, with one paired device, and what it asked to read them
        const { engine, fleet } = told();
        engine.of('devices.list')[0]?.tell(line({ answer: { devices: [{ name: PAIRED }] } }));
        const before = engine.asked.length;

        // When - it is run with the owner's yes
        const ran = await fleet.run(call, { kind: 'yes' });

        // Then - nothing asked, refused as not built, and its form says so before the press
        expect(ran).toStrictEqual({ kind: 'refused', said: 'not built yet' });
        expect(engine.asked.slice(before)).toStrictEqual([]);
        expect(fleet.built(call.name, call)).toBe(false);
    });

    test('an act on a machine is carried only once the devices were read: before, it is never asked', async () => {
        // Given - an engine no read of the devices told yet
        const engine = holding();
        const fleet = engineFleet({ timer: clock(), transport: engine.transport });
        const start = { inputs: { name: DEV }, name: 'machines.start' };

        // When - a start is run with the yes
        const ran = await fleet.run(start, { kind: 'yes' });

        // Then - nothing asked, and its form is closed
        expect(ran).toStrictEqual({ kind: 'refused', said: 'not built yet' });
        expect(engine.asked).toStrictEqual([]);
        expect(fleet.built(start.name, start)).toBe(false);
    });

    test('a name typed for a contract that takes the yes is carried as the yes, never as a name', async () => {
        // Given - an engine whose fleet was told
        const { engine, fleet } = told();

        // When - a restart is run with a name typed, and a delete with the yes alone
        void fleet.run({ inputs: { name: DEV }, name: 'machines.restart' }, { kind: 'typed', name: 'x' });
        void fleet.run({ inputs: { name: DEV }, name: 'machines.delete' }, { kind: 'yes' });
        await Promise.resolve();

        // Then - the restart carries the yes; the delete carries no name it was not given, for the engine to refuse
        expect(
            [...engine.of('machines.restart'), ...engine.of('machines.delete')].map((one) => [
                one.call,
                one.word,
            ]),
        ).toStrictEqual([
            ['machines.restart', { confirmed: true, target: DEV }],
            ['machines.delete', { confirmed: true, target: DEV }],
        ]);
    });

    test('an apply pressed between the list and the plan is closed, and never asked once the plan lands', async () => {
        // Given - the Machinefile of development-linux being read: its list answered, its plan not yet
        const { engine, fleet } = told();
        const reads = heard(fleet.machinefile(DEV));
        engine.of('machinefile.list')[0]?.tell(LISTED);

        // When - Apply is pressed on what is read, the plan then lands, and the owner confirms what he was shown
        const act = actOf(APPLY, viewOf(valueOf(last(reads))), fleet.built);
        engine.of('machinefile.plan')[0]?.tell(PLANNED);
        const ran = await fleet.run(act.call, { kind: 'yes' });
        const bare = await fleet.run(APPLY, { kind: 'yes' });

        // Then - the confirmation drew no plan, so it is closed, and no apply is asked: not for its call, not for the
        // call the page formed
        expect(valueOf(last(reads)).plan?.digest).toBe('6f5fd6b874e3a3ad');
        expect(act.command).toStrictEqual({ waits: 'not built yet' });
        expect([ran, bare]).toStrictEqual([
            { kind: 'refused', said: 'not built yet' },
            { kind: 'refused', said: 'not built yet' },
        ]);
        expect(engine.of('machinefile.apply')).toStrictEqual([]);
    });

    test('an apply said from a view that holds no plan is never asked, though the tab read one before', async () => {
        // Given - the Machinefile of development-linux read with its plan, and the tab left
        const { engine, fleet } = told();
        const leave = fleet.machinefile(DEV)(() => undefined);
        engine.of('machinefile.list')[0]?.tell(LISTED);
        engine.of('machinefile.plan')[0]?.tell(PLANNED);
        leave();

        // When - an apply is said from the Machines page, whose view holds no Machinefile, and confirmed
        const act = actOf(APPLY, { devices: [], library: [], now: 0, operations: [] }, fleet.built);
        const ran = await fleet.run(act.call, { kind: 'yes' });

        // Then - closed, and nothing asked
        expect(act.command).toStrictEqual({ waits: 'not built yet' });
        expect(ran).toStrictEqual({ kind: 'refused', said: 'not built yet' });
        expect(engine.of('machinefile.apply')).toStrictEqual([]);
    });

    test('an apply runs the plan its confirmation drew, handed by the digest of that plan', async () => {
        // Given - the Machinefile of development-linux read: the list, then the plan, both with no word
        const { engine, fleet } = told();
        const reads = heard(fleet.machinefile(DEV));
        engine.of('machinefile.list')[0]?.tell(LISTED);
        engine.of('machinefile.plan')[0]?.tell(PLANNED);

        // When - the apply is said from what was read, confirmed, and the engine answers
        const act = actOf(APPLY, viewOf(valueOf(last(reads))), fleet.built);
        const ran = fleet.run(act.call, { kind: 'yes' });
        engine.of('machinefile.apply')[0]?.tell(line({ answer: {} }));

        // Then - the steps drawn are the engine's, and the apply carries their digest on that machine
        expect(act.consequences).toStrictEqual([
            { text: 'install bun 1.3' },
            { text: 'set the timezone to UTC' },
        ]);
        expect(act.command).toStrictEqual({ line: `spwn machinefile apply --on ${DEV}` });
        await expect(ran).resolves.toStrictEqual({
            kind: 'done',
            said: `Applied its Machinefile to ${DEV}`,
        });
        expect(
            ['machinefile.list', 'machinefile.plan', 'machinefile.apply'].flatMap((name) =>
                engine.of(name).map((one) => [one.call, one.input, one.word]),
            ),
        ).toStrictEqual([
            ['machinefile.list', { machine: DEV }, {}],
            ['machinefile.plan', { machine: DEV }, {}],
            ['machinefile.apply', { seen: '6f5fd6b874e3a3ad' }, { confirmed: true, target: DEV }],
        ]);
    });

    test('a plan the engine refuses, or one this desktop cannot read, leaves the file drawn and no apply to run', async () => {
        // Given - an engine whose plan fails for development-linux and has no digest for tmp-bench4
        const { engine, fleet } = told();
        const dev = heard(fleet.machinefile(DEV));
        const bench = heard(fleet.machinefile('tmp-bench4'));

        // When - both lists answer, then the plans
        engine.of('machinefile.list')[0]?.tell(LISTED);
        engine.of('machinefile.list')[1]?.tell(LISTED);
        engine
            .of('machinefile.plan')[0]
            ?.tell(
                line({ failure: { code: 'machinefile.follows-none', when: 'it follows no file' } }),
            );
        engine.of('machinefile.plan')[1]?.tell(line({ answer: { digest: '', steps: [] } }));
        const act = actOf(
            { inputs: { machines: [DEV, 'tmp-bench4'] }, name: 'machinefile.apply' },
            {
                ...viewOf(valueOf(last(dev))),
                machinefiles: { [DEV]: valueOf(last(dev)), 'tmp-bench4': valueOf(last(bench)) },
            },
            fleet.built,
        );

        // Then - each file stays read with no plan, and neither apply is asked
        expect(valueOf(last(dev)).plan).toBeUndefined();
        expect(valueOf(last(bench)).plan).toBeUndefined();
        await expect(fleet.run(act.call, { kind: 'yes' })).resolves.toMatchObject({
            kind: 'refused',
        });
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
