import { background } from '../../../../../kernel/confirmation/context.ts';
import { store, unnamed } from '../../../composition.ts';
import { list, must, newMac } from '../__setup__/mac.ts';

const encoder = new TextEncoder();

describe('forgotten', () => {
    test('a machine deleted loses every grant of the book, and only its own: a book that grants it nothing is left', async () => {
        // Given - a Mac that granted two secrets to dev, one of them to lab too, and one to dev-2 alone
        const mac = newMac();
        mac.machines = ['dev', 'dev-2', 'lab'];
        for (const [secret, machines] of [
            ['deploy-token', ['dev', 'lab']],
            ['npm', ['dev']],
            ['other', ['dev-2']],
        ] as const) {
            await must(mac, 'vault.add', { name: secret });
            for (const to of machines) {
                await must(mac, 'vault.grant', { secret, to });
            }
        }
        const [row] = await mac.shelf.list(background(), store.name);
        const book = row?.document ?? new Uint8Array();

        // When - dev's id is forgotten from the book, and from a book with no grant of it, another row and no document
        const forgotten = unnamed.row('book', book, 'dev');
        mac.shelf.plant(store.name, 'book', forgotten ?? book);
        const listing = await list(mac);
        const left = [
            unnamed.row('book', encoder.encode('{"kind":"vault-book","secrets":[]}'), 'dev'),
            unnamed.row('other', book, 'dev'),
            unnamed.row('book', encoder.encode('not a document'), 'dev'),
            unnamed.row('book', encoder.encode('{"secrets":[{"name":1}]}'), 'dev'),
        ];

        // Then - the book is rewritten, dev holds no grant, lab and dev-2 keep theirs, and nothing else is touched
        expect([unnamed.store, forgotten instanceof Uint8Array]).toStrictEqual([
            'vault.book',
            true,
        ]);
        expect(listing.secrets.map((one) => [one.name, one.granted])).toStrictEqual([
            ['deploy-token', ['lab']],
            ['npm', []],
            ['other', ['dev-2']],
        ]);
        expect(left).toStrictEqual([undefined, undefined, undefined, undefined]);
    });
});
