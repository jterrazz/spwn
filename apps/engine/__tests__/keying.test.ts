import { background } from '@spwn/core/kernel/confirmation/context';

import { vaultDoorsOf } from '../keying.ts';
import type { Opens } from '../keying.ts';

const encoder = new TextEncoder();

// value: what the door of the proof answers an act: a status of the act, and the file it was asked of.
async function said(
    act: string,
    path: string,
): Promise<{ readonly status: number; readonly value: string }> {
    return await Promise.resolve({ status: act === 'read' ? -25_300 : -25_293, value: path });
}

// value: a system that refuses its first opening, then opens on a door whose keychain says the act and the file, and
// whose field says the reason.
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
                              field: {
                                  available: async () => await Promise.resolve(true),
                                  typed: async (reason) =>
                                      await Promise.resolve({ value: encoder.encode(reason) }),
                              },
                              keychain: {
                                  add: async (path) => await said('add', path),
                                  delete: async (path) => await said('delete', path),
                                  forget: async (path) => await said('forget', path),
                                  holds: async (path) => await said('holds', path),
                                  keep: async (path) => await said('keep', path),
                                  read: async (path) => await said('read', path),
                              },
                          },
                      });
            },
        },
    };
}

async function failed(act: () => Promise<unknown>): Promise<unknown> {
    try {
        return await act();
    } catch (error) {
        return error instanceof Error ? error.message : String(error);
    }
}

describe('keying', () => {
    test('a system that refused to open fails the act and is asked again at the next, then its door is kept', async () => {
        // Given - the keychain of an engine over a system that refuses its first opening
        const { asked, system } = refusingOnce();
        const { field, keys } = vaultDoorsOf(
            system,
            '/Users/you/.local/state/spwn-next',
            '/Users/you',
        );
        const file = '/Users/you/Library/Keychains/login.keychain-db';

        // When - each act is asked, the first twice
        const answered = [
            await failed(async () => await keys.read(file, 'vault.a')),
            await failed(async () => await keys.read(file, 'vault.a')),
            await failed(async () => await keys.keep(file, 'vault.a', Uint8Array.of(1))),
            await failed(async () => await keys.add(file, 'vault.a', Uint8Array.of(1))),
            await failed(async () => await keys.delete(file, 'vault.a')),
            await failed(async () => await keys.forget(file)),
            await failed(async () => await keys.holds(file, 'vault.a')),
            await failed(async () => await field.available()),
            await failed(async () => {
                const value = await field.typed(background(), 'why');
                return new TextDecoder().decode(value.reveal());
            }),
        ];

        // Then - the first act fails with the refusal, the next opens the system again, and every act after reuses it
        expect([answered, asked]).toStrictEqual([
            [
                'the folder of state is not yours',
                { status: -25_300, value: file },
                { status: -25_293, value: file },
                { status: -25_293, value: file },
                { status: -25_293, value: file },
                { status: -25_293, value: file },
                { status: -25_293, value: file },
                true,
                'why',
            ],
            [
                '/Users/you/.local/state/spwn-next in /Users/you',
                '/Users/you/.local/state/spwn-next in /Users/you',
            ],
        ]);
    });
});
