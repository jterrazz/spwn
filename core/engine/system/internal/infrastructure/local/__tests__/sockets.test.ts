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

const came = process.cwd();

afterEach(() => {
    process.chdir(came);
});

describe('sockets', () => {
    test('a listener let go where neither its folder nor `/` can be entered stops, and leaves every name alone', async () => {
        // Given - a socket listened on in its folder, then the process standing in another that holds a file of the
        // socket's bare name, and neither the socket's folder nor `/` to enter at its letting go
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

        // Then - it accepts nothing more, its own name is left in its folder, and the file where the process stood
        // is untouched
        expect([accepted, ...left]).toStrictEqual([undefined, ['s.sock'], 'theirs']);
    });
});
