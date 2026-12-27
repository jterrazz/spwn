import { program } from '../../../../../kernel/configuration/place.ts';
import { shippedOf } from '../../../__tests__/machine/guest.ts';
import { deviceLine, KeyedGuest, lined, started } from '../../../__tests__/machine/keyed.ts';

const open = `The public password \`admin\` of its image still opens this machine: Spwn could not take it away, as its disk is full. Free some room in it, then stop it with \`${program} machines stop dev\` and start it: Spwn tries again at each start.`;
const behind =
    'The disk of dev is full: Spwn could not update its program in it. Free some room, then restart dev.';

// value: a machine running Linux that the public password opens, on a disk with no room, started once.
async function full(kept: boolean) {
    const [answered] = deviceLine();
    const inside = new KeyedGuest();
    inside.public = true;
    inside.full = true;
    inside.kept = kept;
    const start = await started(
        'linux',
        inside,
        lined(answered),
        new Map([['linux', shippedOf('0.2.0')]]),
    );
    return { inside, start };
}

describe('both', () => {
    test('whoever starts a full machine still open reads both, that it is still open first', async () => {
        // Given - a full machine that the public password opens, and a build with a newer program
        // When - a person starts it
        const { inside, start } = await full(false);

        // Then - it runs as it was, and the answer says both, whole
        expect([start.refused, start.running, start.program, inside.public]).toStrictEqual([
            '',
            true,
            'spwn-next 0.1.0\n',
            true,
        ]);
        expect(JSON.parse(start.answered)).toMatchObject({ note: `${open} ${behind}` });
    });

    test('a full machine still open that the engine starts by itself tells both at this Mac, that it is still open first', async () => {
        // Given - the same machine, kept running
        // When - the engine starts it
        const { inside, start } = await full(true);

        // Then - it runs, and each is told alone
        expect([start.running, inside.told]).toStrictEqual([true, [open, behind]]);
    });
});
