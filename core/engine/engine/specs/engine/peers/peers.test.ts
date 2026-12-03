import { thisMac } from '../../../../../extension/machine.ts';
import { background } from '../../../../../kernel/confirmation/context.ts';
import { admitting, presenting } from '../../../../device/contract/presented.ts';
import { over } from '../../../composition.ts';
import { opened } from '../__setup__/opened.ts';

// value: the words of `link.local`, a call answered at This Mac alone.
const local = 'is answered at this Mac alone, and never to a device that asks over a link';

// value: the context of a call a paired Mac asked through the link's door.
function far(): ReturnType<typeof background> {
    return admitting(presenting(background(), 'ssh-ed25519 AAAA'), {
        channels: [],
        fingerprint: 'SHA256:phone',
        name: 'phone',
        paired: '',
    });
}

describe('peers', () => {
    test("a far call that asks another brick's call through the peers the engine composes reaches only what the door would serve: the needs of This Mac read for a paired Mac read its permissions as link.local", async () => {
        // Given - the engine over a fleet that names This Mac, whose needs ask the permissions brick through the peers
        const core = over(
            { started: { pid: 0, since: '', socket: '' } },
            {
                fleet: () => ({
                    locate: async () => {
                        await Promise.resolve();
                    },
                    names: async () => await Promise.resolve([thisMac]),
                }),
            },
        );
        const { calls } = await opened(core);
        const listed = calls.find((one) => one.meta().name === 'needs.list');

        // When - the needs are listed for a paired Mac, then at This Mac
        const asked = [];
        for (const context of [far(), background()]) {
            asked.push(JSON.stringify(await listed?.invoke(context, '{}')));
        }

        // Then - the paired Mac's read of the permissions refused at the peers as at the door; This Mac's was not
        expect(asked.map((one) => one.includes(local))).toStrictEqual([true, false]);
    });
});
