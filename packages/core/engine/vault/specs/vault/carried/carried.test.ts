import { background } from '../../../../../kernel/confirmation/context.ts';
import { list, must, newMac } from '../../../__tests__/vault/mac.ts';
import { carried, store } from '../../../composition.ts';

const decoder = new TextDecoder();
const encoder = new TextEncoder();

describe('carried', () => {
    test('a change of id moves the bare grants of an older build, once, never the grant of a creation, and leaves a book that names none', async () => {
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
        const granted = await mac.shelf.list(background(), store.name);
        const scoped = granted[0]?.document ?? new Uint8Array();
        const bare = encoder.encode(
            decoder.decode(scoped).replaceAll('@20261130T000000Z+value', ''),
        );
        const move = carried('build', 'ci');

        // When - build is renamed ci, and a book with no grant of build, another row and a document no book is offered
        const [key, document, moved] = move.row('book', bare);
        const unmoved = move.row('book', scoped);
        mac.shelf.plant(store.name, 'book', document);
        const listing = await list(mac);
        const left = [
            move.row('book', encoder.encode('{"kind":"vault-book","secrets":[]}'))[2],
            move.row('other', bare)[2],
            move.row('book', encoder.encode('not a document'))[2],
            move.row('book', encoder.encode('{"secrets":[{"name":1}]}'))[2],
        ];

        // Then - each bare grant of build is ci's once and is no grant, and no grant of a creation moved
        expect([key, moved, store.name]).toStrictEqual(['book', true, 'vault.book']);
        expect(decoder.decode(document).match(/"granted":[^\]]*\]/gu)).toStrictEqual([
            '"granted":["ci"]',
            '"granted":["ci"]',
            '"granted":["web"]',
        ]);
        expect([listing.secrets.map((one) => one.granted), unmoved]).toStrictEqual([
            [[], [], []],
            ['book', scoped, false],
        ]);
        expect(decoder.decode(document)).toStartWith(
            '{"kind":"vault-book","secrets":[{"name":"deploy-token"',
        );
        expect(left).toStrictEqual([false, false, false, false]);
    });
});
