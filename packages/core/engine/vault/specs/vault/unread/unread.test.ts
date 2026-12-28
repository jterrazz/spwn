import { background } from '../../../../../kernel/confirmation/context.ts';
import { held } from '../../../../../kernel/failure/failure.ts';
import { asked, code, list, must, newMac } from '../../../__tests__/vault/mac.ts';

const context = background();
const encoder = new TextEncoder();

describe('unread', () => {
    test('a book that cannot be read is refused by the vault, naming the record and nothing it holds', async () => {
        // Given - a Mac whose book lost its shape, a value written where none belongs
        const mac = newMac();
        await must(mac, 'vault.add', { name: 'deploy-token' });
        const broken = encoder.encode('{"kind":"vault-book","secrets":"n0t-to-be-said"}');
        await mac.shelf.put(context, 'vault.book', 'book', broken);

        // When - the secrets are listed, and one is taken out
        const all = [
            await asked(mac, 'vault.list', {}),
            await asked(mac, 'vault.remove', { secret: 'deploy-token' }),
        ];

        // Then - each says which record, how to go on, and quotes nothing; the record stays as it was
        const said = all.map(({ error }) => String(held(error)?.message));
        const [first] = all;
        expect(said).toStrictEqual([
            'vault.book-unread: vault.book/book',
            'vault.book-unread: vault.book/book',
        ]);
        expect(held(first?.error)?.repair).toContain('memory reset --record vault.book/book');
        const [kept] = await mac.shelf.get(context, 'vault.book', 'book');
        expect(kept).toStrictEqual(broken);
    });

    test('a secret is still taken out of the keychain by its name once the book that named it is set aside', async () => {
        // Given - a secret kept, whose book lost its shape and was then set aside
        const mac = newMac();
        await must(mac, 'vault.add', { name: 'deploy-token' });
        await mac.shelf.put(context, 'vault.book', 'book', encoder.encode('{"kind":7}'));
        await mac.shelf.delete(context, 'vault.book', 'book');

        // When - it is removed by its name, then once more
        const first = await asked(mac, 'vault.remove', { secret: 'deploy-token' });
        const again = await asked(mac, 'vault.remove', { secret: 'deploy-token' });

        // Then - the first took its value out, so the second finds no secret of that name
        expect([code(first.error), code(again.error)]).toStrictEqual(['', 'vault.unknown']);
    });

    test('a mark of a removal that cannot be read still says the removal is not finished', async () => {
        // Given - a secret of the book, whose removal left a mark that cannot be read
        const mac = newMac();
        await must(mac, 'vault.add', { name: 'deploy-token' });
        await mac.shelf.put(context, 'vault.book', 'removing.deploy-token', encoder.encode('{'));

        // When - the secret is granted, and the secrets are listed
        const grant = await asked(mac, 'vault.grant', { secret: 'deploy-token', to: 'build' });
        const listing = await list(mac);

        // Then - the grant is held back, and the list still answers
        expect(code(grant.error)).toBe('vault.unknown');
        expect(listing.secrets.map((row) => row.name)).toStrictEqual(['deploy-token']);
        expect(listing.unfinished?.map((row) => row.name)).toStrictEqual(['deploy-token']);
    });

    test('a book that cannot be read hides no removal cut short, which the listing says once the book is gone', async () => {
        // Given - a book that lost its shape, and the mark of a removal beside it
        const mac = newMac();
        await mac.shelf.put(context, 'vault.book', 'book', encoder.encode('{"kind":7}'));
        await mac.shelf.put(context, 'vault.book', 'removing.deploy-token', encoder.encode('{'));

        // When - the secrets are listed, then again with the book out of the way, and the removal is finished
        const refused = await asked(mac, 'vault.list', {});
        await mac.shelf.delete(context, 'vault.book', 'book');
        const listing = await list(mac);
        await must(mac, 'vault.remove', { secret: 'deploy-token' });
        const after = await list(mac);

        // Then - the refusal names both, the listing names what is left, and nothing is once it is finished
        expect(held(refused.error)?.message).toBe(
            'vault.book-unread: vault.book/book; a removal is not finished either: deploy-token',
        );
        expect(listing.unfinished?.map((row) => row.name)).toStrictEqual(['deploy-token']);
        expect(after).toStrictEqual({ secrets: [] });
    });
});
