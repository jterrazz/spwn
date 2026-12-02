import { background } from '../../../../../kernel/confirmation/context.ts';
import type { Shown } from '../../../../device/contract/device.ts';
import { askHere, connection, newMacOf, outcome } from '../__setup__/linktest.ts';

function said(error: unknown): string {
    return error instanceof Error ? error.message : String(error);
}

// invariant: a guest is dialed under the print of the host key pinned for it alone: no print, a print of another form,
// or a host that answers with any key but an ed25519 one of that print is refused before this Mac's key signs anything,
// and a dial over the network with no print pinned connects to nothing.
describe('guest', () => {
    test.each([
        ['no print pinned', async () => await Promise.resolve(''), 'no host key is pinned'],
        [
            'a print of another form',
            async () =>
                await Promise.resolve('MD5:16:27:ac:a5:76:28:2d:36:63:1b:56:4d:eb:df:a6:48'),
            'no host key is pinned',
        ],
        [
            'a host answering with a key of another type',
            async () => await Promise.resolve(`SHA256:${'A'.repeat(43)}`),
            'ssh: handshake failed',
        ],
        [
            'a host answering with a key of another type under the print pinned',
            async (intruder: string) => await Promise.resolve(intruder),
            'ssh: handshake failed',
        ],
    ])(
        'testAGuestIsDialedUnderItsPinnedHostKeyAloneAndNothingIsSignedBefore: %s',
        async (_name, printOf, says) => {
            // Given - a host that answers with another Mac's door, a P-256 key, and would let this Mac in
            const context = background();
            const mac = await newMacOf('studio', '0.42.0');
            const other = await newMacOf('intruder', '0.42.0');
            const shown = await askHere(other.devices, 'devices.show', {});
            const print = await printOf((shown.out as Shown).fingerprint);
            const [near, far] = await connection();
            void outcome(other.link.answer(context, far));

            // When - it is dialed as a guest under the case's print
            const dialed = await outcome(mac.link.guest(context, near, 'admin', print));
            far.destroy();

            // Then - the dial is refused, and this Mac's key signed nothing
            expect(said(dialed)).toContain(says);
            expect(mac.key.signed).toBe(0);
        },
    );

    test('testAGuestIsDialedUnderItsPinnedHostKeyAloneAndNothingIsSignedBefore: a dial over the network with no print pinned connects to nothing', async () => {
        // Given - a guest at an address of the network, with no print pinned
        const mac = await newMacOf('studio', '0.42.0');

        // When - it is dialed
        const dialed = await outcome(
            mac.link.reachGuest(background(), 'nowhere.invalid:22', 'admin', ''),
        );

        // Then - nothing is dialed, and this Mac's key signed nothing
        expect(said(dialed)).toContain('no host key is pinned');
        expect(mac.key.signed).toBe(0);
    });
});
