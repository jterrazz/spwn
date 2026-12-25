import { activity } from '@spwn/extensions/activity';
import { awake } from '@spwn/extensions/awake';
import { settled } from '@spwn/test/double';

import { touches } from '../../../engine/facts/composition.ts';
import { watch as watching } from '../../../engine/facts/contract/facts.ts';
import type { Change } from '../../../engine/facts/contract/facts.ts';
import { strict } from '../../../extension/strict.ts';
import type { Meta } from '../../../kernel/call/call.ts';
import { background, withCancel } from '../../../kernel/confirmation/context.ts';
import { released } from '../__setup__/machines.ts';
import type { Fleet } from '../__setup__/machines.ts';
import { dev } from '../__setup__/remade.ts';

const nameOf = (key: string): string => key.split(' ', 1)[0] ?? '';

// value: the input of a read that names a machine: its selector, or the one called so; none for a read of no machine.
function machineOf({ inputs, knows }: Meta): string | undefined {
    return inputs.find(({ name, on }) => on || name === 'machine' || name === knows)?.name;
}

// value: a watch of some reads until each was told once or found gone, and its messages.
async function watched(on: Fleet, epoch: string, want: readonly object[]): Promise<Change[]> {
    const told: Change[] = [];
    const [context, cancel] = withCancel(background());
    const watch = on.calls.find((one) => one.meta().name === 'facts.watch');
    const input = JSON.stringify({ epoch, want: want.map((one) => JSON.stringify(one)) });
    const ended = watch?.invoke(context, input, (document) => {
        told.push(strict(JSON.stringify(document), watching.answers));
    });
    const heard = (): number =>
        new Set(told.flatMap(({ facts, gone }) => [...facts.map(({ key }) => key), ...gone])).size;
    while (heard() < want.length) {
        await Bun.sleep(20);
    }
    cancel();
    await ended?.catch(() => undefined);
    return told;
}

afterEach(settled);

describe('same', () => {
    afterEach(released);

    // invariant: every kept read that takes a machine is held to it here, whoever declares it: none is named.
    test('no kept read of a machine gives the answer of another that bore its name', async () => {
        // Given - every read that takes a machine, told of dev
        const { on, remade } = await dev(activity(), awake());
        const reads = on.calls
            .map((one) => one.meta())
            .filter((meta) => meta.fresh !== undefined && machineOf(meta) !== undefined);
        const want = reads.map((meta) => ({
            call: meta.name,
            input: { [machineOf(meta) ?? '']: 'dev' },
        }));
        const before = await watched(on, '', want);
        const epoch = before[0]?.epoch ?? '';
        const held = before.flatMap(({ facts }) => facts);

        // When - dev is deleted and made again, and a window comes back with what it held, then one that holds nothing
        const exits = await remade();
        const holding = want.map((one) => ({
            ...one,
            rev: held.findLast(({ key }) => nameOf(key) === one.call)?.rev,
        }));
        const [back] = await watched(on, epoch, holding);
        const after = await dev(activity(), awake());
        await watched(after.on, '', want);
        await after.remade();
        const [anew] = await watched(after.on, '', want);

        // Then - nothing of the dev before is told: the first message drops what was held, and hands no answer
        expect(exits).toStrictEqual([0, 0, 0, 0]);
        expect(new Set(held.map(({ key }) => nameOf(key)))).toStrictEqual(
            new Set(reads.map(({ name }) => name)),
        );
        expect(back).toMatchObject({ facts: [], whole: true });
        expect(anew).toMatchObject({ facts: [] });
        // And - an open window hears of it at once: each names the acts that delete a machine and make one
        const deaf = reads.filter(
            ({ fresh = { after: [], most: 0 } }) =>
                !touches(fresh, 'machines.delete') || !touches(fresh, 'machines.create'),
        );
        expect(deaf.map(({ name }) => name)).toStrictEqual([]);
    });
});
