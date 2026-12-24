import { existsSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { endedWithin, homed, soon, unmade } from '../__setup__/homes.ts';
import { call } from '../__setup__/life.ts';
import { digestOf, openedOver, started } from './__setup__/fleet.ts';
import { asked, done, followed, refusal, replaced } from './__setup__/repairs.ts';

afterAll(async () => {
    await unmade();
});

const files = {
    'machinefiles/dev.yaml':
        "kind: machinefile\nsummary: 'A machine with a tool.'\nplugins:\n    - '@fleet/tool'\n",
    'plugins/tool.yaml':
        "kind: plugin\nsummary: 'A tool apt installs.'\napp:\n    install:\n        apt: tool\n",
};

function line(name: string, input: Readonly<Record<string, readonly string[] | string>>): string {
    return JSON.stringify({ call: name, confirmed: true, input });
}

describe('lending', () => {
    // invariant: while a step of an apply runs inside its guest, another machine is followed, and the same machine,
    // named by its id where the apply was asked by its name, waits for the apply to end.
    test('a step of one machine holds no other, and holds that machine by its name and its id alike', async () => {
        // Given - two machines, and an apply of the first, asked by its name, held in its step of apt
        const { engine, place } = await openedOver('linux');
        const made = [await started(place, 'Dev Box'), await started(place, 'other')];
        followed(place, files);
        const follow = asked(place, 'machinefile', 'follow', '@fleet/dev', '--on', 'dev-box');
        const plan = asked(place, 'machinefile', 'plan', '--on', 'dev-box');
        const [reached, go] = [join(homed(), 'reached'), join(homed(), 'go')];
        replaced(
            place,
            'sudo',
            `: > '${reached}'\nwhile [ ! -f '${go}' ]; do /bin/sleep 0.05; done\nexit 100\n`,
        );
        const order: string[] = [];
        const asks = async (who: string, words: string): Promise<void> => {
            await call(place, words);
            order.push(who);
        };
        const seen = digestOf(plan.stdout);
        const applying = asks('apply', line('machinefile.apply', { machine: 'Dev Box', seen }));
        const held = await soon(() => existsSync(reached));

        // When - the same machine is followed by its id, then the other one is followed, run and asked a plugin nobody holds, before the step ends
        const same = asks(
            'same',
            line('machinefile.follow', { machine: 'dev-box', machinefile: '@fleet/dev' }),
        );
        await Bun.sleep(500);
        await asks(
            'other',
            line('machinefile.follow', { machine: 'other', machinefile: '@fleet/dev' }),
        );
        await asks('run', line('machines.exec', { command: ['true'], machine: 'other' }));
        const install = { machine: 'other', plugin: ['@fleet/ghost'] };
        await asks('install', line('plugins.install', install));
        const during = [...order];
        writeFileSync(go, '');
        await Promise.all([applying, same]);
        await engine.stdin.end();
        const ended = await endedWithin(engine);

        // Then - the other alone was answered during the step, a command and an install of it alike, and the same one after the apply
        expect([made, refusal(follow), refusal(plan), held, ended]).toStrictEqual([
            [
                [true, true],
                [true, true],
            ],
            done,
            done,
            true,
            0,
        ]);
        expect([during, order]).toStrictEqual([
            ['other', 'run', 'install'],
            ['other', 'run', 'install', 'apply', 'same'],
        ]);
    }, 90_000);
});
