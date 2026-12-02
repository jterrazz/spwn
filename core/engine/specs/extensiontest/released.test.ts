import { bind } from '../../../extension/bind.ts';
import type { Extension } from '../../../extension/extension.ts';
import { thisMac } from '../../../extension/machine.ts';
import { wire } from '../../../kernel/schema/schema.ts';
import { newMachine } from './__setup__/machine.ts';

const lampState = wire.document('', { lit: wire.bool() });

const lampLook = {
    answers: lampState,
    errors: [],
    example: 'lamp look',
    inputs: {},
    mark: 'reads',
    name: 'lamp.look',
    summary: 'Look at the lamp.',
} as const;

const lampLight = { ...lampLook, example: 'lamp light', name: 'lamp.light', summary: 'Light the lamp.' };

const lampBreak = {
    ...lampLook,
    confirm: () => ({ consequence: 'the lamp' }),
    example: 'lamp break --yes',
    mark: 'confirm',
    name: 'lamp.break',
    summary: 'Break the lamp.',
} as const;

const lampWire = {
    ...lampLook,
    example: 'lamp wire',
    mark: 'acts',
    name: 'lamp.wire',
    summary: 'Wire the lamp.',
} as const;

// value: an extension of the proofs with a call that reads, one whose command plans, one that asks a word, and one
// whose declaration alone says it acts, as a part of the core says it, each counting its runs.
function lamp(ran: { count: number }): Extension {
    const run = async (): Promise<{ readonly lit: boolean }> => {
        ran.count += 1;
        return await Promise.resolve({ lit: true });
    };
    return {
        calls: [bind(lampLook, run), bind(lampLight, run), bind(lampBreak, run), bind(lampWire, run)],
        commands: [
            { call: lampLook.name, on: 'machine', refuses: [] },
            { call: lampLight.name, on: 'machine', plans: true, refuses: [] },
            { call: lampBreak.name, confirms: true, on: 'machine', refuses: [] },
            { call: lampWire.name, on: 'machine', refuses: [] },
        ],
        name: 'lamp',
        summary: 'A lamp.',
    };
}

describe('extensiontest', () => {
    test('testACallThatActsOnAMachineTheReleasedSpwnHoldsIsRefused: a call that acts on a machine the released Spwn still holds, This Mac or a machine it runs, is refused before its handler runs, in one sentence for every extension; a call that reads is answered, and a machine it does not hold, one the engine made, is acted on', async () => {
        // Given - three calls that act, each asked on This Mac beside the released Spwn
        const acting = [['lamp', 'light'], ['lamp', 'break', '--yes'], ['lamp', 'wire']] as const;
        const refusals = await Promise.all(
            acting.map(async (words) => {
                const ran = { count: 0 };
                const [exit, answered, refused] = await newMachine(thisMac, lamp(ran))
                    .releasing()
                    .command(...words);
                return [exit === 0, answered, refused, ran.count] as const;
            }),
        );

        // Then - each is refused in one sentence before its handler ran
        expect(refusals).toStrictEqual(
            acting.map((words) => [false, '', `extension.released: lamp.${words[1]}`, 0] as const),
        );

        // Given - a call that reads, beside the released Spwn
        const ran = { count: 0 };
        const [readExit, readAnswer, readRefused] = await newMachine(thisMac, lamp(ran))
            .releasing()
            .command('lamp', 'look');

        // Then - it is answered
        expect([readExit, readRefused, readAnswer.includes('"lit":true')]).toStrictEqual([0, '', true]);

        // Given - a call that acts on a machine the released Spwn runs, then on one the engine made
        const before = ran.count;
        const [heldExit, , heldRefused] = await newMachine('dev', lamp(ran))
            .hosted()
            .releasing()
            .command('lamp', 'light', '--on', 'dev');
        const [heldRan, madeAnswer] = [ran.count - before, await newMachine('made', lamp(ran)).hosted().command('lamp', 'light', '--on', 'made')];
        const [, , ownRefused] = await newMachine(thisMac, lamp(ran)).command('lamp', 'light');

        // Then - the first is refused before it ran, the second and This Mac of an engine with machines of its own act
        expect([heldExit === 0, heldRefused, heldRan]).toStrictEqual([
            false,
            'extension.released: lamp.light',
            0,
        ]);
        expect([madeAnswer[0], madeAnswer[2], ownRefused]).toStrictEqual([0, '', '']);
    });
});
