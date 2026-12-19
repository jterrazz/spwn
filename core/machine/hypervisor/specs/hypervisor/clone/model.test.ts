import { packageData } from '@spwn/test/data';
import { grounds, settled } from '@spwn/test/double';

import { background } from '../../../../../kernel/confirmation/context.ts';
import { createTart } from '../../../internal/infrastructure/tart/own.ts';
import { Runner } from '../../__setup__/runner.adapter.ts';
import { disk } from '../__setup__/disk.adapter.ts';
import { land, lay } from '../__setup__/landing.adapter.ts';
import { machineOn, Model } from '../__setup__/model.adapter.ts';
import { binary, data } from '../__setup__/places.ts';
import { hosting } from '../__setup__/told.ts';

const context = background();

// value: the hardware address a guest's configuration holds, empty when it holds none.
function address(config: string): string {
    return /"macAddress"\s*:\s*"(?<mac>[^"]*)"/u.exec(config)?.groups?.mac ?? '';
}

describe('model', () => {
    afterEach(settled);

    test('testAGuestIsMadeOnTheModelOfTart', async () => {
        // Given - the double of `tart` laid with two guests, and the configuration it writes for dev
        const ground = grounds(packageData())['tart/two'] ?? {};
        const machine = machineOn(ground);
        const model = new Model(machine);
        const folder = await machine.hosted(disk());
        const runner = new Runner({
            [binary]: {
                answers: (command) => {
                    const result = model.answer(command);
                    if (result.exit === 0) {
                        land(folder, command);
                    }
                    return result;
                },
            },
        });
        const technology = createTart(runner, data, binary, hosting).reads(folder.files);
        for (const guest of await machine.hosted(technology.guests(context))) {
            lay(folder, guest.name);
        }

        // When - dev is made from alpha, and a twin of it is cloned alone on another double
        const linux = await machine.hosted(technology.create(context, 'dev', 'alpha'));
        const alone = new Model(machineOn(ground));
        alone.machine.run({ argv: ['tart', 'clone', 'alpha', 'dev'] });
        const mine = address(model.config('dev'));
        const first = Number.parseInt(mine.slice(0, 2), 16);

        // Then - dev runs Linux, every run answered, its address neither alpha's nor the clone's, local and one host's
        expect([
            linux,
            model.findings,
            mine === '',
            mine === address(model.config('alpha')),
            mine === address(alone.config('dev')),
            first % 2,
            Math.trunc(first / 2) % 2,
        ]).toStrictEqual([
            {
                system: 'linux',
                identity: await machine.hosted(technology.identity(context, 'dev')),
            },
            [],
            false,
            false,
            false,
            0,
            1,
        ]);
    });
});
