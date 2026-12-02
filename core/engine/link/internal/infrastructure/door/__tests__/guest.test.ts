import { background } from '../../../../../../kernel/confirmation/context.ts';
import { answer } from '../door.ts';
import { guest, reachGuest } from '../guest.ts';
import { Held, pair } from './__setup__/held.ts';

async function refusal(promise: Promise<unknown>): Promise<string> {
    return await promise.then(
        () => 'dialed',
        (error: unknown) => (error instanceof Error ? error.message : String(error)),
    );
}

// invariant: a guest is dialed under the print of the host key pinned for it alone: no print, a print of another form,
// or a host that answers with any key but an ed25519 one of that print is refused before this Mac's key signs anything,
// and a dial over the network with no print pinned connects to nothing.
describe('guest', () => {
    test.each([
        ['no print pinned', '', 'no host key is pinned'],
        ['a print of another form', 'MD5:16:27:ac:a5:76:28:2d:36:63:1b:56:4d:eb:df:a6:48', 'no host key is pinned'],
        ['a host answering with a key of another type', `SHA256:${'A'.repeat(43)}`, 'ssh: handshake failed'],
    ])('testAGuestIsDialedUnderItsPinnedHostKeyAloneAndNothingIsSignedBefore: %s', async (_name, print, says) => {
        const mac = new Held();
        const intruder = new Held();
        const [near, far] = await pair();
        void answer({ key: intruder.key, recognize: async () => await Promise.reject(new Error('never paired')) }, background(), far).catch(
            () => undefined,
        );
        expect(await refusal(guest(background(), near, mac.key, 'admin', print))).toContain(says);
        expect(mac.signed).toBe(0);
        far.destroy();
    });

    test('testAGuestIsDialedUnderItsPinnedHostKeyAloneAndNothingIsSignedBefore: a dial over the network with no print pinned connects to nothing', async () => {
        const mac = new Held();
        expect(await refusal(reachGuest(background(), 'nowhere.invalid:22', mac.key, 'admin', ''))).toContain(
            'no host key is pinned',
        );
        expect(mac.signed).toBe(0);
    });
});
