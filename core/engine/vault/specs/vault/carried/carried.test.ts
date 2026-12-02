import { background } from '../../../../../kernel/confirmation/context.ts';
import { carried, store } from '../../../composition.ts';
import { list, must, newMac } from '../__setup__/mac.ts';

const decoder = new TextDecoder();
const encoder = new TextEncoder();

describe('carried', () => {
    test('a machine renamed takes every grant of the book, once, and a book that names it not is left', async () => {
        // Given - a Mac that granted two secrets to build, one of them to ci already, and one to web alone
        const mac = newMac();
        mac.machines = ['build', 'ci', 'web'];
        for (const [secret, machines] of [
            ['deploy-token', ['build', 'ci']],
            ['npm', ['build']],
            ['other', ['web']],
        ] as const) {
            await must(mac, 'vault.add', { name: secret });
            for (const to of machines) {
                await must(mac, 'vault.grant', { secret, to });
            }
        }
        const [row] = await mac.shelf.list(background(), store.name);
        const move = carried('build', 'ci');

        // When - build is renamed ci, and a book with no grant of build, another row and a document no book is offered
        const [key, document, moved] = move.row('book', row?.document ?? new Uint8Array());
        mac.shelf.plant(store.name, 'book', document);
        const listing = await list(mac);
        const left = [
            move.row('book', encoder.encode('{"kind":"vault-book","secrets":[]}'))[2],
            move.row('other', row?.document ?? new Uint8Array())[2],
            move.row('book', encoder.encode('not a document'))[2],
            move.row('book', encoder.encode('{"secrets":[{"name":1}]}'))[2],
        ];

        // Then - the book moved under its own key, each grant of build is ci's once, and nothing else moved
        expect([key, moved, store.name]).toStrictEqual(['book', true, 'vault.book']);
        expect(listing.secrets.map((one) => [one.name, one.granted])).toStrictEqual([
            ['deploy-token', ['ci']],
            ['npm', ['ci']],
            ['other', ['web']],
        ]);
        expect(decoder.decode(document)).toStartWith(
            '{"kind":"vault-book","secrets":[{"name":"deploy-token"',
        );
        expect(left).toStrictEqual([false, false, false, false]);
    });
});
