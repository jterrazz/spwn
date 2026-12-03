import { homeOf } from '../homing.ts';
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

describe('homing', () => {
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
