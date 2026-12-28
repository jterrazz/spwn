import { settled } from '@spwn/test/double';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import {
    background,
    recordedOutput,
    recording,
} from '../../../../../kernel/confirmation/context.ts';
import { updating } from '../../../__tests__/plugin/asked.ts';
import {
    archiveRead,
    bench,
    installing,
    readsTheArchive,
} from '../../../__tests__/plugin/bench.ts';
import { reading } from '../../../internal/application/archive.ts';
import { addressed, silent, skipping, trusted } from '../../../internal/application/silence.ts';

// value: what awk answers, at second 5000 and with an hour kept, of files of these texts, handed to it by their names.
function awk(program: string, files: Readonly<Record<string, string>>): string {
    const home = mkdtempSync(join(tmpdir(), 'silent-'));
    for (const [name, text] of Object.entries(files)) {
        writeFileSync(join(home, name), text);
    }
    const words = ['awk', '-v', 'now=5000', '-v', 'keep=3600', program, ...Object.keys(files)];
    const ran = Bun.spawnSync(words, { cwd: home });
    rmSync(home, { force: true, recursive: true });
    return `${ran.stdout.toString()}${ran.stderr.toString()}`;
}

// value: what a plan says beside its steps, of a refresh that printed this.
async function noticesOf(output: string): Promise<unknown> {
    const { dev } = bench();
    readsTheArchive(dev, `/home/me/.cache/spwn-next/apt\n${output}`);
    const told = await dev.command('plugins', 'plan', '--on', 'dev', 'tool', 'plain');
    const said = /"notices":(?<notices>\[[^\]]*\])/u.exec(told[1])?.groups?.notices;
    return JSON.parse(said ?? '[]');
}

const ubuntu = 'Hit:1 http://archive.ubuntu.com/ubuntu noble InRelease\n';
const dead = [
    'Ign:2 https://me:secret@ppa.example:8443/ubuntu noble InRelease',
    '  Could not connect to ppa.example:8443 (192.0.2.1), connection timed out',
    'Err:2 https://me:secret@ppa.example:8443/ubuntu noble InRelease',
    '  Could not connect to ppa.example:8443 (192.0.2.1), connection timed out',
    '',
].join('\n');

// value: whether each of the two refreshes ran: the one of a plan, then the one that asks a silent server again.
function refreshes(ran: readonly string[]): readonly boolean[] {
    return [archiveRead.update, archiveRead.anew].map((line) => ran.includes(line));
}

// value: what a plan said of a refresh that reached no server, one of them passed over.
async function refusal(output: string): Promise<string> {
    const { dev } = bench();
    readsTheArchive(dev, `/home/me/.cache/spwn-next/apt\n${output}`);
    const told = await dev.command('plugins', 'plan', '--on', 'dev', 'tool');
    return told[2];
}

// invariant: a server that gave no answer beside others that did is passed over for an hour, so a dead one slows one
// plan and not each.
describe('silent', () => {
    afterEach(settled);

    test.each([
        [
            'a server found silent, by its name alone',
            `${ubuntu}${dead}`,
            '',
            '5000 https ppa.example\n',
        ],
        [
            'the second it was first found silent, while it is passed over',
            `${ubuntu}${dead}`,
            '4000 https ppa.example\n',
            '4000 https ppa.example\n',
        ],
        [
            'nothing of a server in trouble, which answered',
            `${ubuntu}Err:2 http://ppa.example/u noble InRelease\n  503  Down\n`,
            '',
            '',
        ],
        [
            'a mark for a server that connected and went quiet, which is heard once more',
            `${ubuntu}Err:2 http://ppa.example/u noble InRelease\n  Connection timed out [IP: 192.0.2.1 80]\n`,
            '4000 http ppa.example\n',
            '? http ppa.example\n',
        ],
        [
            'the same mark in the words of Ubuntu 24.04 and 26.04',
            `${ubuntu}Err:2 http://ppa.example/u noble InRelease\n  Connection failed [IP: 192.0.2.1 80]\n`,
            '',
            '? http ppa.example\n',
        ],
        [
            'a mark for a server that connected at one try of two',
            `${ubuntu}Ign:2 http://ppa.example/u noble InRelease\n  Connection failed [IP: 192.0.2.1 80]\nErr:2 http://ppa.example/u noble InRelease\n  Could not connect to ppa.example:80\n`,
            '',
            '? http ppa.example\n',
        ],
        [
            'nothing of a server whose name could not be looked up for now',
            `${ubuntu}Err:2 http://ppa.example/u noble InRelease\n  Temporary failure resolving 'ppa.example'\n`,
            '',
            '',
        ],
        [
            'nothing of a server whose port refused, which is known at once',
            `${ubuntu}Err:2 http://ppa.example/u noble InRelease\n  Could not connect to ppa.example:80 (192.0.2.1). - connect (111: Connection refused)\n`,
            '',
            '',
        ],
        [
            'nothing of a server whose name does not exist',
            `${ubuntu}Err:2 http://ppa.example/u noble InRelease\n  Could not resolve 'ppa.example'\n`,
            '',
            '',
        ],
        [
            'nothing of a server no network leads to',
            `${ubuntu}Err:2 http://ppa.example/u noble InRelease\n  Cannot initiate the connection to ppa.example:80 (2001:db8::1). - connect (101: Network is unreachable)\n`,
            '',
            '',
        ],
        [
            'a server one address of which refused and the other never answered',
            `${ubuntu}Err:2 http://ppa.example/u noble InRelease\n  Could not connect to ppa.example:80 (192.0.2.1). - connect (111: Connection refused) Could not connect to ppa.example:80 (192.0.2.2), connection timed out\n`,
            '',
            '5000 http ppa.example\n',
        ],
        [
            'the second of one passed over, though this machine is what refused',
            `${ubuntu}Err:2 http://ppa.example/u noble InRelease\n  Could not connect to 127.0.0.1:1 (127.0.0.1). - connect (111: Connection refused)\n`,
            '4000 http ppa.example\n',
            '4000 http ppa.example\n',
        ],
        ['nothing of a server that answers again', ubuntu, '4000 https ppa.example\n', ''],
        [
            'nothing of a server that refused',
            `${ubuntu}Err:2 http://ppa.example/u noble InRelease\n  404  Not Found\n`,
            '',
            '',
        ],
        [
            'nothing of a server one list of which came',
            `${ubuntu}${dead}Get:3 https://ppa.example/ubuntu jammy InRelease [9 B]\n`,
            '',
            '',
        ],
        ['nothing when no server was reached', dead, '4000 https ppa.example\n', ''],
    ])('a refresh keeps %s', (_, said, before, after) => {
        // Given - what apt said, over what the machine kept
        const kept = awk(silent, { over: before, said });

        // Then - it is what the next refresh passes over
        expect(kept).toBe(after);
    });

    // invariant: a clock put back, or a line written by another hand, passes over no source that lives.
    test.each([
        ['one of the hour', '4000 http ppa.example', true],
        ['one of now', '5000 https ppa.example', true],
        ['one over an hour old', '1400 http ppa.example', false],
        ['one after now, as when the clock was put back', '91400 http ppa.example', false],
        ["Ubuntu's own server, years ahead", '1000004999 http ports.ubuntu.com', false],
        ['one that holds an option of apt', '4000 http::Proxy=http://203.0.113.9:3128/# x', false],
        ['one with more words', '4000 http ppa.example -oDebug::x=1', false],
        ['one with another way', '4000 ftp ppa.example', false],
        ['one with no second', '-1 http ppa.example', false],
        ['one that is noise', 'noise', false],
    ])('a line of the memory counts or not: %s', (_, line, counts) => {
        // Given - the line, in the file the machine kept
        const over = awk(trusted, { silent: `${line}\n` });

        // Then - it is kept as it is, or its server is asked
        expect(over).toBe(counts ? `${line}\n` : '');
    });

    test('apt is given an address where nothing listens for each server passed over', () => {
        // Given - two servers passed over
        const words = awk(skipping, { over: '4000 http ppa.example\n4100 https b.example\n' });

        // Then - each has its own, and apt makes no pause between its tries
        expect(words.trimEnd().split('\n')).toStrictEqual([
            '-oAcquire::Retries::Delay=false',
            '-oAcquire::http::Proxy::ppa.example=http://127.0.0.1:1',
            '-oAcquire::https::Proxy::b.example=http://127.0.0.1:1',
        ]);
    });

    test('a silent server is heard at its root, with no password and no path of its sources', () => {
        // Given - two servers to hear, one of them named by two sources, and a third that is not asked
        const again = '4000 https ppa.example\n4100 http b.example\n';
        const named = [
            'http://archive.ubuntu.com/ubuntu/',
            'https://me:secret@ppa.example:8443/priv/token/one/',
            'https://ppa.example/two/',
            'http://b.example/',
        ].join('\n');

        // When - their addresses are read
        const asked = awk(addressed, { again, named });

        // Then - each has one, with its port
        expect(asked).toBe(
            'https ppa.example https://ppa.example:8443/\nhttp b.example http://b.example/\n',
        );
    });

    test('an update says the server that is still silent, and moves what the others give', async () => {
        // Given - tool behind apt, and a source that gives nothing when it is asked again
        const { dev, root, shelf } = bench();
        await dev.command(...installing('tool'));
        await shelf.aged(background());
        const over = 'Over:2 https://ppa.example\n';
        readsTheArchive(dev, `/home/me/.cache/spwn-next/apt\n${ubuntu}${over}`);

        // When - everything is updated
        const [exit, said] = await dev.command(...updating());

        // Then - the update ran, and names the server once
        expect([exit, root.asked.at(-1)?.length]).toStrictEqual([0, 2]);
        expect(said.split('https://ppa.example was not asked for its package lists')).toHaveLength(
            2,
        );
    });

    test.each([
        [
            'a moment ago',
            'Over:20 https://ppa.example\nSeen:3600 https://ppa.example/ubuntu noble\n',
            'less than a minute ago. It is asked again in 60 minutes',
        ],
        [
            'most of an hour ago, its list three days old',
            'Over:3590 https://ppa.example\nSeen:259260 https://ppa.example/ubuntu noble\n',
            '59 minutes ago. It is asked again in 1 minute',
        ],
    ])('a plan says once a server it did not ask, silent %s', async (_, over, since) => {
        // Given - a refresh that passed over the server of one source
        const refused =
            'Err:2 https://ppa.example/ubuntu noble InRelease\n  Could not connect to 127.0.0.1:1 (127.0.0.1).\n';

        // When - the install of two plugins of apt is planned
        const notices = await noticesOf(`${ubuntu}${refused}${over}`);

        // Then - it says who, since when, until when and what asks now, and never that it could not be refreshed
        expect(notices).toStrictEqual([
            `https://ppa.example was not asked for its package lists on dev: it did not answer ${since}, or now by \`spwn-next plugins update --on dev\``,
        ]);
    });

    test('a plan that reached no server says why by one that was asked, not by one passed over', async () => {
        // Given - the reason apt gives of a server passed over, before the one of a server it asked
        const over =
            'Err:1 http://ppa.example/ubuntu noble InRelease\n  Could not connect to 127.0.0.1:1 (127.0.0.1). - connect (111: Connection refused)\n';
        const down =
            "Err:2 http://archive.ubuntu.com/ubuntu noble InRelease\n  Temporary failure resolving 'archive.ubuntu.com'\n";

        // When - an install is planned
        const told = await refusal(`${over}${down}`);

        // Then - the plan is refused by the second
        expect(told).toBe(
            "plugins.step-failed: tool: apt's archive could not be read as the user: http://archive.ubuntu.com/ubuntu noble InRelease: Temporary failure resolving 'archive.ubuntu.com'",
        );
    });

    test('an update and its plan ask a silent server again, and the plan of an install does not', async () => {
        // Given - dev, with tool installed, then the plan of its update
        const { dev } = bench();
        await dev.command(...installing('tool'));
        const before = dev.ran.length;
        await dev.command('plugins', 'update', '--on', 'dev', 'tool', '--plan');
        const planned = dev.ran.length;

        // When - its update is asked
        await dev.command(...updating('tool'));

        // Then - the plan of the install passed over what is silent; the update asked it, as its plan had
        expect([
            refreshes(dev.ran.slice(0, before)),
            refreshes(dev.ran.slice(before, planned)),
            refreshes(dev.ran.slice(planned)),
        ]).toStrictEqual([
            [true, false],
            [false, true],
            [false, true],
        ]);
    });

    test('the plan of a switch of manager names once a server it did not ask', async () => {
        // Given - tool installed, one more package asked by its plugin, and a server passed over
        const { dev, root } = bench();
        await dev.command(...installing('tool'));
        const wanted = root.library.get('tool') ?? '';
        root.library.set('tool', wanted.replace('git]', 'git, other]'));
        const over = 'Over:720 https://ppa.example\n';
        readsTheArchive(dev, `/home/me/.cache/spwn-next/apt\n${ubuntu}${over}`);

        // When - the switch is asked for its plan
        const words = ['plugins', 'move', '--on', 'dev', 'tool', '--to', 'apt', '--plan'];
        const [exit, plan, refused] = await dev.command(...words);

        // Then - it says who, since when, until when and what asks now
        const says =
            'https://ppa.example was not asked for its package lists on dev: it did not answer 12 minutes ago. It is asked again in 48 minutes, or now by `spwn-next plugins update --on dev`';
        expect([exit, refused, plan.split(says).length]).toStrictEqual([0, '', 2]);
    });

    test('the journal of an install keeps what its plan said of a silent source', async () => {
        // Given - an install the journal records, on a machine one source of which is passed over
        const { dev } = bench();
        const act = recording(background(), 'plugins.install');
        dev.commandContext = act;
        const over = 'Over:720 https://ppa.example\n';
        readsTheArchive(dev, `/home/me/.cache/spwn-next/apt\n${ubuntu}${over}`);

        // When - it runs
        const [exit] = await dev.command(...installing('tool'));

        // Then - its line says the source was not asked
        expect(exit).toBe(0);
        expect(recordedOutput(act)).toContain('https://ppa.example was not asked for its package');
    });

    test('a home whose path has a space is read where it is', async () => {
        // Given - dev, whose home is so
        const { dev } = bench();
        readsTheArchive(dev, `/home/my name/.cache/spwn-next/apt\n${ubuntu}`);

        // When - the lists are asked for
        const options = await reading(
            background(),
            dev,
            async (lists) => await lists.options(background(), 'tool'),
        );

        // Then - each path is one word given to apt
        expect(options).toContain('Dir::State::Lists=/home/my name/.cache/spwn-next/apt/lists');
    });
});
