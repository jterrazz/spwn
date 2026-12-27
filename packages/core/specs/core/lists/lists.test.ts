import { settled } from '@spwn/test/double';

import type { Admin } from '../../../engine/system/contract/root.ts';
import { given, named } from '../../../kernel/confirmation/confirmation.ts';
import type { Context } from '../../../kernel/confirmation/context.ts';
import { sealed, tried } from '../../../machine/machine/internal/infrastructure/own/linux.ts';
import { debian } from '../__setup__/library.ts';
import { fleet, released } from '../__setup__/machines.ts';
import type { Fleet } from '../__setup__/machines.ts';
import { pairedMac } from '../__setup__/paired.ts';

const encoder = new TextEncoder();

// value: an image of a registry the Library's Machinefile `bare` starts from, which bakes nothing.
const bare =
    "kind: machinefile\nsummary: 'A bare machine.'\nvm:\n    image:\n        from: ghcr.io/cirruslabs/ubuntu@sha256:2222222222222222222222222222222222222222222222222222222222222222\n";

function reader(): (context: unknown, name: string) => Promise<readonly [Uint8Array, boolean]> {
    return async (_context, name) =>
        await Promise.resolve([
            encoder.encode(name === 'bare' ? bare : ''),
            name === 'bare',
        ] as const);
}

// value: the steps a boot runs as root in a Linux guest to let this Mac's key in for its user `admin`, the key left out.
const keyed = [
    '/bin/mkdir -p /home/admin/.ssh',
    String.raw`/bin/sh -c [ "$(/bin/cat /home/admin/.ssh/authorized_keys 2>/dev/null)" = "$1" ] || { umask 077 && printf '%s\n' "$1" > /home/admin/.ssh/authorized_keys; } sh`,
    '/bin/chown -R admin:admin /home/admin/.ssh',
    '/bin/chmod 700 /home/admin/.ssh',
];

// value: the one step that stops a Linux guest, and the one that seals the login of a guest an image is made from.
const poweroff = 'systemctl --no-block poweroff';
const lineOf = ({ command: { args = [], program } }: Admin): string => [program, ...args].join(' ');
const [closes, reads] = [lineOf(sealed), lineOf(tried)];

// value: each command run as root, the key a boot puts in left out of its line.
function lines(rooted: readonly string[]): readonly string[] {
    return rooted.map((line) => line.replace(/ (?:ecdsa|ssh)-[a-z0-9-]+ [A-Za-z0-9+/=]+$/u, ''));
}

// value: the composed core over lab and box, stopped, the machine of the double that stands for an image of a
// registry, and a Library holding `bare`; every command a guest ran as root.
async function composed(): Promise<{ readonly on: Fleet; readonly rooted: string[] }> {
    const rooted: string[] = [];
    const on = await fleet(
        [
            { name: 'lab', running: false },
            { name: 'box', running: false },
            { name: 'ubuntu', recorded: false, running: false, whole: true },
        ],
        {
            besides: () => ({ library: reader() }),
            guests: debian(rooted),
        },
    );
    return { on, rooted };
}

afterEach(settled);

describe('lists', () => {
    afterEach(released);

    test("the boot: a start runs as root exactly this Mac's key put in for admin and the public password tried, the same list whoever asks and whichever machine, nothing of the input in it", async () => {
        // Given - the composed core, and a paired Mac whose link is answered under box's name
        const { on, rooted } = await composed();
        const far = await pairedMac(on, (context: Context) => named(given(context), 'box'));

        // When - This Mac starts lab, then the paired Mac starts box
        const [here] = await on.run('machines', 'start', 'lab');
        const atLab = lines(rooted).slice();
        const there = await far('machines.start', { name: 'box' });

        // Then - each ran the four steps of the key, in their order, then tried the public password, and nothing else
        expect([here, there]).toStrictEqual([0, '{"id":"box","name":"box","state":"running"}']);
        expect([atLab, lines(rooted).slice(atLab.length)]).toStrictEqual([
            [...keyed, reads].map((step) => `lab: ${step}`),
            [...keyed, reads].map((step) => `box: ${step}`),
        ]);
    });

    test('the poweroff: a stop runs as root exactly the poweroff of its system, nothing of the input in it', async () => {
        // Given - the composed core over lab, started
        const { on, rooted } = await composed();
        await on.run('machines', 'start', 'lab');
        const started = rooted.length;

        // When - it is stopped
        const [exit] = await on.run('machines', 'stop', 'lab', '--yes');

        // Then - the one step of the poweroff ran as root
        expect([exit, rooted.slice(started)]).toStrictEqual([0, [`lab: ${poweroff}`]]);
    });

    test("the seal: an image build runs as root in its guest exactly the seal of the login of admin, and nothing of the Machinefile's input", async () => {
        // Given - the composed core whose Library holds `bare`, an image that bakes nothing
        const { on, rooted } = await composed();

        // When - the owner builds it
        const [exit, , told] = await on.run('images', 'build', 'bare');

        // Then - the build guest ran the seal as root, a guest made from the image the read back, and nothing else
        expect([exit, told, rooted]).toStrictEqual([
            0,
            '',
            [`build-bare: ${closes}`, `build-bare: ${reads}`],
        ]);
    });

    test('the far caller: a paired Mac reaches the boot and the poweroff lists alone, never the seal: its image build is refused system.root-refused before the seal, nothing run as root, no guest left', async () => {
        // Given - the composed core whose Library holds `bare`, and a paired Mac
        const { on, rooted } = await composed();
        const far = await pairedMac(on);

        // When - the paired Mac builds it
        const built = await far('images.build', { machinefile: 'bare' });
        const [, listed] = await on.run('machines', 'list');

        // Then - refused by the seal's port with nothing run as root, and the build guest dropped
        expect(built).toContain(
            "system.root-refused: build-bare: root is asked only on This Mac's own engine, never by a paired device",
        );
        expect([rooted, listed.includes('build-bare')]).toStrictEqual([[], false]);
    });
});
