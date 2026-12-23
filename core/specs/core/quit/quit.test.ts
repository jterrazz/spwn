import { settled } from '@spwn/test/double';

import { fleet, released } from '../__setup__/machines.ts';
import { devAndLab } from '../__setup__/steps.ts';

afterEach(settled);

describe('quit', () => {
    afterEach(released);

    // invariant: the fleet the core composes hands the engine's life its stop, as the oracle's does (`core.go:146`), so
    // a quit asked to stop the machines stops each one of the engine that runs (plan amendment 124 (b)).
    test('a quit that stops the machines stops each one of the engine that runs, through the fleet the core composed', async () => {
        // Given - the core over the machines, dev running and lab stopped, a guest powered off from inside when asked
        const on = await fleet(devAndLab, {
            guests: {
                answers: (_name, command) =>
                    command.join(' ').endsWith('systemctl --no-block poweroff')
                        ? { errors: '', exit: 0, output: '' }
                        : undefined,
            },
        });

        // When - the engine quits and stops the machines, then they are listed
        const said = await on.run('quit', '--stop-machines', '--yes');
        const after = await on.run('machines', 'list');

        // Then - dev was stopped, and lab was left as it was
        expect([said, after]).toStrictEqual([
            [0, '{"stopped":["dev"]}', ''],
            [
                0,
                '{"machines":[{"id":"dev","name":"dev","state":"stopped","system":"linux"},{"id":"lab","name":"lab","state":"stopped","system":"linux"}]}',
                '',
            ],
        ]);
    });
});
