import { defineCall } from '../../../../extension/bind.ts';
import type { Extension } from '../../../../extension/extension.ts';
import { thisMac } from '../../../../extension/machine.ts';
import { badInput } from '../../../../kernel/call/call.ts';
import type { Handler } from '../../../../kernel/call/call.ts';
import {
    given,
    mismatch,
    nameNeeded,
    needed,
    typed,
} from '../../../../kernel/confirmation/confirmation.ts';
import { background } from '../../../../kernel/confirmation/context.ts';
import type { Context } from '../../../../kernel/confirmation/context.ts';
import { wire } from '../../../../kernel/schema/schema.ts';
import { newMachine } from '../../../__tests__/extensiontest/machine.adapter.ts';
import { calls, noMachine } from '../../../host/host.ts';
import type { Here, Open } from '../../../host/host.ts';

const emptied = {
    answers: wire.document('', { machine: wire.text() }),
    confirm: () => ({ consequence: 'empties the shelf' }),
    errors: [],
    example: 'shelf empty dev',
    inputs: {},
    mark: 'confirm',
    name: 'shelf.empty',
    summary: 'Empty the shelf.',
} as const;

const far = { ...emptied, far: true, name: 'shelf.far' };

async function answer(): Promise<{ readonly machine: string }> {
    return await Promise.resolve({ machine: 'dev' });
}

function shelf(names: boolean, distant = false): Extension {
    return {
        calls: [
            defineCall({
                declaration: emptied,
                run: answer,
                command: { far: distant, names, on: 'machine', refuses: [] },
            }),
            defineCall({ declaration: far, run: answer, command: { on: 'machine', refuses: [] } }),
        ],
        name: 'shelf',
        summary: 'A shelf a call empties.',
    };
}

async function said(promise: Promise<unknown>): Promise<string> {
    try {
        await promise;
        return 'answered';
    } catch (error) {
        return error instanceof Error ? error.message : String(error);
    }
}

const gave: Here = async () => await Promise.resolve(['studio', true] as const);

const none: Here = async () => await Promise.resolve(['', false] as const);

const devToo: Here = async () => await Promise.resolve(['dev', true] as const);

function confirmed(name: string): Context {
    const asked = typed(background(), name);
    return given(asked);
}

function callOf(here: Here | undefined, e: Extension, opened: string[]): Handler {
    const machine = newMachine('dev', e);
    const open: Open = async (_context, name) => {
        if (name !== 'dev' && name !== thisMac) {
            throw noMachine.of(name);
        }
        opened.push(name);
        return await Promise.resolve(machine);
    };
    const [call] = calls(e, open, here);
    if (call === undefined) {
        throw new Error('the extension of the proof declares no call');
    }
    return call;
}

describe('names', () => {
    test('a call that asks a confirmation asks for the machine named when its command names the machine, and for a yes otherwise', async () => {
        // Given - the shelf whose command names the machine, and the same whose command does not
        const naming = callOf(undefined, shelf(true), []);
        const plain = callOf(undefined, shelf(false), []);

        // When - each is asked with nothing confirmed
        const nameAsked = await said(naming.invoke(background(), '{"machine":"dev"}'));
        const yesAsked = await said(plain.invoke(background(), '{"machine":"dev"}'));
        const yes = given(background());
        const answered = await said(naming.invoke(yes, '{"machine":"dev"}'));

        // Then - the first asks the machine's name, the second a yes, and a yes given answers
        expect(nameAsked).toBe(`${nameNeeded.code}: empties the shelf`);
        expect(yesAsked).toBe(`${needed.code}: empties the shelf`);
        expect(answered).toBe('answered');
        expect(naming.meta().names).toBe('machine');
        expect(plain.meta().names).toBe('');
    });

    test(
        'a name typed again for a call on This Mac is the one This Mac was given, or This Mac, and a wrong one names the word it waited for',
        confirmTitle,
    );

    test('a call on the machine named as This Mac was named is a call on This Mac, and its name typed again is that name', async () => {
        // Given - a shelf on a host whose first run named This Mac studio
        const opened: string[] = [];
        const read: string[] = [];
        const counted: Here = async (context) => {
            read.push('here');
            return await gave(context);
        };
        const call = callOf(counted, shelf(true), opened);

        // When - the call names dev, a machine of the fleet, then the machine studio
        const yes = given(background());
        const fleet = await said(call.invoke(yes, '{"machine":"dev"}'));
        const readForDev = read.length;
        const named = await said(call.invoke(confirmed('studio'), '{"machine":"studio"}'));

        // Then - dev is opened by its own name, This Mac's name read once to tell them apart; studio opens This Mac
        expect([fleet, readForDev, named, opened]).toStrictEqual([
            'answered',
            1,
            'answered',
            ['dev', thisMac],
        ]);
    });

    test('a name a machine of the fleet holds and This Mac was given as well names neither, and is refused before the call runs', async () => {
        // Given - a shelf on a host whose first run named This Mac dev, the name of a machine of the fleet
        const opened: string[] = [];
        const call = callOf(devToo, shelf(false), opened);
        const yes = given(background());
        const refusal = `${badInput.code}: shelf.empty: dev names a machine and This Mac alike`;

        // When - the call names dev
        const told = await said(call.invoke(yes, '{"machine":"dev"}'));

        // Then - it is refused as a bad input naming both, and This Mac was never opened
        expect([told.startsWith(refusal), opened]).toStrictEqual([true, ['dev']]);
    });

    test('a call with no way to open a machine says so, and the machine of its input is a text, or none', async () => {
        // Given - a shelf given no way to open a machine, and one that notes what it opens
        const [bare] = calls(shelf(false), undefined, undefined);
        const opened: string[] = [];
        const noting = callOf(undefined, shelf(false), opened);

        // When - each is asked, with a machine that is null, and one that is no text
        const yes = given(background());
        const closed = await said(bare?.invoke(yes, '{}') ?? Promise.resolve());
        const nulled = await said(noting.invoke(yes, '{"machine":null}'));
        const counted = await said(noting.invoke(yes, '{"machine":3}'));

        // Then - the first is refused, a null machine is This Mac, and a number is a bad input
        expect(closed).toContain('the host was given no way to open a machine');
        expect(nulled).toBe('answered');
        expect(opened).toStrictEqual([thisMac]);
        expect(counted).toContain('the machine is no text');
    });

    test('the machine of an input is read in any case and taken out of what the call reads, and another name typed for a machine is refused', async () => {
        // Given - a shelf, and the ways its call is asked on a machine of the fleet
        const call = callOf(gave, shelf(true), []);
        const yes = given(background());

        // When - the machine is named by a key in capitals, and a name is typed for a machine of the fleet
        const capitals = await said(call.invoke(yes, '{"MACHINE":"dev"}'));
        const typedFor = await said(call.invoke(confirmed('studio'), '{"machine":"dev"}'));
        const wrongName = await said(call.invoke(confirmed('other'), '{"machine":"dev"}'));

        // Then - the call reads no machine key, and neither This Mac's name nor another one is the word for dev
        const acts = 'where the command acts on dev';
        expect([capitals, typedFor, wrongName]).toStrictEqual([
            'answered',
            `confirmation.mismatch: studio, ${acts}`,
            `confirmation.mismatch: other, ${acts}`,
        ]);
    });

    test('a call is far when its declaration says so or its command does', () => {
        // Given - a shelf with a call far by its declaration, and one near whose command is far, or is not
        const [near, declared] = calls(shelf(false), undefined, undefined);
        const [commanded] = calls(shelf(false, true), undefined, undefined);

        // Then - the declaration's far and the command's far each make it far, and neither leaves it near
        expect(near?.meta().far).toBe(false);
        expect(declared?.meta().far).toBe(true);
        expect(commanded?.meta().far).toBe(true);
    });
});

async function confirmTitle(): Promise<void> {
    // Given - a named Mac and another without a stored name
    const opened: string[] = [];
    const e = shelf(true);
    const first = callOf(gave, e, opened);
    const second = callOf(none, e, opened);

    // When - submit correct and incorrect confirmation words to each Mac
    const right = await said(first.invoke(confirmed('studio'), '{}'));
    const words = await said(first.invoke(confirmed(thisMac), '{}'));
    const wrong = await said(first.invoke(confirmed('lab'), '{}'));
    const unnamed = await said(second.invoke(confirmed(thisMac), '{}'));
    const other = await said(second.invoke(confirmed('studio'), '{}'));

    // Then - only the right name and the local alias open the requested machine
    expect([right, words, wrong, unnamed, other]).toStrictEqual([
        'answered',
        'answered',
        `${mismatch.code}: lab, where the command acts on studio`,
        'answered',
        `${mismatch.code}: studio, where the command acts on ${thisMac}`,
    ]);
    expect(opened).toStrictEqual([thisMac, thisMac, thisMac]);
}
