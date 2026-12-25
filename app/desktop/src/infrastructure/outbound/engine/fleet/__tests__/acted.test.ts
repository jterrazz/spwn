import { describe, expect, test } from 'vitest';

import type { Pending } from '../../../../../application/fleet/read.ts';
import { actsOf } from '../../watched.ts';
import { engineFleet } from '../fleet.ts';
import { changed, clock, FLEET, heard, holding, last, line, valueOf } from './bench.ts';
import { told } from './told.ts';

const npm = (state: string) => ({
    answer: { signins: [{ label: 'npm', provider: 'npm', state, who: '' }] },
});
const signins = (state: string) => line(npm(state));

const DEV = 'domekitchen-linux';
const SIGN_IN = { name: 'accounts.sign-in', inputs: { account: 'npm', on: 'm1' } };

// value: a window whose acts are wired, over its devices read.
function signed() {
    const engine = holding();
    const timer = clock();
    const fleet = engineFleet({ acts: actsOf(), timer, transport: engine.transport });
    heard(fleet.devices);
    engine.of('machines.list')[0]?.tell(line({ answer: FLEET }));
    return { engine, fleet, timer };
}

async function stopped() {
    const { engine, fleet } = told();
    const run = fleet.run(
        { name: 'settings.refresh', inputs: { machine: 'tmp-bench9', name: 'timezone' } },
        { kind: 'yes' },
    );
    engine
        .of('settings.refresh')[0]
        ?.tell(line({ answer: { machines: [{ machine: 'tmp-bench9', status: 'stopped' }] } }));
    await expect(run).resolves.toStrictEqual({
        kind: 'refused',
        said: 'timezone · tmp-bench9 pending (stopped)',
    });
}

async function mixed(name: string) {
    const { engine, fleet } = told();
    const set = name === 'settings.set';
    const run = fleet.run(
        { name, inputs: { name: 'timezone', for: 'all', ...(set ? { value: 'UTC' } : {}) } },
        { kind: 'yes' },
    );
    engine.of(name)[0]?.tell(
        line({
            answer: {
                effect: set ? 'kept' : 'forgotten',
                machines: [
                    { machine: 'dev', status: 'set' },
                    { machine: 'lab', status: 'unchanged' },
                    { machine: 'off', status: 'stopped' },
                    { machine: 'busy', status: 'failed' },
                    { machine: 'bad', status: 'failed', code: 'plugin.failed' },
                ],
            },
        }),
    );
    await expect(run).resolves.toStrictEqual({
        kind: 'refused',
        said: `Shared timezone choice ${set ? 'saved' : 'removed'} · dev applied · lab unchanged · off pending (stopped) · busy failed · bad failed`,
    });
}

async function applied() {
    const { engine, fleet } = told();
    const level = { kind: 'shared' } as const;
    const inputs = { name: 'timezone', value: 'UTC' };
    const run = fleet.run({ name: 'settings.set', level, inputs }, { kind: 'yes' });
    const ask = engine.of('settings.set')[0];
    expect([ask?.input, ask?.word]).toStrictEqual([
        { ...inputs, 'with-machines': 'true' },
        { target: 'This Mac', confirmed: true },
    ]);
    ask?.tell(line({ answer: { machines: [{ machine: 'lab', status: 'set' }] } }));
    await expect(run).resolves.toStrictEqual({
        kind: 'done',
        said: 'Shared timezone choice saved · lab applied',
    });
}

async function invalid() {
    const { engine, fleet } = told();
    const run = fleet.run(
        { name: 'settings.refresh', inputs: { machine: 'tmp-bench9', name: 'timezone' } },
        { kind: 'yes' },
    );
    engine.of('settings.refresh')[0]?.tell(line({ answer: { machines: [{ machine: 'lab' }] } }));
    await expect(run).resolves.toStrictEqual({
        kind: 'refused',
        said: 'timezone · could not read application results',
    });
}

function conflict() {
    const { fleet } = told();
    const name = 'settings.unset';
    const level = { kind: 'machine', machine: 'domekitchen-linux' } as const;
    expect(fleet.built(name, { name, level, inputs: { name: 'timezone', for: 'all' } })).toBe(
        false,
    );
    expect(fleet.built(name, { name, level, inputs: { name: 'timezone', with: 'machines' } })).toBe(
        false,
    );
    expect(
        fleet.built(name, {
            name,
            level: { kind: 'machine', machine: 'elsewhere' },
            inputs: { name: 'timezone' },
        }),
    ).toBe(false);
}

describe('acted', () => {
    test('distinguishes a saved choice and a successful application', applied);

    test('an incomplete outcome cannot announce success', invalid);

    test('a tagged guest cannot be widened or forwarded', conflict);

    test('a stopped refresh stays pending', stopped);

    test.each(['settings.set', 'settings.unset'])(
        '%s separates the saved choice from application',
        mixed,
    );

    test.each([
        [
            '! One-time code: SYNTH-CODE\nOpen the page',
            ': ! One-time code: SYNTH-CODE Open the page',
        ],
        ['', '. Check Accounts for the result.'],
    ])(
        'a sign-in that ran is never said signed in, and shows what %j printed',
        async (code, tail) => {
            // Given - the sign-in of npm, answered with what it printed
            const { engine, fleet } = told();
            const inputs = { account: 'npm', on: 'm1' };
            const run = fleet.run({ name: 'accounts.sign-in', inputs }, { kind: 'yes' });
            engine
                .of('accounts.sign-in')[0]
                ?.tell(line({ answer: { code, machine: 'm1', provider: 'npm' } }));

            // Then - the owner reads it, and can go on
            await expect(run).resolves.toStrictEqual({
                kind: 'done',
                said: `The sign-in to npm ran on domekitchen-linux${tail}`,
            });
        },
    );

    test('the accounts of a machine are told by the engine once a sign-in ran, and asked for by no act', async () => {
        // Given - npm signed out, on a window whose acts are wired
        const engine = holding();
        const fleet = engineFleet({ acts: actsOf(), timer: clock(), transport: engine.transport });
        heard(fleet.devices);
        engine.of('machines.list')[0]?.tell(line({ answer: FLEET }));
        const reads = heard(fleet.accounts('m1'));
        const lists = () => engine.of('accounts.list');
        lists()[0]?.tell(signins('signed-out'));
        const inputs = { account: 'npm', on: 'm1' };
        const run = fleet.run({ name: 'accounts.sign-in', inputs }, { kind: 'yes' });
        engine.of('accounts.sign-in')[0]?.tell(line({ answer: { code: '' } }));
        await run;
        await changed(engine, 'accounts.list', npm('signed-in'));

        // Then - the page says what became of it, from one question
        expect(lists()).toHaveLength(1);
        expect(reads.map((read) => read.kind)).toStrictEqual(['waiting', 'read', 'read']);
        expect(valueOf(last(reads))).toMatchObject([{ id: 'npm', signedIn: true }]);
    });

    test('an act that changes no account asks for none again', async () => {
        // Given - the accounts of a machine, read
        const { engine, fleet } = signed();
        const reads = heard(fleet.accounts('m1'));
        engine.of('accounts.list')[0]?.tell(signins('signed-in'));
        const run = fleet.run({ name: 'upkeep.set', inputs: { at: '03:00' } }, { kind: 'yes' });
        engine.of('upkeep.set')[0]?.tell(line({ answer: {} }));
        await run;

        // Then - one question to the guest, and the list never withdrawn
        expect(engine.of('accounts.list')).toHaveLength(1);
        expect(last(reads)).toMatchObject({ kind: 'read', kept: false });
    });

    test('accounts that cannot be read again say so, and never pass for the last ones', async () => {
        // Given - npm signed out, then a sign-in after which the guest does not answer
        const { engine, fleet } = signed();
        const reads = heard(fleet.accounts('m1'));
        engine.of('accounts.list')[0]?.tell(signins('signed-out'));
        const run = fleet.run(SIGN_IN, { kind: 'yes' });
        engine.of('accounts.sign-in')[0]?.tell(line({ answer: { code: '' } }));
        await run;
        const failure = { code: 'accounts.unread', when: 'the guest does not answer' };
        await changed(engine, 'accounts.list', { failure });

        // Then - unread, with a way to ask again
        expect(last(reads)).toMatchObject({ kind: 'unread', said: 'the guest does not answer' });
    });

    test('a sign-in that waits for a person says where to go, and can be left', async () => {
        // Given - a sign-in the engine names, whose service waits for an answer for good
        const { engine, fleet, timer } = signed();
        const waits: (Pending | undefined)[] = [];
        fleet.waiting?.((read) => {
            waits.push(read);
        });
        const run = fleet.run({ ...SIGN_IN, windowService: 'npm registry' }, { kind: 'yes' });
        timer.pass(600_000);
        const long = waits.at(-1);
        const held = engine.of('accounts.sign-in')[0];
        const open = held?.hung() === false;
        long?.leave?.();

        // Then - nothing left it before the owner did, and leaving never says it stopped
        expect(open).toBe(true);
        expect(long?.acting).toBe(
            'npm registry may be waiting for an answer. Sign in from a terminal on domekitchen-linux.',
        );
        await expect(run).resolves.toStrictEqual({
            kind: 'refused',
            said: 'Spwn no longer waits for the sign-in to npm registry on domekitchen-linux. It may still be running there.',
        });
        expect(held?.hung()).toBe(true);
        expect(waits.at(-1)?.acting).toBeUndefined();
    });

    test('a start that is done says what the engine answered beside it, a secret that was not handed', async () => {
        // Given - an engine whose fleet was told, and a start in flight
        const { engine, fleet } = told();
        const ran = fleet.run({ inputs: { name: DEV }, name: 'machines.start' }, { kind: 'yes' });
        await Promise.resolve();

        // When - the engine answers it with a note
        const note = 'dev started without a secret you approved: the keychain is locked.';
        engine.of('machines.start')[0]?.tell(line({ answer: { id: DEV, name: DEV, note } }));

        // Then - the window says it too
        await expect(ran).resolves.toMatchObject({ kind: 'done', said: `Started ${DEV}. ${note}` });
    });

    test('a check asked again is told by the name its owner reads, and asked by its id', async () => {
        // Given - one check of a guest, under the title its row shows
        const { engine, fleet } = signed();
        const run = fleet.run(
            {
                inputs: { machine: 'm1', only: 'clock-synced' },
                name: 'checks.run',
                windowCheck: 'Clock check',
            },
            { kind: 'yes' },
        );
        const [ask] = engine.of('checks.run');
        ask?.tell(
            line({
                answer: {
                    machine: 'm1',
                    rows: [],
                    verdict: { differ: 1, says: '1 differs', unread: 0 },
                },
            }),
        );

        // Then - no short name in what is said
        expect(ask?.input).toStrictEqual({ machine: 'm1', only: 'clock-synced' });
        await expect(run).resolves.toMatchObject({ said: 'm1 Clock check · 1 check fails' });
    });

    test.each([
        ['In order', 0, 0, 'Every check passes'],
        ['2 differ', 2, 1, '2 checks fail, 1 check not read'],
        ['Nothing declared', 0, 0, 'No checks'],
    ] as const)(
        'a look that ends « %s » is told by its checks alone',
        async (says, differ, unread, said) => {
            // Given - a machine whose checks were asked again
            const { engine, fleet } = signed();
            const run = fleet.run(
                { inputs: { machine: 'm1' }, name: 'checks.run' },
                { kind: 'yes' },
            );
            engine.of('checks.run')[0]?.tell(
                line({
                    answer: { machine: 'm1', rows: [], verdict: { differ, says, unread } },
                }),
            );

            // Then - no word of the machine as a whole
            await expect(run).resolves.toMatchObject({
                said: `domekitchen-linux · ${said}`,
            });
        },
    );
});
