import { settled } from '../../../double/src/settle.ts';
import { fleet, image, ownHypervisor } from './__setup__/fleet.ts';
import { built, opened, told } from './__setup__/oracle.ts';

describe('fleet', () => {
    afterEach(settled);

    test('in a fleet a story owns, a machine is made from its image, listed, and deleted by its name at the wire', async () => {
        // Given - a fleet a story owns, the oracle's engine opened on it, and a machine's whole making and deleting
        const owned = await fleet();
        const made = built();
        const engine = await opened(owned, ownHypervisor);
        const asked = [
            ['machines', 'create', 'dev', '--image', image],
            ['machines', 'list'],
            ['machines', 'delete', 'dev', '--confirm', 'dev'],
            ['machines', 'list'],
        ].map((args) => told(owned, args, ownHypervisor));
        const ended = await engine.ended();
        const { ran } = owned.close();

        // Then - each act succeeded at the wire, ran on the system's tart alone, and the engine ended well
        expect([made, engine.answered, ended]).toStrictEqual([true, true, 0]);
        expect(asked).toStrictEqual([
            {
                exit: 0,
                stderr: '',
                stdout: '{"data":{"name":"dev","state":"stopped"},"citation":null,"machine":null}\n',
            },
            { exit: 0, stderr: '', stdout: 'dev\tstopped\n' },
            {
                exit: 0,
                stderr: '',
                stdout: '{"data":{"name":"dev"},"citation":null,"machine":null}\n',
            },
            { exit: 0, stderr: '', stdout: '' },
        ]);
        expect([
            ran.includes('tart clone <from> <to>'),
            ran.includes('tart delete <name>'),
        ]).toStrictEqual([true, true]);
    }, 300_000);
});
