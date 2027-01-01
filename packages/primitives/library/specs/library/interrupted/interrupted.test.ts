import { background, withCancel } from '@spwn/core/kernel/confirmation/context';

import { Mapped } from '../../../__tests__/library/filesystem.adapter.ts';
import { foldersOf } from '../../../__tests__/library/held.ts';
import type { Sources } from '../../../internal/application/gateway/gateways.ts';
import { updated } from '../../../internal/application/sources.ts';

async function refused(): Promise<never> {
    return await Promise.reject(new Error('no writes'));
}

// value: three sources followed at c0, each at the name its address ends by, over the copies handed.
function following(copies: Sources['copies']): Sources {
    const list = ['acme', 'fleet', 'tools'].map((name) => ({
        address: `https://github.com/acme/${name}.git`,
        commit: 'c0',
        folder: '',
        name,
    }));
    return {
        folders: foldersOf(),
        copies,
        followed: {
            follow: async () => {
                await Promise.resolve();
            },
            forget: refused,
            get: refused,
            list: async () => await Promise.resolve(list),
        },
        index: {},
        turn: {},
        shipped: new Mapped(),
        yours: {
            create: refused,
            createEntry: refused,
            replace: refused,
            folder: refused,
            tree: () => new Mapped(),
            where: (path) => path,
            written: refused,
        },
    };
}

describe('interrupted', () => {
    test('an update its caller ends names the sources already updated and the ones it never tried', async () => {
        // Given - three sources, and a caller that ends the call while the second is fetched
        const [context, cancel] = withCancel(background());
        const fetched: string[] = [];
        const copies: Sources['copies'] = {
            changed: async () => await Promise.resolve([]),
            fetch: async (_context, name) => {
                fetched.push(name);
                if (name === 'fleet') {
                    cancel();
                    throw new Error('the fetch was ended');
                }
                return await Promise.resolve('c1');
            },
            tree: refused,
        };

        // When - every source is updated
        const said = await updated(following(copies), context, '')
            .then(() => '')
            .catch(String);

        // Then - it stops there, and says what became of each of the three
        expect([fetched, said]).toStrictEqual([
            ['acme', 'fleet'],
            'FailureError: library.unreachable: acme updated, fleet not updated, tools not tried: library.unreachable: fleet: the fetch was ended',
        ]);
    });
});
