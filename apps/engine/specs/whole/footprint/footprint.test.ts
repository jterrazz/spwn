import { settled } from '@spwn/test/double';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { asked } from '../../../__tests__/support/ground.ts';
import { looking, overviewOfEvery, seeded, unfound } from '../__setup__/footprint.ts';
import {
    alive,
    answers,
    endedWithin,
    homed,
    opened,
    pidOf,
    placed,
    soon,
    told,
    unmade,
} from '../__setup__/homes.ts';
import { identityOf, inventory, listening, moved } from '../__setup__/kept.ts';
import { guests, ownTart } from '../__setup__/life.ts';

afterEach(settled);

// value: how long the engines of this file may take to go, in milliseconds: `unmade` waits two seconds for each that
// does not end and two for what they started, and a hook with no bound of its own ends at five.
const leaving = 60_000;

afterAll(async () => {
    await unmade();
}, leaving);

describe('footprint', () => {
    test('testTheEngineWritesNothingOutsideItsFolder: opened beside what others keep, looked at, killed with no word and opened again, the engine writes in its own four folders alone and runs no hypervisor', async () => {
        // Given - a seeded home, another program's socket answering, and a `tart` first on the PATH that writes its runs
        const place = placed(homed());
        seeded(place.home);
        const runs = join(homed(), 'runs');
        ownTart(place, guests(runs));
        for (const name of ['gh', 'npm']) {
            writeFileSync(join(place.home, '.local', 'bin', name), '#!/bin/sh\nexit 127\n', {
                mode: 0o755,
            });
        }
        const socket = join(place.home, '.local', 'state', 'other', 'engine.sock');
        const answering = listening(socket);
        const hypervisor = join(homed(), 'tart');
        writeFileSync(hypervisor, `#!/bin/sh\necho "$@" >> '${hypervisor}-ran'\n`, { mode: 0o755 });
        const adds = { PATH: `${join(hypervisor, '..')}:/usr/bin:/bin` };
        const before = inventory(place.home);

        // When - the engine is opened, looked at, killed with no word, opened again over what it left, asked, and closed
        const first = opened(place.home, adds);
        const opening = await soon(async () => await answers(place.socket));
        const said = looking.map((call) => told(place.home, call, adds).exit);
        const overview = await asked(place.socket, overviewOfEvery);
        const pid = pidOf(place);
        process.kill(pid, 'SIGKILL');
        await first.exited;
        const second = opened(place.home, adds);
        const reopening = await soon(async () => await answers(place.socket));
        const again = told(place.home, ['status'], adds).exit;
        await second.stdin.end();
        const ended = await endedWithin(second);
        const log = join(place.state, 'logs', 'engine.log');
        const logged = existsSync(log) ? readFileSync(log, 'utf8') : '';
        const kept = [identityOf(socket) === answering.identity, await answers(socket)];
        const moves = moved(before, inventory(place.home));
        answering.stop();

        // Then - all answered, no program unfound, nothing moved outside its folders, the other socket kept, no tart
        expect([
            opening,
            said,
            overview.endsWith('\n'),
            alive(pid),
            reopening,
            again,
            ended,
            logged.includes(unfound),
            moves,
            kept,
            existsSync(place.socket),
            existsSync(`${hypervisor}-ran`),
        ]).toStrictEqual([
            true,
            [0, 0, 0],
            true,
            false,
            true,
            0,
            0,
            false,
            [],
            [true, true],
            false,
            false,
        ]);
    }, 60_000);
});
