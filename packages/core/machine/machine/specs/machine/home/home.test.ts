import type { Files } from '../../../../../engine/system/contract/files.ts';
import { background } from '../../../../../kernel/confirmation/context.ts';
import { held } from '../../../../../kernel/failure/failure.ts';
import { cleaned, copying } from '../../../__tests__/machine/copying.ts';
import { Copier } from '../../../internal/application/copy.ts';
import { Marks, unkept } from '../../../internal/application/marks.ts';

const context = background();

// value: the engine's own door of a home, its every verb its own but `under`, which answers as the proof says.
function withUnder(door: Files, under: Files['under']): Files {
    return {
        discard: async (c, folder) => {
            await door.discard(c, folder);
        },
        erase: async (c, folder) => {
            await door.erase(c, folder);
        },
        exchange: async (c, one, other) => {
            await door.exchange(c, one, other);
        },
        identity: async (c, folder) => await door.identity(c, folder),
        folderMode: async (c, folder) => await door.folderMode(c, folder),
        list: async (c, folder) => await door.list(c, folder),
        digest: async (c, name, most) => await door.digest(c, name, most),
        make: async (c, folder) => {
            await door.make(c, folder);
        },
        move: async (c, from, to) => {
            await door.move(c, from, to);
        },
        pour: async (c, name, put) => {
            await door.pour(c, name, put);
        },
        private: async (c, folder) => {
            await door.private(c, folder);
        },
        read: async (c, name, most) => await door.read(c, name, most),
        remove: async (c, name, seen) => {
            await door.remove(c, name, seen);
        },
        stream: async (c, name, most) => await door.stream(c, name, most),
        tail: async (c, name, most) => await door.tail(c, name, most),
        tighten: async (c, name) => {
            await door.tighten(c, name);
        },
        under,
        unlink: async (c, name, target) => {
            await door.unlink(c, name, target);
        },
        unpack: async (c, archive, into, bounds) => {
            await door.unpack(c, archive, into, bounds);
        },
        write: async (c, name, put) => {
            await door.write(c, name, put);
        },
    };
}

afterAll(cleaned);

describe('home', () => {
    test('a path of this Mac the door finds under a folder no machine shares, or cannot judge, is a bad path', async () => {
        // Given - a file a copy may reach by its name, and a door that puts it under an unshared folder, then cannot tell
        const c = await copying();
        const answers: (() => boolean)[] = [
            () => true,
            () => {
                throw new Error('the door could not tell');
            },
        ];
        const asked: string[] = [];
        const files = withUnder(c.files, async (_context, name) => {
            asked.push(name);
            const answer = answers.shift() ?? (() => false);
            return await Promise.resolve(answer());
        });
        const copier = new Copier({
            marks: new Marks(unkept()),
            guests: c.guests,
            home: async () => await Promise.resolve({ files, path: c.mac }),
            machines: c.machines,
            project: `${c.mac}/Documents`,
        });

        // When - the file is copied to a machine twice
        const copied = async (): Promise<string> => {
            try {
                await copier.copy(context, {
                    destination: 'build:~/',
                    overwrite: '',
                    source: `${c.mac}/Documents/report.pdf`,
                });
                return 'none';
            } catch (error) {
                return held(error)?.mode.code ?? String(error);
            }
        };
        const said = [await copied(), await copied()];

        // Then - both are refused before any machine is dialed, the door asked of the path each time
        expect([said, asked, c.dialed]).toStrictEqual([
            ['machine.bad-path', 'machine.bad-path'],
            ['Documents/report.pdf', 'Documents/report.pdf'],
            [],
        ]);
    });
});
