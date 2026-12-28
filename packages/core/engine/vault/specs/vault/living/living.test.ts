import { planning } from '../../../../../kernel/call/call.ts';
import { given } from '../../../../../kernel/confirmation/confirmation.ts';
import { background, withCancel } from '../../../../../kernel/confirmation/context.ts';
import { presenting } from '../../../../device/contract/presented.ts';
import type { Mac } from '../../../__tests__/vault/mac.ts';
import { ask, asked, code, handed, list, must, newMac } from '../../../__tests__/vault/mac.ts';
import { store } from '../../../composition.ts';

const context = background();
const encoder = new TextEncoder();
const decoder = new TextDecoder();
const secret = 'deploy-token';
const grant = { secret, to: 'build' };
const later = '20261201T000000Z';

async function kept(): Promise<Mac> {
    const mac = newMac();
    await must(mac, 'vault.add', { name: secret });
    return mac;
}

async function delivered(mac: Mac): Promise<string> {
    return (await handed(mac, 'build', secret)) === undefined ? 'nothing' : 'handed';
}

async function book(mac: Mac): Promise<string> {
    const rows = await mac.shelf.list(context, store.name);
    return rows.map((row) => decoder.decode(row.document)).join('');
}

// invariant: a grant is of one living creation of a machine: whatever takes its id later was never granted.
describe('living', () => {
    test('a machine made again under the id of a granted one, its grant left behind, is granted nothing until its owner is asked again', async () => {
        // Given - build granted and delivered, then made again with no cleanup between
        const mac = await kept();
        await must(mac, 'vault.grant', grant);
        const first = await delivered(mac);
        mac.made.set('build', later);

        // When - the new build is listed, delivered, then granted by its owner
        const before = [await list(mac), await delivered(mac)] as const;
        const again = await asked(mac, 'vault.grant', grant);
        const after = [await list(mac), await delivered(mac)] as const;
        const document = await book(mac);

        // Then - the old grant is no grant, the owner was asked twice, and the new grant took its place
        expect([first, before[0].secrets[0]?.granted, before[1]]).toStrictEqual([
            'handed',
            [],
            'nothing',
        ]);
        expect([code(again.error), mac.presence.asked.length]).toStrictEqual(['', 2]);
        expect([after[0].secrets[0]?.granted, after[1]]).toStrictEqual([['build'], 'handed']);
        expect(document).toContain(`"granted":["build@${later}+value"]`);
    });

    test.each(['build', 'build@20261130T000000Z'])(
        'a grant of an older build, kept as %s, hands nothing: its owner was told no value goes',
        async (older) => {
            // Given - a book that build wrote
            const mac = await kept();
            const document = await book(mac);
            mac.shelf.plant(
                store.name,
                'book',
                encoder.encode(document.replace('"granted":[]', `"granted":["${older}"]`)),
            );

            // When - it is listed, delivered, then revoked
            const listing = await list(mac);
            const refused = await delivered(mac);
            const revoked = await asked(mac, 'vault.revoke', { from: 'build', secret });
            const after = await book(mac);

            // Then - it is no grant, the list says why and what to do, and it can still be taken out of the book
            const [row] = listing.secrets;
            expect([row?.granted, row?.next, refused, code(revoked.error)]).toStrictEqual([
                [],
                'approved for build by an earlier Spwn, which hands nothing: run `spwn-next vault grant deploy-token --to build`',
                'nothing',
                '',
            ]);
            expect(after).toContain('"granted":[]');
        },
    );

    test('an approval given for a machine replaced, deleted or losing its value while the owner was asked writes no grant', async () => {
        // Given - what changes while the sheet is open
        const changes: readonly ((mac: Mac) => Promise<void>)[] = [
            async (mac) => {
                mac.made.set('build', later);
                await Promise.resolve();
            },
            async (mac) => {
                mac.machines = ['web'];
                await Promise.resolve();
            },
            async (mac) => {
                await mac.keychain.drop(context, `vault.${secret}`);
            },
        ];

        // When - the owner accepts each
        const seen = [];
        for (const change of changes) {
            const mac = await kept();
            mac.presence.holding = async () => {
                await change(mac);
            };
            const { error } = await asked(mac, 'vault.grant', grant);
            const written = await book(mac);
            seen.push([code(error), written.includes('"granted":[]')]);
        }

        // Then - each is refused, and the book holds no grant
        expect(seen).toStrictEqual([
            ['vault.no-presence', true],
            ['vault.unknown-machine', true],
            ['vault.unknown', true],
        ]);
    });

    test('a machine replaced while its secret is read from the keychain is delivered nothing', async () => {
        // Given - build granted, and a keychain slow enough for another build to take its id
        const mac = await kept();
        await must(mac, 'vault.grant', grant);
        const open = mac.keychain.open.bind(mac.keychain);
        mac.keychain.open = async (at, item) => {
            mac.made.set('build', later);
            return await open(at, item);
        };

        // When - it is delivered
        const refused = await delivered(mac);

        // Then - the value read goes nowhere
        expect(refused).toBe('nothing');
    });

    test('a revoke asked before a delivery is written before it', async () => {
        // Given - build granted, and a revoke not waited for
        const mac = await kept();
        await must(mac, 'vault.grant', grant);

        // When - the delivery is asked at once after
        const revoking = asked(mac, 'vault.revoke', { from: 'build', secret });
        const refused = await delivered(mac);
        await revoking;

        // Then - it is refused
        expect(refused).toBe('nothing');
    });

    test('a machine whose creation cannot be told is granted nothing, and nobody is asked', async () => {
        // Given - creations that name another machine, no moment, or nothing at all
        const seen = [];
        for (const moment of ['', 'soon', `${later}/github`]) {
            const mac = await kept();
            mac.made.set('build', moment);
            const { error } = await asked(mac, 'vault.grant', grant);
            seen.push([code(error), mac.presence.asked.length]);
        }

        // Then - each is no machine of this Mac
        expect(seen).toStrictEqual(seen.map(() => ['vault.unknown-machine', 0]));
        expect(seen).toHaveLength(3);
    });

    test('a list, a plan, a caller of the link and a request already cancelled ask nobody', async () => {
        // Given - a secret, a caller of the link and a request cancelled
        const mac = await kept();
        const here = given(context);
        const [cancelled, cancel] = withCancel(here);
        cancel();

        // When - each asks
        await list(mac);
        const planned = await ask(mac.vault.calls, planning(here), 'vault.grant', grant);
        const refused = [
            await ask(mac.vault.calls, presenting(here, 'ssh-ed25519 AAAA'), 'vault.grant', grant),
            await ask(mac.vault.calls, cancelled, 'vault.grant', grant),
        ];

        // Then - the plan answered, the others were refused, and the sheet was never shown
        expect([
            code(planned.error),
            ...refused.map((one) => code(one.error)),
            mac.presence.asked,
        ]).toStrictEqual(['', 'vault.far', 'vault.no-presence', []]);
    });

    test('a locked keychain says so to a grant, and never that the secret is unknown', async () => {
        // Given - a secret, its keychain then locked
        const mac = await kept();
        mac.keychain.locked = true;

        // When - it is granted
        const { error } = await asked(mac, 'vault.grant', grant);

        // Then - the keychain is what refused, before the owner was asked
        expect([code(error), mac.presence.asked]).toStrictEqual(['keychain.locked', []]);
    });
});
