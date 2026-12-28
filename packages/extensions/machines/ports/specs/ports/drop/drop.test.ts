import { background } from '@spwn/core/engine/extensiontest';

import {
    failure,
    share,
    shared,
    signedIn,
    tailnet,
    unbounded,
} from '../../../__tests__/ports/machines.ts';
import type { Flaky } from '../../../__tests__/ports/machines.ts';
import type { Ports as Answered } from '../../../contract/answered.ts';
import { audience } from '../../../contract/ports.ts';
import { Ports } from '../../../internal/application/ports.ts';

type Audience = typeof audience.private | typeof audience.public;

// value: what the tailnet serves of port 3000 by each mode, what it serves once moved to the other audience, the link
// of the share, the run that takes it back, and the other audience.
const modes = {
    private: {
        entry: '3000 http://127.0.0.1:3000',
        link: 'https://box.tail0.ts.net:3000/',
        moved: '443 http://127.0.0.1:3000 funnel',
        off: 'tailscale serve --https 3000 off',
        other: audience.public,
    },
    public: {
        entry: '443 http://127.0.0.1:3000 funnel',
        link: 'https://box.tail0.ts.net/',
        moved: '3000 http://127.0.0.1:3000',
        off: 'tailscale funnel --https 443 off',
        other: audience.private,
    },
} as const;

type Path =
    | 'gone with its machine'
    | 'moved to the other audience'
    | 'narrowed to the machine'
    | 'unshared';

// value: the paths that drop what a share serves on the tailnet, each run on a machine that serves port 3000 by the
// mode said: taken back by the call that drops it, or found gone by the beat after something outside Spwn took it.
async function drop(path: Path, p: Ports, box: Flaky, to: Audience): Promise<Answered> {
    switch (path) {
        case 'unshared': {
            return await p.unshare(background(), box.handle, { port: '3000' });
        }
        case 'narrowed to the machine': {
            return await share(p, box.handle, '3000', audience.local);
        }
        case 'moved to the other audience': {
            return await share(p, box.handle, '3000', modes[to].other);
        }
        case 'gone with its machine': {
            const [verb, port] = to === audience.public ? ['funnel', '443'] : ['serve', '3000'];
            await box.machine.run(background(), 'tailscale', verb, '--https', port, 'off');
            await p.tick(background(), box.handle, new Date(0));
            return await p.list(background(), box.handle, { all: '' });
        }
    }
}

// value: each path, and what the shares say after it, when the path says.
const paths: readonly (readonly [Path, readonly string[] | undefined])[] = [
    ['unshared', undefined],
    ['narrowed to the machine', ['3000 local http://localhost:3000']],
    ['moved to the other audience', undefined],
    ['gone with its machine', []],
];

const cases = paths.flatMap(([path, after]) =>
    [audience.private, audience.public].map((to) => [`${path}, ${to}`, path, after, to] as const),
);

describe('drop', () => {
    test.each(cases)(
        'testEveryPathThatDropsAShareTakesItsEntryBackInTheModeItWasServedIn: %s',
        async (name, path, after, to) => {
            // Given - a Mac that shares port 3000 to the audience said
            const p = new Ports(unbounded);
            const box = signedIn();
            const first = shared(await share(p, box.handle, '3000', to));

            // When - the path drops it
            const answered = await drop(path, p, box, to);
            const served = await tailnet(box.machine);

            // Then - its entry is taken back in its mode, a share moved is served in the new mode alone, none is owed
            expect(first).toStrictEqual([`3000 ${to} ${modes[to].link}`]);
            expect(after === undefined ? [] : shared(answered)).toStrictEqual(after ?? []);
            expect(answered.owed).toStrictEqual([]);
            expect(served).toStrictEqual(name.startsWith('moved') ? [modes[to].moved] : []);
        },
    );

    test.each([audience.private, audience.public])(
        'testAnUnshareTheTailnetFailsIsOwedAndTakenBackAtTheNextBeat: %s',
        async (to) => {
            // Given - a Mac that shares port 3000, whose take-back fails
            const p = new Ports(unbounded);
            const box = signedIn();
            await share(p, box.handle, '3000', to);
            box.down.add(modes[to].off);

            // When - it is unshared, a beat comes while the tailnet still fails, then another once it answers
            const refused = await failure(p.unshare(background(), box.handle, { port: '3000' }));
            const owing = await p.list(background(), box.handle, { all: '' });
            await p.tick(background(), box.handle, new Date(0));
            const servedWhileFailing = await tailnet(box.machine);
            box.down.delete(modes[to].off);
            await p.tick(background(), box.handle, new Date(0));
            const servedAfter = await tailnet(box.machine);
            const settled = await p.list(background(), box.handle, { all: '' });

            // Then - the share is forgotten and its entry owed, taken back by the beat after
            expect(refused).toBe(`ports.still-shared: box: 3000, still reached by ${to}`);
            expect([owing.shares.length, owing.owed.map((one) => one.to)]).toStrictEqual([0, [to]]);
            expect([servedWhileFailing, servedAfter]).toStrictEqual([[modes[to].entry], []]);
            expect([settled.owed, settled.shares]).toStrictEqual([[], []]);
        },
    );

    test('an unshare while the tailnet cannot be read is owed, never taken as gone', async () => {
        // Given - a Mac that shares port 3000 with the tailnet, whose tailnet then cannot say what it serves
        const p = new Ports(unbounded);
        const box = signedIn();
        await share(p, box.handle, '3000', audience.private);
        box.down.add('tailscale serve status --json');

        // When - it is unshared
        const refused = await failure(p.unshare(background(), box.handle, { port: '3000' }));
        box.down.delete('tailscale serve status --json');
        const owing = await p.list(background(), box.handle, { all: '' });
        const served = await tailnet(box.machine);

        // Then - the share is forgotten, its entry still served and owed
        expect(refused).toBe('ports.still-shared: box: 3000, still reached by private');
        expect([owing.shares.length, owing.owed.map((one) => one.port)]).toStrictEqual([0, [3000]]);
        expect(served).toStrictEqual(['3000 http://127.0.0.1:3000']);
    });

    test('testAStaleEntryGivesItsPortToNoShare', async () => {
        // Given - a Mac whose unshares of 8000 to the internet and 9000 to the tailnet are owed
        const p = new Ports(unbounded);
        const box = signedIn();
        await share(p, box.handle, '8000', audience.public);
        await share(p, box.handle, '9000', audience.private);
        box.down.add('tailscale funnel --https 443 off');
        box.down.add('tailscale serve --https 9000 off');
        await failure(p.unshare(background(), box.handle, { port: '8000' }));
        await failure(p.unshare(background(), box.handle, { port: '9000' }));

        // When - 9000 is shared again to the tailnet, and 3000 to the internet
        const taken = await failure(share(p, box.handle, '9000', audience.private));
        const answered = shared(await share(p, box.handle, '3000', audience.public));

        // Then - the stale 9000 is refused, and the public share takes 8443 rather than the stale 443
        expect(taken).toBe('ports.taken: box: 9000');
        expect(answered).toStrictEqual(['3000 public https://box.tail0.ts.net:8443/']);
    });

    test('testAShareMovedWhileItsOldEntryCannotBeTakenBackStaysAsItWas', async () => {
        // Given - a Mac that shares 3000 to the tailnet, whose take-back fails
        const p = new Ports(unbounded);
        const box = signedIn();
        await share(p, box.handle, '3000', audience.private);
        box.down.add('tailscale serve --https 3000 off');

        // When - the share is moved to the internet
        const refused = await failure(share(p, box.handle, '3000', audience.public));
        const served = await tailnet(box.machine);
        const listed = shared(await p.list(background(), box.handle, { all: '' }));

        // Then - nothing changed, and the call says so
        expect(refused).toBe('ports.still-shared: box: 3000, still reached by private');
        expect(served).toStrictEqual(['3000 http://127.0.0.1:3000']);
        expect(listed).toStrictEqual(['3000 private https://box.tail0.ts.net:3000/']);
    });

    test('testAnEntryOfSomeoneElseIsNeverTakenBackNorTaken', async () => {
        // Given - a Mac whose tailnet funnels 443 and 8443 for someone else
        const p = new Ports(unbounded);
        const box = signedIn({
            443: { funnel: true, port: 9999 },
            8443: { funnel: true, port: 9998 },
        });

        // When - two public shares, an unshare, a beat, then an entry of someone else in a private share's place
        const first = shared(await share(p, box.handle, '3000', audience.public));
        const fourth = await failure(share(p, box.handle, '4000', audience.public));
        await p.unshare(background(), box.handle, { port: '3000' });
        const afterUnshare = await tailnet(box.machine);
        await p.tick(background(), box.handle, new Date(0));
        const afterBeat = await tailnet(box.machine);
        await share(p, box.handle, '5000', audience.private);
        await box.machine.run(background(), 'tailscale', 'serve', '--https', '5000', 'off');
        const other = ['tailscale', 'serve', '--bg', '--https', '5000', 'http://127.0.0.1:5001'];
        await box.machine.run(background(), ...other);
        await p.unshare(background(), box.handle, { port: '5000' });
        const last = await tailnet(box.machine);

        // Then - the share takes 10000, a fourth has none, and no entry of someone else is ever taken back
        expect([first, fourth]).toStrictEqual([
            ['3000 public https://box.tail0.ts.net:10000/'],
            'ports.no-funnel-port: box: 4000',
        ]);
        expect(afterUnshare).toStrictEqual([
            '443 http://127.0.0.1:9999 funnel',
            '8443 http://127.0.0.1:9998 funnel',
        ]);
        expect(afterBeat).toHaveLength(2);
        expect(last).toContain('5000 http://127.0.0.1:5001');
    });

    test('testABeatAsksNothingOfAMachineThatSharesNothingBeyondItself', async () => {
        // Given - a Mac that shares a port with itself alone
        const p = new Ports(unbounded);
        const box = signedIn();
        await share(p, box.handle, '3000', audience.local);

        // When - a beat comes
        await p.tick(background(), box.handle, new Date(0));

        // Then - nothing ran on it
        expect(box.machine.ran).toStrictEqual([]);
    });
});
