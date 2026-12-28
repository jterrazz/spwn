import { background } from '../../../../../kernel/confirmation/context.ts';
import { from } from '../../../../../kernel/failure/mode.ts';
import { inProcess } from '../../../../../kernel/record/process.ts';
import { composed, dumped, toldOf } from '../../../__tests__/engine/switches/composed.ts';
import type { Ground } from '../../../__tests__/engine/switches/composed.ts';
import { openSwitches } from '../../../internal/application/rows.ts';
import { Switches } from '../../../internal/application/switches.ts';

const context = background();
const enable = ['chosen', 'enable', '--on', 'dev'];

const follows = (declared: string): Ground => ({ declared, follows: 'Machinefile' });

// value: the switches of dev, whose file writes that of the extensions.
function reading(declared: string) {
    const shelf = inProcess();
    return new Switches({
        book: () => openSwitches(shelf),
        declared: async () => await Promise.resolve(['Machinefile', declared, true] as const),
        locate: async (_context, name) => await Promise.resolve(name),
        names: ['chosen'],
        opted: ['chosen'],
    });
}

async function said(asked: Promise<string>): Promise<string> {
    try {
        return `answered ${JSON.stringify(await asked)}`;
    } catch (error) {
        return from(error).message;
    }
}

describe('planned', () => {
    test.each(['{"chosen":"maybe"}', '["chosen"]'])(
        'with the extensions of the file written %s, the plan of an enable is refused as the enable, and nothing is kept',
        async (declared) => {
            // Given - dev follows a file whose line for the extension cannot be read
            const { run } = await composed(follows(declared));
            const before = await dumped(run);

            // When - an enable is foretold, then asked with the name typed again
            const plan = await toldOf(run, ...enable, '--plan');
            const asked = await toldOf(run, ...enable, '--confirm', 'dev');
            const after = await dumped(run);

            // Then - both are refused in the same words, which name the line, and no switch is written
            expect(plan).toStrictEqual(asked);
            expect(plan[0]).toBe(2);
            expect(plan[2]).toStartWith('engine.bad-switches');
            expect(after).toBe(before);
        },
    );

    test.each(['{"chosen":"maybe"}', '["chosen"]'])(
        'the file that names an extension is never said empty when it is written %s: its read fails as the turn does',
        async (declared) => {
            // Given - the switches of a machine whose file cannot be read for the extension
            const switches = reading(declared);

            // When - the file that names them is read, and their switch is turned
            const named = await said(switches.fileNaming(context, 'dev', 'chosen'));
            const turned = await said(switches.own(context, 'dev', 'chosen', true));

            // Then - both fail in the same words
            expect(named).toBe(turned);
            expect(named).toStartWith('engine.bad-switches');
        },
    );

    test('the file is named when it decides, and empty when it says nothing of the extension', async () => {
        // Given - a file that turns the extension off, and one that names no extension
        const off = reading('{"chosen":"off"}');
        const silent = reading('{}');

        // When - the file that names the extension is read in each
        const named = await off.fileNaming(context, 'dev', 'chosen');
        const none = await silent.fileNaming(context, 'dev', 'chosen');

        // Then - the first is named, and the second is not
        expect([named, none]).toStrictEqual(['Machinefile', '']);
    });

    test('a machine has a switch of its own once it is turned there, never by the choice made for every machine', async () => {
        // Given - the extension turned on for every machine
        const switches = reading('{}');
        await switches.chosen.keep(context, 'all', { machine: '', name: 'chosen' }, true);
        const read = async () => [
            await switches.turnedOn(context, 'dev', 'chosen'),
            await switches.turnedHere(context, 'dev', 'chosen'),
        ];

        // When - it is read before and after the machine's own switch is turned
        const wide = await read();
        await switches.own(context, 'dev', 'chosen', true);
        const own = await read();

        // Then - it is on both times, and by its own switch the second time alone
        expect([wide, own]).toStrictEqual([
            [true, false],
            [true, true],
        ]);
    });
});
