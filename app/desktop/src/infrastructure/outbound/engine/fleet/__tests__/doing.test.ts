import { describe, expect, test } from 'vitest';

import { servedOf } from '../../../../../application/fleet/read.ts';
import { windowed } from '../../__tests__/windowed.ts';
import { ABSENT, changed, FLEET, heard, last, line, valueOf } from './bench.ts';

const START = { inputs: { name: 'm2' }, name: 'machines.start' };
const YES = { kind: 'yes' } as const;
const RUNNING = {
    machines: FLEET.machines.map((one) => (one.id === 'm2' ? { ...one, state: 'running' } : one)),
};

// value: a window whose machines were read, and the word each row says of tmp-bench9.
function rows() {
    const { engine, fleet, show, timer } = windowed();
    const reads = heard(fleet.devices);
    engine.of('machines.list')[0]?.tell(line({ answer: FLEET }));
    const guest = (read = last(reads)) =>
        servedOf(valueOf(read)[0]?.machines)?.find((one) => one.id === 'm2');
    return { engine, fleet, guest, reads, show, timer };
}

// value: one turn of the loop, after which every promise already kept has been read.
const turn = async (): Promise<void> => {
    await new Promise<void>((resolve) => {
        setImmediate(resolve);
    });
};

describe('doing', () => {
    test('a start is said at the press, done at the answer, and leaves its row once the machines were read', async () => {
        // Given - a stopped machine and its start
        const { engine, fleet, guest } = rows();
        const ran = fleet.run(START, YES);
        const pressed = [guest()?.doing, guest()?.power];
        engine.of('machines.start')[0]?.tell(line({ answer: {} }));
        await expect(ran).resolves.toMatchObject({ kind: 'done' });
        const answered = guest()?.doing;
        engine.of('machines.list')[1]?.tell(line({ answer: RUNNING }));

        // Then - never running by itself, and no word that stays
        expect(pressed).toStrictEqual(['Starting…', 'stopped']);
        expect(answered).toBe('Starting…');
        expect([guest()?.doing, guest()?.power]).toStrictEqual([undefined, 'running']);
    });

    test('a rename is said on its row until the machine is read under its new name', async () => {
        // Given - a machine and the name chosen for it
        const { engine, fleet, guest } = rows();
        const ran = fleet.run(
            { inputs: { machine: 'm2', name: 'Lab' }, name: 'machines.edit' },
            YES,
        );
        const pressed = [guest()?.doing, guest()?.name];
        engine.of('machines.edit')[0]?.tell(line({ answer: {} }));
        await ran;
        const machines = FLEET.machines.map((one) =>
            one.id === 'm2' ? { ...one, name: 'Lab' } : one,
        );
        engine.of('machines.list')[1]?.tell(line({ answer: { machines } }));

        // Then - the name changes only once it was read
        expect(pressed).toStrictEqual(['Renaming…', 'tmp-bench9']);
        expect([guest()?.doing, guest()?.name]).toStrictEqual([undefined, 'Lab']);
    });

    test('a list told before the answer leaves the word, whatever it says', async () => {
        // Given - the machine told running while its start is not answered
        const { engine, fleet, guest } = rows();
        const ran = fleet.run(START, YES);
        await changed(engine, 'machines.list', { answer: RUNNING });
        const early = guest()?.doing;
        engine.of('machines.start')[0]?.tell(line({ answer: {} }));
        await ran;
        engine
            .of('machines.list')
            .at(-1)
            ?.tell(line({ answer: RUNNING }));

        // Then - it goes at the first list read after the answer
        expect([early, guest()?.doing]).toStrictEqual(['Starting…', undefined]);
    });

    test('a refusal takes the word back at once', async () => {
        // Given - a start the engine refuses
        const { engine, fleet, guest } = rows();
        const ran = fleet.run(START, YES);
        engine
            .of('machines.start')[0]
            ?.tell(line({ failure: { code: 'machine.no-room', when: 'no room is left' } }));

        // Then - the row is as it was
        await expect(ran).resolves.toMatchObject({ kind: 'refused' });
        expect([guest()?.doing, guest()?.power]).toStrictEqual([undefined, 'stopped']);
    });

    test('an engine that goes with its answer leaves no word once its list cannot be read', async () => {
        // Given - a start whose answer never came, and a list that fails after it
        const { engine, fleet, guest } = rows();
        const ran = fleet.run(START, YES);
        engine.of('machines.start')[0]?.tell({ kind: 'lost', said: 'the engine closed' });
        await ran;
        engine.of('machines.list')[1]?.tell(ABSENT);

        // Then - the row says nothing of it
        expect(guest()?.doing).toBeUndefined();
    });

    test('a press on an old list is checked first, then sent on the first true list', async () => {
        // Given - a list being read again
        const { engine, fleet, guest, show } = rows();
        show(false);
        show(true);
        const ran = fleet.run(START, YES);
        const checked = guest()?.doing;
        const before = engine.of('machines.start').length;
        engine.of('machines.list')[1]?.tell(line({ answer: FLEET }));
        await turn();
        expect(engine.of('machines.start')).toHaveLength(1);
        const sent = guest()?.doing;
        engine.of('machines.start')[0]?.tell(line({ answer: {} }));

        // Then - nothing sent before, and one word at a time
        expect([checked, before, sent]).toStrictEqual(['Checking…', 0, 'Starting…']);
        await expect(ran).resolves.toMatchObject({ kind: 'done' });
    });

    test('a machine already running when its old row is pressed is said, and nothing is sent', async () => {
        // Given - a list being read again that says it runs
        const { engine, fleet, guest, show } = rows();
        show(false);
        show(true);
        const ran = fleet.run(START, YES);
        engine.of('machines.list')[1]?.tell(line({ answer: RUNNING }));

        // Then - one sentence, and no word left
        await expect(ran).resolves.toStrictEqual({
            kind: 'refused',
            said: 'tmp-bench9 is already running. Nothing was sent.',
        });
        expect([engine.of('machines.start').length, guest()?.doing]).toStrictEqual([0, undefined]);
    });

    test('an apply is said on the row of its machine until it was read again', async () => {
        // Given - an apply on a machine that runs
        const { engine, fleet, reads } = rows();
        const row = () =>
            servedOf(valueOf(last(reads))[0]?.machines)?.find((one) => one.id === 'm1')?.doing;
        const ran = fleet.run(
            { inputs: { machines: ['m1'], seen: 'aaaaaaaaaaaaaaaa' }, name: 'machinefile.apply' },
            YES,
        );
        const pressed = row();
        engine.of('machinefile.apply')[0]?.tell(line({ answer: {} }));
        await ran;
        engine
            .of('machines.list')
            .at(-1)
            ?.tell(line({ answer: FLEET }));

        // Then - said at the press, and gone at the end
        expect([pressed, row()]).toStrictEqual(['Applying…', undefined]);
    });
});
