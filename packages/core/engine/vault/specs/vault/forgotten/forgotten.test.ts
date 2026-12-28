import { background } from '../../../../../kernel/confirmation/context.ts';
import { list, must, newMac, thrown } from '../../../__tests__/vault/mac.ts';
import { store, unnamed } from '../../../composition.ts';

const encoder = new TextEncoder();

describe('forgotten', () => {
    test('a machine deleted loses every grant of the book, and only its own: a book that grants it nothing is left', async () => {
        // Given - a Mac that granted two secrets to dev, one to lab too, the other to dev-2 too, and one to dev-2 alone
        const mac = newMac();
        mac.machines = ['dev', 'dev-2', 'lab'];
        for (const [secret, machines] of [
            ['deploy-token', ['dev', 'lab']],
            ['npm', ['dev', 'dev-2']],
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
            ['npm', ['dev-2']],
            ['other', ['dev-2']],
        ]);
        expect(left).toStrictEqual([undefined, undefined, undefined, undefined]);
    });

    test('a grant waiting on the owner when its machine is deleted is never written, though he accepts', async () => {
        // Given - a Mac holding token, a grant of it to dev asked and waiting on the owner at this Mac
        const mac = newMac();
        mac.machines = ['dev', 'lab'];
        await must(mac, 'vault.add', { name: 'token' });
        await must(mac, 'vault.grant', { secret: 'token', to: 'lab' });
        const asked = Promise.withResolvers<undefined>();
        const answer = Promise.withResolvers<undefined>();
        mac.presence.holding = async () => {
            asked.resolve(undefined);
            await answer.promise;
        };
        const granting = thrown(
            async () => await must(mac, 'vault.grant', { secret: 'token', to: 'dev' }),
        );
        await asked.promise;

        // When - dev is deleted and its grants forgotten while the owner has not answered, then he accepts
        mac.machines = ['lab'];
        const forgetting = mac.vault.unnamed(background(), 'dev@20261130T000000Z');
        answer.resolve(undefined);
        const refused = await granting;
        const count = await forgetting;
        const listing = await list(mac);

        // Then - the grant was refused, so the forgetting found none, and lab keeps its own
        expect([
            refused,
            count,
            listing.secrets.map((one) => [one.name, one.granted]),
        ]).toStrictEqual(['vault.unknown-machine', 0, [['token', ['lab']]]]);
    });

    test('a forget that finds a machine of this Mac there again under the id leaves the book: the make that took it back keeps its grant', async () => {
        // Given - a Mac that granted token to a dev made again under the id since the first was deleted
        const mac = newMac();
        mac.machines = ['dev', 'lab'];
        await must(mac, 'vault.add', { name: 'token' });
        await must(mac, 'vault.grant', { secret: 'token', to: 'dev' });

        // When - the delete of the first dev forgets its creation
        const count = await mac.vault.unnamed(background(), 'dev@20261130T000000Z');
        const listing = await list(mac);

        // Then - nothing was taken: the new dev keeps its grant
        expect([count, listing.secrets.map((one) => [one.name, one.granted])]).toStrictEqual([
            0,
            [['token', ['dev']]],
        ]);
    });
});
