import { background } from '../../../../../kernel/confirmation/context.ts';
import { inProcess } from '../../../../../kernel/record/process.ts';
import { fake } from '../../../../hypervisor/__tests__/environment/fake.ts';
import { Technology } from '../../../../hypervisor/__tests__/environment/technology.adapter.ts';
import { code, keep, made } from '../../../__tests__/machine/owned.ts';
import { own } from '../../../composition.ts';
import { noMachine, notRunning } from '../../../contract/modes.ts';

describe('vanished', () => {
    test('a command run on a machine that stopped or went since the read began is refused by what the machine is now', async () => {
        // Given - the engine's own fleet of a project, and a read that has looked at its machines once
        const shelf = inProcess();
        keep(shelf, 'dev', 'linux');
        keep(shelf, 'lab', 'linux');
        const technology = new Technology({ name: 'dev', running: true }, { name: 'lab' });
        const fleet = own({
            clock: () => made,
            open: async () => await Promise.resolve(fake(technology)),
            shelf,
        });
        const reading = fleet.engines.looking(background());
        const seen = await fleet.names(reading);

        // When - dev is stopped and lab deleted behind the read, then the read runs a command on each
        await technology.stop(background(), 'dev');
        await technology.delete(background(), 'lab');
        const ran = [fleet, fleet.reaching('/project')].flatMap((one) =>
            ['dev', 'lab'].map(async (name) => await code(one.run(reading, name, ['motd']))),
        );

        // Then - neither is run on from the look the read began with, in the fleet or in the one of a project
        expect([seen, await Promise.all(ran)]).toStrictEqual([
            ['dev', 'lab'],
            [notRunning.code, noMachine.code, notRunning.code, noMachine.code],
        ]);
    });
});
