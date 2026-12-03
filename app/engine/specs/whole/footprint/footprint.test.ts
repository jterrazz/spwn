import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { asked } from '../../../__tests__/__setup__/ground.ts';
import {
    alive,
    answers,
    endedWithin,
    homed,
    opened,
    pidOf,
    placed,
    soon,
    theirs,
    told,
    unmade,
} from '../__setup__/homes.ts';
import { identityOf, inventory, listening, moved } from '../__setup__/kept.ts';

afterAll(async () => {
    await unmade();
});

// value: the looking calls of the pages the desktop draws from the engine that the shipped engine composes: its
// status, what needs the owner, and the permissions of this Mac.
const looking = [['status'], ['needs', 'list'], ['permissions', 'list']] as const;

// value: the one line the desktop asks to draw the Overview of every machine, on a connection of its own.
const overviewOfEvery = '{"call":"pages.read","input":{"page":"machine/overview"}}';

// value: what the door says of a program it was handed by a name no folder of its PATH holds.
const unfound = 'nor a name on the path';

// value: a home seeded with what another program and the owner keep in it: another program's state with its socket,
// a command of its own in `~/.local/bin`, its data and settings, the owner's ssh configuration and shell file.
function seeded(home: string): void {
    theirs(join(home, '.local', 'state', 'other'));
    for (const [name, content, mode] of [
        ['.local/share/other/machines.json', '[]\n', 0o600],
        ['.local/bin/other', '#!/bin/sh\nexit 0\n', 0o755],
        ['.config/other/settings.yaml', 'theme: dark\n', 0o600],
        ['.ssh/config', 'Host dev\n  HostName 10.0.0.2\n', 0o600],
        ['.zshrc', 'export EDITOR=vi\n', 0o644],
    ] as const) {
        mkdirSync(join(home, name, '..'), { mode: 0o700, recursive: true });
        writeFileSync(join(home, name), content, { mode });
    }
}

describe('footprint', () => {
    test('testTheEngineWritesNothingOutsideItsFolder: opened beside what others keep, looked at, killed with no word and opened again, the engine writes in its own four folders alone and runs no hypervisor', async () => {
        // Given - a seeded home, another program's socket answering, and a `tart` first on the PATH that writes its runs
        const place = placed(homed());
        seeded(place.home);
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
