import { background } from '@spwn/core/extensiontest';

import { audience } from '../../../contract/ports.ts';
import { Ports } from '../../../internal/application/ports.ts';
import { failure, share, shared, signedIn, signedOut, tailnet } from '../__setup__/machines.ts';
import type { Flaky } from '../__setup__/machines.ts';

// value: the bound the proofs of a program that never answers cut it off at, in milliseconds.
const bound = 50;

// value: whether `ports share 3000` on box, with the words given, was refused with each part said.
async function refusedWith(
    box: Flaky,
    words: readonly string[],
    parts: readonly string[],
): Promise<boolean> {
    const [exit, , told] = await box.machine.command(
        'ports',
        'share',
        '--on',
        'box',
        '3000',
        ...words,
    );
    return parts.every((part) => exit !== 0 && told.includes(part));
}

describe('share', () => {
    test('testAPublicShareAsksItsAudienceTypedAgain', async () => {
        // Given - a Mac signed in to a tailnet that serves nothing
        const box = signedIn();

        // When - shares asked with no word, another word, a yes or a private word, then one given its word
        const refused = [
            await refusedWith(
                box,
                ['--to', 'public'],
                ['confirmation.word-needed: public', 'anyone on the internet'],
            ),
            await refusedWith(
                box,
                ['--to', 'public', '--confirm', '3000'],
                ['confirmation.mismatch: 3000'],
            ),
            await refusedWith(box, ['--to', 'public', '--yes'], ['command.bad-usage']),
            await refusedWith(
                box,
                ['--to', 'private', '--confirm', 'public'],
                ['command.bad-usage'],
            ),
        ];
        const servedAfterRefusals = await tailnet(box.machine);
        const [exit, answered, told] = await box.machine.command(
            'ports',
            'share',
            '--on',
            'box',
            '3000',
            '--to',
            'public',
            '--confirm',
            'public',
        );

        const served = await tailnet(box.machine);

        // Then - each refused share serves nothing, and the share given its word is served on 443 to the internet
        expect(refused).toStrictEqual([true, true, true, true]);
        expect(servedAfterRefusals).toStrictEqual([]);
        expect([exit, answered.includes('"link":"https://box.tail0.ts.net/"'), told]).toStrictEqual(
            [0, true, ''],
        );
        expect(served).toStrictEqual(['443 http://127.0.0.1:3000 funnel']);
    });

    test('testAShareThatNamesNoAudienceReachesThePrivateNetwork', async () => {
        // Given - three Macs signed in to a tailnet that serves nothing
        const box = signedIn();
        const asked = signedIn();
        const alone = signedIn();

        // When - a share names no audience, by the use case and by the command, and one names the machine alone
        const answered = shared(await share(new Ports(), box.handle, '3000', ''));
        const [exit, command] = await asked.machine.command(
            'ports',
            'share',
            '--on',
            'box',
            '4000',
        );
        await share(new Ports(), alone.handle, '3000', audience.local);
        const served = [await tailnet(box.machine), await tailnet(asked.machine)];

        // Then - the first two reach the private network, and the share of the machine alone runs nothing
        expect(answered).toStrictEqual(['3000 private https://box.tail0.ts.net:3000/']);
        expect([exit, command.includes('"to":"private"')]).toStrictEqual([0, true]);
        expect(alone.machine.ran).toStrictEqual([]);
        expect(served).toStrictEqual([
            ['3000 http://127.0.0.1:3000'],
            ['4000 http://127.0.0.1:4000'],
        ]);
    });

    test('testReservedPortsAndWordsThatAreNoPortAreRefused', async () => {
        // Given - words that are the machine's ssh, ports of the system, and no port at all
        const cases = [
            ['22', 'ports.reserved: box: 22'],
            ['80', 'ports.reserved: box: 80'],
            ['1023', 'ports.reserved: box: 1023'],
            ['0', 'ports.not-a-port: 0'],
            ['65536', 'ports.not-a-port: 65536'],
            ['03000', 'ports.not-a-port: 03000'],
            ['web', 'ports.not-a-port: web'],
        ] as const;

        // When - each is shared to the internet on a machine of its own, and a port to an audience of no name
        const said: (readonly [string, number])[] = [];
        for (const [port] of cases) {
            const box = signedIn();
            const refusal = await failure(share(new Ports(), box.handle, port, audience.public));
            said.push([refusal, box.machine.ran.length]);
        }
        const nameless = await failure(share(new Ports(), signedIn().handle, '3000', 'everyone'));

        // Then - each is refused in its words before anything runs
        expect(said).toStrictEqual(cases.map(([, want]) => [want, 0]));
        expect(nameless).toBe('ports.unknown-audience: everyone');
    });

    test('testAShareBeyondAMachineSignedOutIsRefused', async () => {
        // Given - an Ubuntu signed in to no tailnet
        const box = signedOut();
        const p = new Ports();

        // When - a port is shared with the private network, then with the machine alone
        const refused = await failure(share(p, box.handle, '3000', audience.private));
        const ran = [...box.machine.ran];
        const alone = shared(await share(p, box.handle, '3000', audience.local));

        // Then - the first is refused once Tailscale says it is logged out, and the machine alone is still offered
        expect([refused, ran]).toStrictEqual(['ports.signed-out: box', ['tailscale status']]);
        expect(alone).toStrictEqual(['3000 local http://localhost:3000']);
    });

    test('testATailnetNeverReadGivesOutNoPort', async () => {
        // Given - a Mac whose tailnet does not answer what it serves
        const box = signedIn();
        const p = new Ports();
        box.down.add('tailscale serve status --json');

        // When - a port is shared to the internet, then again once the tailnet answers
        const refused = await failure(share(p, box.handle, '3000', audience.public));
        box.down.delete('tailscale serve status --json');
        const servedBetween = await tailnet(box.machine);
        const answered = shared(await share(p, box.handle, '3000', audience.public));

        // Then - the first is refused with nothing served, and the second takes its port then
        expect(refused).toBe('ports.unreadable: box: tailscale does not answer');
        expect(servedBetween).toStrictEqual([]);
        expect(answered).toStrictEqual(['3000 public https://box.tail0.ts.net/']);
    });

    test.each([
        [
            'lsof -nP -iTCP -sTCP:LISTEN -Fn',
            'ports.unreadable: box: `lsof -nP -iTCP -sTCP:LISTEN -Fn` did not answer within 50ms',
        ],
        [
            'tailscale status',
            'ports.unreadable: box: `tailscale status` did not answer within 50ms',
        ],
        [
            'tailscale serve status --json',
            'ports.unreadable: box: `tailscale serve status --json` did not answer within 50ms',
        ],
        [
            'tailscale serve --bg --https 3000 http://127.0.0.1:3000',
            'ports.unreadable: box: `tailscale serve --bg --https 3000 http://127.0.0.1:3000` did not answer within 50ms',
        ],
        [
            'tailscale serve --https 3000 off',
            'ports.still-shared: box: 3000, still reached by private',
        ],
    ])('testAProgramThatNeverAnswersIsCutOffAtTheBound: %s', async (hung, want) => {
        // Given - a Mac signed in, whose one program never answers, with a share when that program takes one back
        const p = new Ports(bound);
        const box = signedIn();
        if (hung.endsWith(' off')) {
            await share(p, box.handle, '3000', audience.private);
        }
        box.hung.add(hung);

        // When - the call that runs it is asked
        const context = background();
        const call = async (): Promise<unknown> => {
            if (hung.startsWith('lsof')) {
                return await p.list(context, box.handle, { all: '' });
            }
            return hung.endsWith(' off')
                ? await p.unshare(context, box.handle, { port: '3000' })
                : await p.share(context, box.handle, { port: '3000', to: '' });
        };

        const refused = await failure(call());

        // Then - it is cut off at the bound, and says which program did not answer
        expect(refused).toBe(want);
    });
});
