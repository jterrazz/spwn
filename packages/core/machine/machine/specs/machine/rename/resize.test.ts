import { background } from '../../../../../kernel/confirmation/context.ts';
import { held } from '../../../../../kernel/failure/failure.ts';
import { Host } from '../../../__tests__/machine/host.adapter.ts';
import { Machines } from '../../../internal/application/machines.ts';

describe('resize', () => {
    test('a guest starting after listing gets the edit repair', async () => {
        // Given - the host starts the guest between the fleet read and the resize
        const host = new Host({ disk: 50, id: 'dev', name: 'Dev Box', state: 'stopped' });
        const resize = host.resize.bind(host);
        host.resize = async (context, id, size) => {
            await host.start(context, id);
            await resize(context, id, size);
        };
        const machines = new Machines({ host, pages: [], unshared: [] });

        // When - the edit would also change the guest's name
        const failure = await machines
            .edit(background(), { cpus: '', disk: '60G', machine: 'dev', memory: '', name: 'Lab' })
            .then(() => undefined)
            .catch(held);

        // Then - it keeps the public refusal and neither change lands
        expect([
            failure?.mode.code,
            failure?.subject,
            failure?.mode.when,
            failure?.repair,
            await host.machines(),
        ]).toStrictEqual([
            'machine.running',
            'Dev Box',
            'the machine must be stopped before you can resize it',
            'save your work, run `spwn-next machines stop <machine> --yes`, then retry the edit',
            [{ disk: 50, id: 'dev', name: 'Dev Box', state: 'running' }],
        ]);
    });
});
