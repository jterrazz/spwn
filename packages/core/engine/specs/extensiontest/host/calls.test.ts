import { example } from '@spwn/extensions/example';

import { background } from '../../../../kernel/confirmation/context.ts';
import { newMachine } from '../../../__tests__/extensiontest/machine.adapter.ts';
import {
    calls,
    machine as machineInput,
    noMachine,
    notGranted,
    unreachable,
} from '../../../host/host.ts';
import type { Here, Open } from '../../../host/host.ts';

const nowhereOpen: Open = async () => await Promise.reject(noMachine.of('dev'));

const nameless: Here = async () => await Promise.resolve(['', false] as const);

async function refusalOf(promise: Promise<unknown>): Promise<string> {
    try {
        await promise;
        return '';
    } catch (error) {
        return error instanceof Error ? error.message : String(error);
    }
}

describe('calls', () => {
    test('a call of an extension reads the machine `--on` names, opens it, and answers through the handle its grants scope', async () => {
        // Given - a machine whose word of welcome is told, and the specimen on it
        const machine = newMachine('dev', example()).answer('hi there\n', 0, 'motd');

        // When - the specimen's call is asked on that machine, then on one the host has not
        const read = await machine.command('example', 'read', '--on', 'dev');
        const elsewhere = await machine.command('example', 'read', '--on', 'other');

        // Then - the first answers from the entry shipped, the machine and the default of its configuration
        expect(read).toStrictEqual([
            0,
            '{"machine":"dev","greeting":"hello","answer":"hi there","word":"welcome"}\n',
            '',
        ]);
        expect(machine.ran).toStrictEqual(['motd']);
        expect(elsewhere[2]).toBe('extension.no-machine: other');
    });

    test('a machine named twice, and a reach the extension does not declare, are refused before anything runs', async () => {
        // Given - the specimen, and the same with no grant
        const e = example();
        const ungranted = { ...e, grants: [] };
        const machine = newMachine('dev', ungranted).answer('hi there\n', 0, 'motd');
        const open: Open = async () => await Promise.resolve(machine);
        const [read] = calls(e, open, undefined);
        const [bare] = calls(ungranted, open, undefined);

        // When - one input names the machine twice, and the specimen with no grant runs its command
        const twice = await refusalOf(
            read?.invoke(background(), '{"machine":"dev","Machine":"dev"}') ?? Promise.resolve(),
        );
        const reached = await refusalOf(
            bare?.invoke(background(), '{"machine":"dev"}') ?? Promise.resolve(),
        );

        // Then - both are refused, and the machine ran nothing
        expect(twice).toBe('call.bad-input: example.read: the machine is named twice');
        expect(reached).toBe(
            'example.unanswered: dev: extension.not-granted: example: run-on-machine',
        );
        expect(reached).toContain(notGranted.code);
        expect(machine.ran).toStrictEqual([]);
    });

    test('a call declares the machine it acts on first, and the two refusals of reaching one, whatever its extension declared', () => {
        // Given - the specimen's call, bound to no machine
        const [read] = calls(example(), nowhereOpen, nameless);

        // When - the declaration of its call is read
        const meta = read?.meta();

        // Then - the machine is its first input, and its errors end with the two of the host
        expect(meta?.inputs[0]?.name).toBe(machineInput);
        expect(meta?.inputs[0]?.on).toBe(true);
        expect(meta?.errors.slice(-2)).toStrictEqual([noMachine, unreachable]);
    });
});
