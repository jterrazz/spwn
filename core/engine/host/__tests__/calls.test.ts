import { background } from '../../../kernel/confirmation/context.ts';
import { example } from '../../specs/extensiontest/__fixtures__/example.ts';
import { newMachine } from '../../specs/extensiontest/__setup__/machine.ts';
import { calls } from '../host.ts';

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
        const open = async (): Promise<typeof machine> => await Promise.resolve(machine);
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
        expect(machine.ran).toStrictEqual([]);
    });
});
