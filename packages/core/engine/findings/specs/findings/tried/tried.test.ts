import { thisMac } from '../../../../../extension/machine.ts';
import { background } from '../../../../../kernel/confirmation/context.ts';
import { inProcess } from '../../../../../kernel/record/process.ts';
import { admitting } from '../../../../device/contract/presented.ts';
import {
    book,
    code,
    device,
    fleet,
    handlerOf,
    id,
    intrusions,
    invoke,
    listed,
    need,
    needsFrom,
    needsOf,
} from '../../../__tests__/findings/mac.ts';
import { compose } from '../../../composition.ts';
import type { Given } from '../../../composition.ts';

const context = background();
const keyOfStudio = 'SHA256:studio';
const keyOfOther = 'SHA256:other';

describe('tried', () => {
    test('testWhatADeviceTriedIsANeedOfThisMacThatOutlivesARestart', async () => {
        // Given - a memory, and a book that lets studio in
        const shelf = inProcess();
        const given: Given = {
            machines: fleet(thisMac),
            peers: book(device('studio', keyOfStudio)),
            shelf: () => shelf,
        };
        const before = intrusions(await listed(given));

        // When - studio tries twice, the engine restarts, the need is cleared, and studio tries again
        const composed = compose(given);
        await composed.tried(context, device('studio', keyOfStudio));
        await composed.tried(context, device('studio', keyOfStudio));
        const restarted = await listed(given);
        const held = compose(given);
        await handlerOf(held.calls, 'needs.clear').invoke(
            context,
            id(restarted.needs[0] ?? need({})),
        );
        const afterClear = intrusions(await needsOf(held.calls, '{}'));
        await held.tried(context, device('studio', keyOfStudio));
        const afterFrame = intrusions(await needsOf(held.calls, '{}'));

        // Then - one bad need of this Mac, counted on it, said again at the next frame after a clear
        expect({
            afterClear,
            afterFrame: [afterFrame.length, afterFrame[0]?.includes('studio tried 3 times')],
            before,
            held: [restarted.counts[0], restarted.needs[0]?.machine, restarted.needs[0]?.from],
            said: intrusions(restarted),
        }).toStrictEqual({
            afterClear: [],
            afterFrame: [1, true],
            before: [],
            held: [{ machine: thisMac, needs: 1 }, thisMac, thisMac],
            said: [
                'bad: studio tried 2 times to reach what this Mac answers to itself alone, and nothing it sent ran',
            ],
        });
    });

    test('testWhatADeviceTriedIsSaidOfItsKeyAloneAndRunsNothing', async () => {
        // Given - a memory where the key of another device tried once
        const shelf = inProcess();
        const at = (...rows: readonly ReturnType<typeof device>[]): Given => ({
            machines: fleet(thisMac),
            peers: book(...rows),
            shelf: () => shelf,
        });
        await compose(at()).tried(context, device('mini', keyOfOther));
        await compose(at()).tried(context, device('anonymous'));
        const cases = [
            { rows: [device('anonymous')], want: [] },
            { rows: [device('mini', keyOfStudio)], want: [] },
            { rows: [device('studio', keyOfStudio)], want: [] },
            { rows: [], want: [] },
            {
                rows: [device('studio', keyOfStudio), device('old-mini', keyOfOther)],
                want: [
                    'bad: old-mini tried once to reach what this Mac answers to itself alone, and nothing it sent ran',
                ],
            },
        ];

        // When - books of each kind are read, the need is shown and fixed, and a far Mac lists
        const read = [];
        for (const one of cases) {
            const seen = await listed(at(...one.rows));
            read.push(intrusions(seen));
        }
        const given = at(device('old-mini', keyOfOther));
        const { needs } = await listed(given);
        const tried = needs[0] ?? need({});
        const [shown, showError] = await invoke(given, 'needs.show', id(tried));
        const [, fixed] = await invoke(given, 'needs.fix', id(tried));
        const asked = await handlerOf(compose(given).calls, 'needs.list').invoke(
            admitting(context, device('laptop')),
            '{}',
        );

        // Then - said of its key alone, carrying no call, fixed by hand, and never told to a far Mac
        expect({
            fixed: code(fixed),
            read,
            shown: [shown.includes('"fix"'), showError, tried.repair],
            told: intrusions(needsFrom(asked)),
        }).toStrictEqual({
            fixed: 'findings.by-hand',
            read: cases.map((one) => one.want),
            shown: [
                false,
                undefined,
                'if old-mini is not a Mac of yours, forget it at this Mac: it reaches nothing from then on',
            ],
            told: [],
        });
    });
});
