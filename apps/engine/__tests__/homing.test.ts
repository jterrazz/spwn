import { homeOf, openedOnce } from '../homing.ts';
import type { Opens } from '../homing.ts';

// value: a system that refuses its first opening, then opens on a door whose files say the folder they were asked of.
function refusingOnce(): { readonly asked: string[]; readonly system: Opens } {
    const asked: string[] = [];
    return {
        asked,
        system: {
            opened: async (state, home) => {
                asked.push(`${state} in ${home}`);
                return asked.length === 1
                    ? await Promise.resolve({ refused: 'the folder of state is not yours' })
                    : await Promise.resolve({
                          local: {
                              files: async (root) =>
                                  await Promise.reject(new Error(`the files of ${root}`)),
                          },
                      });
            },
        },
    };
}

async function failed(read: () => Promise<unknown>): Promise<string> {
    try {
        await read();
        return 'read';
    } catch (error) {
        return error instanceof Error ? error.message : String(error);
    }
}

// value: a system that opens on a door whose files say the folder they were asked of, and writes each opening.
function counting(): { readonly asked: string[]; readonly system: Opens } {
    const asked: string[] = [];
    return {
        asked,
        system: {
            opened: async (state, home) => {
                asked.push(`${state} in ${home}`);
                return await Promise.resolve({
                    local: {
                        files: async (root) =>
                            await Promise.reject(new Error(`the files of ${root}`)),
                    },
                });
            },
        },
    };
}

describe('homing', () => {
    test('the system the engine opens at its start is the one its home reads through: it is opened once', async () => {
        // Given - one system opened once for the engine and its home, as the composition root hands both
        const { asked, system } = counting();
        const once = openedOnce(system.opened);
        const home = homeOf({ opened: once }, '/home/you/.local/state/spwn-next', '/home/you');

        // When - the engine opens it at its start, then the home's files are asked twice
        const started = await once('/home/you/.local/state/spwn-next', '/home/you');
        const said = [await failed(home.files), await failed(home.files)];

        // Then - the system was opened once, and every read went through that opening's door
        expect(['local' in started, said, asked]).toStrictEqual([
            true,
            ['the files of /home/you', 'the files of /home/you'],
            ['/home/you/.local/state/spwn-next in /home/you'],
        ]);
    });

    test('the folder that holds the home is reached through the same opening, for an uninstall to tell a home that is a link', async () => {
        // Given - a home read through a system opened once
        const { asked, system } = counting();
        const home = homeOf(
            { opened: openedOnce(system.opened) },
            '/home/you/.local/state/spwn-next',
            '/home/you',
        );

        // When - the home's files, then the files of the folder that holds it, are asked
        const said = [await failed(home.files), await failed(home.parent)];

        // Then - the second is the folder above the home, read through the one opening
        expect([said, asked]).toStrictEqual([
            ['the files of /home/you', 'the files of /home'],
            ['/home/you/.local/state/spwn-next in /home/you'],
        ]);
    });

    test('a system opened once that refused is asked again, and what it opens then is kept', async () => {
        // Given - one system that refuses its first opening, opened once for the engine and its home
        const { asked, system } = refusingOnce();
        const once = openedOnce(system.opened);

        // When - it is opened, then opened again twice
        const told = [await once('/s', '/h'), await once('/s', '/h'), await once('/s', '/h')];

        // Then - the refusal is said, then one opening is kept
        expect([told.map((one) => 'refused' in one), asked.length]).toStrictEqual([
            [true, false, false],
            2,
        ]);
    });

    test('a system that refused to open is asked again at the next read, then its door is kept', async () => {
        // Given - the home of an engine over a system that refuses its first opening
        const { asked, system } = refusingOnce();
        const home = homeOf(system, '/home/you/.local/state/spwn-next', '/home/you');

        // When - its files are asked three times
        const said = [await failed(home.files), await failed(home.files), await failed(home.files)];

        // Then - the first read fails with the refusal, the next opens the system again, and the third reuses its door
        expect([said, asked]).toStrictEqual([
            [
                'the folder of state is not yours',
                'the files of /home/you',
                'the files of /home/you',
            ],
            [
                '/home/you/.local/state/spwn-next in /home/you',
                '/home/you/.local/state/spwn-next in /home/you',
            ],
        ]);
    });
});
