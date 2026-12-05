import { readFileSync } from 'node:fs';

import { built, machines, matrix, matrixFile } from './__setup__/matrix.ts';

describe('adapters', () => {
    test('the matrix of where every extension applies is the file make generate wrote, byte for byte', async () => {
        // Given - every extension of the build, read against the fixture machines, Debian among them

        // When - the matrix is written from their values
        const written = matrix(await built());

        // Then - it is the file beside the extensions
        expect([machines.map(([name]) => name), written]).toStrictEqual([
            ['this-mac', 'macos-guest', 'ubuntu-guest', 'debian-guest', 'unknown-linux-guest'],
            readFileSync(matrixFile, 'utf8'),
        ]);
    });

    test('Debian is served as Ubuntu is, with no edit of the engine: each extension applies on both alike', async () => {
        // Given - every extension of the build
        const all = await built();

        // When - the column of each Linux guest is read
        const columns = matrix(all)
            .split('\n')
            .slice(2)
            .filter((line) => line !== '')
            .map((line) => line.split(/\s+/u).filter((cell) => cell !== ''));

        // Then - Ubuntu, being like Debian, resolves as Debian does, and Debian applies wherever a Linux that says
        // nothing of itself does
        expect(
            columns.map((cells) => [cells[3] === cells[4], cells[5] !== 'applies' || cells[4] === 'applies']),
        ).toStrictEqual(columns.map(() => [true, true]));
    });
});
