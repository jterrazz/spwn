import { background } from '../../../../../kernel/confirmation/context.ts';
import { held } from '../../../../../kernel/failure/failure.ts';
import { Copier } from '../../../internal/application/copy.ts';
import { cleaned, copying } from '../__setup__/copying.ts';

const context = background();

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
        const files = {
            ...c.files,
            under: async (_context: unknown, name: string) => {
                asked.push(name);
                const answer = answers.shift() ?? (() => false);
                return await Promise.resolve(answer());
            },
        };
        const copier = new Copier({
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
