import { background } from '../../../../../kernel/confirmation/context.ts';
import { asked, code, pairedBuilds } from '../../../__tests__/link/reading.ts';
import { Wire } from '../../../__tests__/link/transport.adapter.ts';
import { UnansweredError } from '../../../internal/application/gateway/transport.ts';

describe('unanswered', () => {
    // invariant: what may have run on the far Mac is never said as refused: only its own answer says so.
    test('a call whose answer is lost after it left is unanswered, though it ran, and one that never left is refused', async () => {
        // Given - a paired with b, over a way that carries the frame and loses the answer, then over one that carries none
        const [a, b] = await pairedBuilds();
        const wire = new Wire(a.line, b);
        const way = {
            challenge: wire.challenge.bind(wire),
            greet: wire.greet.bind(wire),
        };
        const loses = await a.link.dial(background(), b.line, {
            ...way,
            send: async (context, frame) => {
                await wire.send(context, frame);
                throw new UnansweredError('the channel ended before a reply');
            },
        });

        // When - a asks a call on each
        const lost = await asked(a, loses, 'whoami.read');
        const ran = b.ran.names();
        const cut = await a.link.dial(background(), b.line, {
            ...way,
            send: async () => await Promise.reject(new Error('the context ended')),
        });
        const never = await asked(a, cut, 'whoami.read');

        // Then - the first ran at b and is said unanswered, the second is refused and ran nothing more
        expect([code(lost), ran.length]).toStrictEqual(['link.unanswered', 1]);
        expect([code(never), b.ran.names().length]).toStrictEqual(['link.refused', 1]);
    });
});
