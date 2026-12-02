import {
    closeSync,
    constants,
    mkdirSync,
    openSync,
    readdirSync,
    readFileSync,
    rmSync,
    writeFileSync,
} from 'node:fs';
import { join } from 'node:path';

import { listened } from '../listened.ts';
import { kept } from '../sockets.ts';
import { loadedDoor } from './__setup__/door.ts';
import { settled as kit, onGuest } from './__setup__/guest.ts';

const came = process.cwd();

function settled(): void {
    process.chdir(came);
    kit();
}

onGuest('sockets', () => {
    afterEach(settled);

    test('a listener let go where neither its folder nor `/` can be entered stops, and leaves every name alone', async () => {
        // Given - a socket in its folder, the process where a file has its name, and no folder to enter at its end
        const { door, state } = loadedDoor();
        const held = join(state, 'held');
        const standing = join(state, 'standing');
        mkdirSync(held);
        mkdirSync(standing);
        writeFileSync(join(standing, 's.sock'), 'theirs');
        process.chdir(held);
        const inner = listened('s.sock');
        process.chdir(standing);
        const dir = openSync(held, constants.O_RDONLY + constants.O_DIRECTORY);
        const refused = { errno: 13 };
        const listener = kept(
            {
                native: { ...door, fchdir: (fd) => (fd === dir ? refused : door.fchdir(fd)) },
                numbered: () => 13,
                root: () => refused,
            },
            dir,
            inner,
        );
        const waiting = listener.accept();

        // When - it is let go
        listener.stop();
        const accepted = await waiting;
        const left = [readdirSync(held), readFileSync(join(standing, 's.sock'), 'utf8')];
        closeSync(dir);
        rmSync(state, { force: true, recursive: true });

        // Then - it accepts nothing more, its name stays in its folder, and the file where the process stood is kept
        expect([accepted, ...left]).toStrictEqual([undefined, ['s.sock'], 'theirs']);
    });
});
