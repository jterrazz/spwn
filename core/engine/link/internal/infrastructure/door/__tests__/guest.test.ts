import { background } from '../../../../../../kernel/confirmation/context.ts';
import { answer } from '../door.ts';
import { guest, reachGuest } from '../guest.ts';
import { Held, outcome, pair, refusal, row } from './__setup__/held.ts';

// invariant: a guest is dialed under the print of the host key pinned for it alone: no print, a print of another form,
// or a host that answers with any key but an ed25519 one of that print is refused before this Mac's key signs anything,
// and a dial over the network with no print pinned connects to nothing.
const intruder = new Held();

describe('guest', () => {
    test.each([
        ['no print pinned', '', 'no host key is pinned'],
        [
            'a print of another form',
            'MD5:16:27:ac:a5:76:28:2d:36:63:1b:56:4d:eb:df:a6:48',
            'no host key is pinned',
        ],
        [
            'a host answering with a key of another type',
            `SHA256:${'A'.repeat(43)}`,
            'ssh: handshake failed',
        ],
        [
            'a host answering with a key of another type under the print pinned',
            intruder.fingerprint,
            'ssh: handshake failed',
        ],
    ])(
        'testAGuestIsDialedUnderItsPinnedHostKeyAloneAndNothingIsSignedBefore: %s',
        async (_name, print, says) => {
            // Given - a host that answers with a P-256 key, as a door does, and would let any key log in
            const context = background();
            const mac = new Held();
            const [near, far] = await pair();
            void outcome(
                answer(
                    {
                        key: intruder.key,
                        recognize: async () => await Promise.resolve(row('admin')),
                    },
                    context,
                    far,
                ),
            );

            // When - it is dialed as a guest under the case's print
            const said = await refusal(
                guest(context, near, mac.key, { fingerprint: print, user: 'admin' }),
            );
            far.destroy();

            // Then - the dial is refused, and this Mac's key signed nothing
            expect(said).toContain(says);
            expect(mac.signed).toBe(0);
        },
    );

    test('testAGuestIsDialedUnderItsPinnedHostKeyAloneAndNothingIsSignedBefore: a dial over the network with no print pinned connects to nothing', async () => {
        // Given - a guest at an address of the network, with no print pinned
        const context = background();
        const mac = new Held();

        // When - it is dialed
        const said = await refusal(
            reachGuest(context, 'nowhere.invalid:22', mac.key, { fingerprint: '', user: 'admin' }),
        );

        // Then - nothing is dialed, and this Mac's key signed nothing
        expect(said).toContain('no host key is pinned');
        expect(mac.signed).toBe(0);
    });
});
