import { describe, expect, test } from 'vitest';

import { isUnserved } from '../../../../../application/fleet/read.ts';
import { engineFleet } from '../fleet.ts';
import { clock, heard, holding, last, line, readNow, valueOf } from './bench.ts';
import { told } from './told.ts';

const DEV = 'development-linux';
const PAIRED = 'macbook-pro';
const FAR = 'far-machine';

function journalRecovery(): void {
    const engine = holding();
    const timer = clock();
    const fleet = engineFleet({ timer, transport: engine.transport });
    const reads = heard(fleet.journal);
    engine.of('journal.show')[0]?.tell({ kind: 'absent', said: 'no', at: '/socket' });
    timer.pass(2000);
    engine.of('journal.show')[1]?.tell(
        line({
            answer: {
                lines: [
                    {
                        at: '2026-01-01T00:00:00Z',
                        call: 'plugins.install',
                        outcome: 'done',
                        output: 'both streams',
                        actor: 'upkeep',
                        rule: 'disk',
                        took: 21,
                    },
                ],
            },
        }),
    );
    timer.pass(10_000);
    expect(engine.of('journal.show')).toHaveLength(2);
    expect(last(reads)).toMatchObject({
        kind: 'read',
        value: [
            { output: 'both streams', actor: 'upkeep', rule: 'disk', result: 'done', took: 21 },
        ],
    });
}

describe('fleet', () => {
    test('a journal read before launch recovers once and carries manager output', journalRecovery);

    test('the reads no engine call serves answer unserved at once, and ask nothing', () => {
        // Given - an engine
        const engine = holding();
        const fleet = engineFleet({ timer: clock(), transport: engine.transport });

        const reads: unknown[] = [readNow(fleet.usage('dev', 'cpu', '1h'))];

        // Then - each unserved, nothing asked for them
        expect(reads.map((read) => isUnserved(read))).toStrictEqual([true]);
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
        engine.of('machines.delete')[0]?.tell(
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
            {
                inputs: { bare: 'yes', for: DEV, name: 'timezone', value: 'off' },
                name: 'settings.set',
            },
            `timezone set on ${DEV}`,
        ],
        [
            { inputs: { for: DEV, name: 'language' }, name: 'settings.unset' },
            `language removed for ${DEV}`,
        ],
    ] as const)('%o done says the setting and its place: %s', async (call, said) => {
        // Given - an engine whose fleet was told
        const { engine, fleet } = told();

        // When - the setting act is run with the yes, and the engine answers
        const ran = fleet.run(call, { kind: 'yes' });
        engine.of(call.name)[0]?.tell(line({ answer: {} }));

        // Then - the live line names the setting, never the machine alone
        await expect(ran).resolves.toStrictEqual({ kind: 'done', said });
    });

    test.each([
        [
            { inputs: { machine: DEV, only: 'tz' }, name: 'checks.run' },
            ['checks.run', { machine: DEV, only: 'tz' }, {}],
        ],
        [
            { inputs: { device: 'mini' }, name: 'devices.reach' },
            ['devices.reach', { device: 'mini' }, {}],
        ],
        [
            { inputs: { name: 'mini' }, name: 'devices.link' },
            ['devices.link', { name: 'mini' }, { confirmed: true }],
        ],
        [
            { inputs: { rule: 'disk' }, name: 'rules.disable' },
            ['rules.disable', { rule: 'disk' }, { confirmed: true }],
        ],
        [
            { inputs: { rule: 'disk' }, name: 'rules.enable' },
            ['rules.enable', { rule: 'disk' }, {}],
        ],
        [{ inputs: { at: '03:00' }, name: 'upkeep.set' }, ['upkeep.set', { at: '03:00' }, {}]],
        [
            { inputs: { machine: DEV, name: 'timezone' }, name: 'settings.refresh' },
            ['settings.refresh', { name: 'timezone' }, { target: DEV, confirmed: true }],
        ],
        [
            { inputs: { for: 'all', name: 'timezone', seen: 'abcd' }, name: 'settings.unset' },
            [
                'settings.unset',
                { name: 'timezone', all: 'true', seen: 'abcd' },
                { confirmed: true },
            ],
        ],
        [
            {
                inputs: { machines: ['m1'], only: ['a', 'b'], seen: ['x'] },
                name: 'machinefile.apply',
            },
            ['machinefile.apply', { only: 'a,b', seen: 'x' }, { target: 'm1', confirmed: true }],
        ],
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
            { inputs: { machine: 'm1', machinefile: 'webdev' }, name: 'machinefile.follow' },
            ['machinefile.follow', { machinefile: 'webdev' }, { confirmed: true, target: 'm1' }],
        ],
        [
            {
                inputs: { bare: 'yes', for: DEV, name: 'timezone', value: 'off' },
                name: 'settings.set',
            },
            ['settings.set', { name: 'timezone', value: 'off' }, { confirmed: true, target: DEV }],
        ],
        [
            { inputs: { for: DEV, name: 'language' }, name: 'settings.unset' },
            ['settings.unset', { name: 'language' }, { confirmed: true, target: DEV }],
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
        engine.asked[before]?.tell(
            line({
                answer: call.name.startsWith('settings.')
                    ? { machines: [{ machine: DEV, status: 'set' }] }
                    : {},
            }),
        );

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
        {
            inputs: { bare: 'yes', for: 'this-mac', name: 'awake', value: 'off' },
            name: 'settings.set',
        },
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
        { inputs: { machines: ['m1', FAR], seen: ['6f5f', '0a'] }, name: 'machinefile.apply' },
        { inputs: { machines: ['m1', 'm2'], seen: ['6f5f'] }, name: 'machinefile.apply' },
        { inputs: { machine: PAIRED, machinefile: 'webdev' }, name: 'machinefile.follow' },
        { inputs: { name: FAR }, name: 'machines.start' },
        { inputs: { name: 'this-mac' }, name: 'machines.restart' },
        { inputs: { name: FAR }, name: 'machines.delete' },
        { inputs: { names: [DEV, FAR] }, name: 'machines.stop' },
        { inputs: { device: 'mac-mini', leftovers: 'yes' }, name: 'storage.free' },
        { inputs: { device: 'mac-mini', image: 'an-image' }, name: 'storage.free' },
        { inputs: { machines: ['m1'] }, name: 'machinefile.apply' },
        { inputs: { machines: ['m1'], seen: [] }, name: 'machinefile.apply' },
        { inputs: { machines: ['m1'], seen: ['6f5f', '0a'] }, name: 'machinefile.apply' },
        { inputs: { keep: 'htop', machines: ['m1'], seen: ['6f5f'] }, name: 'machinefile.apply' },
        { inputs: { machines: ['m1'], remove: 'htop', seen: ['6f5f'] }, name: 'machinefile.apply' },
        { inputs: { machinefile: 'webdev' }, name: 'machinefile.apply' },
        { inputs: { code: 'obsolete' }, name: 'devices.link' },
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
        { inputs: { machine: FAR }, name: 'machines.rebuild' },
        { inputs: { machine: PAIRED }, name: 'machines.keep' },
        { inputs: { machine: 'm1', extra: 'x' }, name: 'machines.keep' },
        { inputs: { name: DEV }, name: 'machines.rebuild' },
        { inputs: { name: DEV }, name: 'machines.keep' },
        { inputs: { rule: '1' }, name: 'rules.enable' },
        { inputs: { rule: '1' }, name: 'rules.disable' },
        { inputs: { id: 'n1' }, name: 'needs.fix' },
    ] as const)('%o is a form no contract carries: never asked, drawn closed', async (call) => {
        // Given - an engine whose fleet was told, with one paired device, and what it asked to read them
        const { engine, fleet } = told();
        engine.of('devices.list')[0]?.tell(line({ answer: { devices: [{ name: PAIRED }] } }));
        const before = engine.asked.length;

        // When - it is run with the owner's yes
        const ran = await fleet.run(call, { kind: 'yes' });

        // Then - nothing asked, refused as not built, and its form says so before the press
        const said =
            call.name === 'machines.rebuild'
                ? 'rebuild is not available yet: it needs identity-bound hypervisor ports'
                : 'not built yet';
        expect(ran).toStrictEqual({ kind: 'refused', said });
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
        void fleet.run(
            { inputs: { name: DEV }, name: 'machines.restart' },
            { kind: 'typed', name: 'x' },
        );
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
});

describe('the file before creation',()=>{
    test('only reads image and size from the selected Machinefile',()=>{
        // Given - a local Library file with a non-default image
        const engine=holding();
        const fleet=engineFleet({timer:clock(),transport:engine.transport});
        const reads=fleet.defaults && heard(fleet.defaults('@spwn/web'));
        const requests=engine.of('machinefile.explain');

        // Then - the exact image and three declared resources reach the sheet
        expect(requests.map(one=>one.input)).toStrictEqual(['image','size'].map(key=>({file:'@spwn/web',machine:'This Mac',key})));
        requests[0]?.tell(line({answer:{values:[{key:'image',value:'@spwn/debian'}]}}));
        requests[1]?.tell(line({answer:{values:[{key:'size',value:{cpus:3,memory:'6G',disk:'90G'}}]}}));
        expect(reads?.at(-1)).toMatchObject({kind:'read',value:{image:'debian',cpus:'3',memory:'6G',disk:'90G'}});
    });
});

describe('reviewing a temporary disk',()=>{
    test('only an identified disk can be offered and a replacement stops the delete',async()=>{
        // Given - the same id but a different creation after review
        const engine=holding();
        const fleet=engineFleet({timer:clock(),transport:engine.transport});
        heard(fleet.devices);
        const disks=heard(fleet.leftovers);
        const machine={id:'test',name:'Test',state:'stopped',ephemeral:true};
        engine.of('machines.watch')[0]?.tell(line({each:{machines:[machine]}}));
        const disk={origin:'ubuntu',creation:'test@2',disk:64};
        engine.of('machines.show')[0]?.tell(line({answer:{...machine,leftover:disk}}));
        expect(valueOf(last(disks))).toStrictEqual([{device:'this-mac',machine:'test',size:64,review:disk}]);
        const call={name:'machines.delete',inputs:{name:'test'},reviewedDisk:disk};
        const ran=fleet.run(call,{kind:'typed',name:'test'});
        engine.of('machines.show')[1]?.tell(line({answer:{...machine,leftover:{...disk,creation:'test@3'}}}));

        // Then - a stale decision cannot erase another guest
        await expect(ran).resolves.toMatchObject({kind:'refused'});
        expect(engine.of('machines.delete')).toHaveLength(0);
    });
});
