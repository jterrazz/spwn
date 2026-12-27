import { disk } from '../driver.ts';
import { file, open } from '../sqlite.ts';
import { held, ours } from './__setup__/held.ts';

describe('driver', () => {
    test('a connection that writes reaches the disk at each commit, with the full flush where macOS needs it', async () => {
        // Given - a memory, then a connection of the driver that writes it
        const { place } = held();
        const shelf = await open(place, ours);
        await shelf.close();
        const database = disk.open(place, file, 'write');

        // When - its settings are read
        const settings = ['synchronous', 'fullfsync', 'checkpoint_fullfsync'].map(
            (name) =>
                database.query<Record<string, number>, []>(`PRAGMA ${name}`).get()?.[name] ?? -1,
        );
        database.close(false);

        // Then - each commit is flushed whole, and on macOS to the drive itself
        expect(settings).toStrictEqual([2, 1, 1]);
    });
});
