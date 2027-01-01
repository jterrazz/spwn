import { relayedToTheRealSshd } from '../../../__tests__/environment/relayed.ts';
import { integration } from '../contract.specification.ts';

describe('relayed', () => {
    test('a login signed for a machine opens that machine alone at the real sshd, whoever holds both ends of its session', async () => {
        // Given - the real ssh and sshd of the Mac, and one who writes the session of a machine under the host key of another
        const result = await integration.call(async ({ vm }) => await relayedToTheRealSshd(vm));

        // Then - a plain login would enter and is not signed; one that names the other machine is refused; the meant one enters
        expect(result.value).toStrictEqual({
            meant: { entered: true, signed: 1 },
            named: { entered: false, signed: 1 },
            plain: { entered: false, signed: 0 },
            unguarded: { entered: true, signed: 1 },
        });
    });
});
