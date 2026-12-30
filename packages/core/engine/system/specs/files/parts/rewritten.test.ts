import { mkdirSync, utimesSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { code, context, Places, realSystem } from '../../../__tests__/environment/installed.ts';
import { temporaryFolder } from '../../../internal/infrastructure/local/__tests__/support/temporary.ts';

const places = new Places(temporaryFolder);

afterEach(() => {
    places.end();
});

// value: a file written, and said to have been at the second given.
function written(path: string, data: string, at: number): void {
    writeFileSync(path, data);
    utimesSync(path, at, at);
}

// invariant: a file read in parts is held to when its bytes were last written, to the nanosecond where the system says
// it: a write of the same size within the same millisecond is told as a change, and never handed as what was described.
describe('rewritten', () => {
    test('a file written again at its size within one millisecond is told as changed, one left alone is read', async () => {
        // Given - two files of one size, last written 0.2 ms into a millisecond, and described
        const place = places.place();
        const root = join(place, 'root');
        mkdirSync(root);
        const told = await realSystem().opened(join(place, 'state'), place);
        if ('refused' in told) {
            throw new Error(told.refused);
        }
        const files = await told.local.files(root);
        written(join(root, 'film'), 'one', 1_700_000_000.0002);
        written(join(root, 'still'), 'one', 1_700_000_000.0002);
        const film = await files.stream(context, 'film', 1024);
        const still = await files.stream(context, 'still', 1024);

        // When - the first is written again 0.6 ms later, then each is read
        written(join(root, 'film'), 'two', 1_700_000_000.0008);
        const said = [
            await code(async () => await Array.fromAsync(film.parts())),
            await code(async () => await Array.fromAsync(still.parts())),
        ];

        // Then - the one written is refused, never handed as whole
        expect(said).toStrictEqual(['system.changed', '']);
    });
});
