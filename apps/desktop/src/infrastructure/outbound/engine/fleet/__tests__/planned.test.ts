import { describe, expect, test } from 'vitest';

import { actOf } from '../../../../../application/fleet/acts.ts';
import type { MachineMachinefile } from '../../../../../application/fleet/model.ts';
import type { View } from '../../../../../application/fleet/viewed.ts';
import { storeOf } from '../../store.ts';
import { waitsOf } from '../../transport.ts';
import { engineFleet } from '../fleet.ts';
import { machinefileFollowed } from '../planned.ts';
import refusals from '../refusals.generated.json' with { type: 'json' };
import { ABSENT, changed, clock, FLEET, heard, holding, last, line, valueOf } from './bench.ts';
import { told } from './told.ts';

const DEV = 'm1';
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

async function disappeared(stage: string) {
    // Given - a machine disappears while its file or plan is being read
    const engine = holding();
    const timer = clock();
    const fleet = engineFleet({ timer, transport: engine.transport });
    heard(fleet.devices);
    engine.of('machines.list')[0]?.tell(line({ answer: FLEET }));
    const reads = heard(fleet.machinefile(DEV));
    const list = engine.of('machinefile.list')[0];
    if (stage === 'plan') {
        list?.tell(LISTED);
        engine.of('machinefile.plan')[0]?.tell(ABSENT);
    }
    if (stage === 'list') {
        list?.tell({ kind: 'lost', said: 'the engine stopped' });
    }
    await changed(engine, 'machines.list', { answer: { machines: [FLEET.machines[0]] } });
    if (stage === 'between') {
        list?.tell(LISTED);
    }
    timer.pass(3000);

    // Then - a stale reply cannot publish the missing machine's plan or start another read
    expect(engine.of('machinefile.list')).toHaveLength(1);
    expect(engine.of('machinefile.plan')).toHaveLength(stage === 'plan' ? 1 : 0);
    expect(last(reads)).toMatchObject({
        kind: 'unread',
        said: 'Machinefiles are available only on This Mac and its local guests.',
    });
}

describe('planned', () => {
    test('a stalled plan retries only the plan and ignores the retired digest', () => {
        // Given - the file answered and only its plan is slow
        const { engine, fleet, timer } = told();
        const reads = heard(fleet.machinefile(DEV));
        engine.of('machinefile.list')[0]?.tell(LISTED);
        timer.pass(4000);
        const slow = last(reads);
        if (slow?.kind !== 'read' || slow.refresh?.retry === undefined) {
            throw new Error('Missing file or retry for the plan');
        }
        expect([slow.value.file, slow.value.plan]).toStrictEqual(['dev.yaml', undefined]);
        const press = slow.refresh.retry;
        press();
        engine.of('machinefile.plan')[1]?.tell(PLANNED);
        engine.of('machinefile.plan')[0]?.tell(line({ answer: { digest: 'old', steps: [] } }));

        // Then - only the fresh digest is available for review
        expect(engine.of('machinefile.list')).toHaveLength(1);
        expect(engine.of('machinefile.plan')[0]?.hung()).toBe(true);
        expect(valueOf(last(reads)).plan?.digest).toBe('6f5fd6b874e3a3ad');
        expect(engine.of('machinefile.apply')).toHaveLength(0);
    });

    test.each(['list', 'plan', 'between'])(
        'checks the seat again after it disappears at %s',
        disappeared,
    );

    test('an apply pressed between the list and the plan is closed, and never asked once the plan lands', async () => {
        // Given - the Machinefile of domekitchen-linux being read: its list answered, its plan not yet
        const { engine, fleet } = told();
        const reads = heard(fleet.machinefile(DEV));
        engine.of('machinefile.list')[0]?.tell(LISTED);

        // When - Apply is pressed on what is read, the plan then lands, and the owner confirms what he was shown
        const file = valueOf(last(reads));
        const act = actOf(APPLY, viewOf(file), fleet.built);
        engine.of('machinefile.plan')[0]?.tell(PLANNED);
        const ran = await fleet.run(act.call, { kind: 'yes' });
        const bare = await fleet.run(APPLY, { kind: 'yes' });

        // Then - the confirmation drew no plan: it is closed, and no apply is asked, by its call or the page's
        expect(valueOf(last(reads)).plan?.digest).toBe('6f5fd6b874e3a3ad');
        expect(act.command).toStrictEqual({ waits: 'Not available yet.' });
        expect([ran, bare]).toStrictEqual([
            { kind: 'refused', said: 'Not available yet.' },
            { kind: 'refused', said: 'Not available yet.' },
        ]);
        expect(engine.of('machinefile.apply')).toStrictEqual([]);
    });

    test('an apply said from a view that holds no plan is never asked, though the tab read one before', async () => {
        // Given - the Machinefile of domekitchen-linux read with its plan, and the tab left
        const { engine, fleet } = told();
        const leave = fleet.machinefile(DEV)(() => undefined);
        engine.of('machinefile.list')[0]?.tell(LISTED);
        engine.of('machinefile.plan')[0]?.tell(PLANNED);
        leave();

        // When - an apply is said from the Machines page, whose view holds no Machinefile, and confirmed
        const act = actOf(APPLY, { devices: [], library: [], now: 0, operations: [] }, fleet.built);
        const ran = await fleet.run(act.call, { kind: 'yes' });

        // Then - closed, and nothing asked
        expect(act.command).toStrictEqual({ waits: 'Not available yet.' });
        expect(ran).toStrictEqual({ kind: 'refused', said: 'Not available yet.' });
        expect(engine.of('machinefile.apply')).toStrictEqual([]);
    });

    test('an apply runs the plan its confirmation drew, handed by the digest of that plan', async () => {
        // Given - the Machinefile of domekitchen-linux read: the list, then the plan, both with no word
        const { engine, fleet } = told();
        const reads = heard(fleet.machinefile(DEV));
        engine.of('machinefile.list')[0]?.tell(LISTED);
        engine.of('machinefile.plan')[0]?.tell(PLANNED);

        // When - the apply is said from what was read, confirmed, and the engine answers
        const file = valueOf(last(reads));
        const act = actOf(APPLY, viewOf(file), fleet.built);
        const ran = fleet.run(act.call, { kind: 'yes' });
        engine.of('machinefile.apply')[0]?.tell(line({ answer: {} }));

        // Then - the steps drawn are the engine's, and the apply carries their digest on that machine
        expect(act.consequences).toStrictEqual([
            { text: 'Install bun 1.3' },
            { text: 'Set the timezone to UTC' },
        ]);
        expect(act.command).toStrictEqual({
            line: `spwn-next machinefile apply --on ${DEV} --seen 6f5fd6b874e3a3ad --yes`,
        });
        await expect(ran).resolves.toStrictEqual({
            kind: 'done',
            said: 'Applied its Machinefile to domekitchen-linux',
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
        // Given - an engine whose plan fails for domekitchen-linux and has no digest for tmp-bench9
        const { engine, fleet } = told();
        const machines = FLEET.machines.map((one) => ({ ...one, state: 'running' }));
        await changed(engine, 'machines.list', { answer: { machines } });
        const dev = heard(fleet.machinefile(DEV));
        const bench = heard(fleet.machinefile('m2'));

        // When - both lists answer, then the plans
        engine.of('machinefile.list')[0]?.tell(LISTED);
        engine.of('machinefile.list')[1]?.tell(LISTED);
        engine
            .of('machinefile.plan')[0]
            ?.tell(
                line({ failure: { code: 'machinefile.follows-none', when: 'it follows no file' } }),
            );
        engine.of('machinefile.plan')[1]?.tell(line({ answer: { digest: '', steps: [] } }));
        const files = [valueOf(last(dev)), valueOf(last(bench))] as const;
        const act = actOf(
            { inputs: { machines: [DEV, 'm2'] }, name: 'machinefile.apply' },
            { ...viewOf(files[0]), machinefiles: { [DEV]: files[0], m2: files[1] } },
            fleet.built,
        );

        // Then - each file stays read with no plan, and neither apply is asked
        expect(files.map((one) => one.plan)).toStrictEqual([undefined, undefined]);
        await expect(fleet.run(act.call, { kind: 'yes' })).resolves.toMatchObject({
            kind: 'refused',
        });
        expect(engine.of('machinefile.apply')).toStrictEqual([]);
    });

    test('a plan that waits for the list of software says so beside the file, and nowhere else', () => {
        // Given - a machine whose list of software still comes
        const engine = holding();
        const timer = clock();
        const waits = waitsOf();
        const shared: unknown[] = [];
        waits.waiting((read) => {
            shared.push(read);
        });
        const link = { timer, transport: engine.transport, waits };
        const reads = heard(machinefileFollowed({ link, store: storeOf(link) }, DEV));
        engine.of('machinefile.list')[0]?.tell(LISTED);
        timer.pass(1500);
        const failure = { code: refusals.listDownloading, type: 'failed', when: 'not yet' };
        engine.of('machinefile.plan')[0]?.tell(line({ failure }));
        const waiting = last(reads);
        engine.of('machinefile.plan')[1]?.tell(PLANNED);

        // Then - the plan comes by itself
        expect(waiting).toMatchObject({
            refresh: { acting: "Downloading Ubuntu's list of software." },
        });
        expect(last(reads)).toMatchObject({ value: { plan: { digest: '6f5fd6b874e3a3ad' } } });
        expect(shared.filter(Boolean)).toStrictEqual([]);
    });

    test('a preview refused for what the file says gives the reason, and the command as it is typed', async () => {
        // Given - a Machinefile that names a plugin the Library does not have
        const { fleet, engine } = told();
        const preview = fleet.preview?.(DEV, undefined, false);
        const failure = {
            code: 'machinefile.key-refused',
            repair: 'read the reason it gives, put it right in the file or on the machine, then run `spwn machinefile validate <file> --on <machine>`',
            subject: 'plugins: @spwn/fzf is not in the Library, near names: fd',
            when: 'what the file asks under a key could not be planned',
        };
        engine.of('machinefile.plan')[0]?.tell(line({ failure }));

        // Then - all of it is said, no flag rewritten
        await expect(preview).rejects.toThrow(
            `What the file asks under a key could not be planned: plugins: @spwn/fzf is not in the Library, near names: fd. Read the reason it gives, put it right in the file or on the machine, then run \`spwn machinefile validate <file> --on ${DEV}\`.`,
        );
    });
});
