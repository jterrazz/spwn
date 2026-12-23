import { rmSync } from 'node:fs';

import { loadedDoor } from '../../../internal/infrastructure/local/__tests__/__setup__/door.ts';
import {
    onGuest,
    settled,
} from '../../../internal/infrastructure/local/__tests__/__setup__/guest.ts';
import { temporaryFolder } from '../../../internal/infrastructure/local/__tests__/__setup__/temporary.ts';

const { door, state } = loadedDoor(temporaryFolder);

// invariant: a Mac runner of GitHub has a session open on a screen, where the sheet waits for a person who is not
// there, so this proof stands in a file of its own that no job runs (`unplayed.txt`).
const onMacGuest = process.platform === 'darwin' ? onGuest : describe.skip;

afterEach(settled);

afterAll(() => {
    rmSync(state, { force: true, recursive: true });
});

onMacGuest('enclave of the loaded door on a Mac with no screen', () => {
    test('a sheet nobody can see settles its promise with nobody there', async () => {
        // Given - the loaded door on macOS, in a session with no screen
        // When - the owner is asked twice
        const answered = [
            await door.enclave.ask('let phone in'),
            await door.enclave.ask('let phone in'),
        ];

        // Then - each asking is answered, and neither accepts
        expect(answered).toStrictEqual(['absent', 'absent']);
    });
});
