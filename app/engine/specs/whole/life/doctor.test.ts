import { existsSync, mkdirSync } from 'node:fs';

import { placed, soon, started, told, unmade } from '../__setup__/homes.ts';
import { inventory, moved } from '../__setup__/kept.ts';

afterAll(async () => {
    await unmade();
});

describe('doctor', () => {
    // invariant: doctor names each leftover of Spwn's own with its repair, and touches none: a socket left at the
    // engine's place that answers nobody is said, after the command the PATH of the proof does not hold and before the
    // checks that wait for Spwn open, and the home keeps every path as it was.
    test('testDoctorNamesALeftoverSocket: with Spwn closed, doctor says the command off the PATH, the socket that answers nobody and Spwn not open, and changes nothing', async () => {
        // Given - the engine's folder of state, closed to others, holding a socket whose listener was killed
        const place = placed();
        mkdirSync(place.state, { mode: 0o700, recursive: true });
        const listener = started(place.home, [
            process.execPath,
            '-e',
            `Bun.listen({ socket: { data: () => undefined }, unix: ${JSON.stringify(place.socket)} }); setInterval(() => undefined, 1000);`,
        ]);
        const bound = await soon(() => existsSync(place.socket));
        listener.kill('SIGKILL');
        await listener.exited;
        const before = inventory(place.home);

        // When - doctor is asked with Spwn closed
        const said = told(place.home, ['doctor']);

        // Then - the three findings in their order, each with its repair, and nothing of the home moved
        expect([bound, said, moved(before, inventory(place.home), () => false)]).toStrictEqual([
            true,
            {
                exit: 0,
                stderr: '',
                stdout: `{"data":{"findings":[${[
                    '{"check":"install","says":"no program named spwn-next is on PATH, so a terminal cannot run Spwn","repair":"put the folder of Spwn\'s command on PATH, then run doctor again"}',
                    `{"check":"socket","says":"a socket is left at the place of the engine, and no engine answers on it: ${place.socket}","repair":"open Spwn: its engine removes a socket that answers nobody before it binds its own"}`,
                    '{"check":"open","says":"Spwn is not open, so the program that runs its machines, its permissions, its needs and the link to each paired Mac are not checked","repair":"open Spwn, then run doctor again"}',
                ].join(',')}]},"citation":null,"machine":null}\n`,
            },
            [],
        ]);
    }, 60_000);
});
