import { settled } from '@spwn/test/double';

import { background } from '../../../../../kernel/confirmation/context.ts';
import { counting } from '../../../../../kernel/confirmation/counting.ts';
import { reading } from '../../../internal/application/archive.ts';
import {
    archiveRead,
    bench,
    folder,
    inArchive,
    inLists,
    installing,
    pointed,
    readsTheArchive,
    simulating,
} from '../__setup__/bench.ts';

// value: how many times a machine of the proofs asked apt-cache for one name, from the archive a plan reads or from
// its own lists.
function asks(ran: readonly string[], name: string): number {
    return ran.filter(
        (line) =>
            line === `apt-cache show --no-all-versions ${name}` ||
            line === `apt-cache ${pointed.join(' ')} show --no-all-versions ${name}`,
    ).length;
}

// value: how many times a machine of the proofs asked apt-cache for one name from its own lists.
function asksLists(ran: readonly string[], name: string): number {
    return ran.filter((line) => line === `apt-cache show --no-all-versions ${name}`).length;
}

// value: what the machine ran of a plan's read of apt's archive, and of apt itself, in their order.
function archiveRan(ran: readonly string[]): readonly string[] {
    return ran.filter((line) => line === archiveRead.update || line.startsWith('apt-get '));
}

// value: what apt prints of a source it could not reach, beside one it did.
const reachedNot =
    'Err:1 http://me:secret@ppa.example/ubuntu noble InRelease\n  Could not connect\n';
const reached = 'Hit:2 http://archive.ubuntu.com/ubuntu noble InRelease\n';
const lostList =
    'Err:3 http://archive.ubuntu.com/ubuntu noble/main Packages\n  Error writing to file - write (28: No space left on device)\n';

// value: what apt 2.8 of Ubuntu 24.04 prints of a source whose key is gone, over lists it read before: the source
// answers, is refused, and apt ends well with the old lists.
const unsigned = [
    'Hit:1 http://ports.ubuntu.com/ubuntu-ports noble InRelease',
    'Err:1 http://ports.ubuntu.com/ubuntu-ports noble InRelease',
    "  The following signatures couldn't be verified because the public key is not available: NO_PUBKEY 871920D1991BC93C",
    'Reading package lists...',
    'W: An error occurred during the signature verification. The repository is not updated and the previous index files will be used.',
    '',
].join('\n');

async function failed(asked: Promise<unknown>): Promise<string> {
    return await asked
        .then(() => '')
        .catch((error: unknown) => (error instanceof Error ? error.message : String(error)));
}

const names = ['tool', 'tool-data', 'git'];

// invariant: a plan reads apt's archive as it stands now, as the user, its lists and cache in a folder
// plans keep and refresh, and never the machine's own lists, which it neither reads nor refreshes
// nor asks root for; the carry refreshes them as root, then pins the version shown (QA-FINAL's N2, amendment 156).
describe('archive', () => {
    afterEach(settled);

    test("a plan shows the version apt's archive holds now, read as the user into a folder plans keep, never the machine's stale lists, which it leaves as they were", async () => {
        // Given - dev, whose own lists still name tool at 0.9, as the image left them, when the archive holds 1.0
        const { dev, root } = bench();
        inLists(dev, 'Package: tool\nVersion: 0.9\n', 0, 'tool');

        // When - the install of tool is planned
        const [exit, answered, said] = await dev.command('plugins', 'plan', '--on', 'dev', 'tool');

        // Then - tool at the archive's 1.0; the folder refreshed once, as the user; the lists never asked, root never asked
        expect([
            exit,
            said,
            answered.includes('"does":"install tool (1.0) with apt for tool"'),
            answered.includes('(0.9)'),
            archiveRan(dev.ran),
            names.map((name) => asksLists(dev.ran, name)),
            root.asked,
        ]).toStrictEqual([
            0,
            '',
            true,
            false,
            [archiveRead.update, simulating('tool=1.0', 'tool-data=1.0', 'git=1.0')],
            [0, 0, 0],
            [],
        ]);
    });

    test('a fresh machine whose lists are stale installs on its first try the version its plan showed: the carry refreshes the lists as root, then pins that version', async () => {
        // Given - dev, whose own lists name tool at 0.9 until root refreshes them to the archive's 1.0
        const { dev, root } = bench();
        inLists(dev, 'Package: tool\nVersion: 0.9\n', 0, 'tool');
        root.refreshing = () => {
            inLists(dev, 'Package: tool\nVersion: 1.0\n', 0, 'tool');
        };

        // When - the plan is shown, then the install carried with the digest of that plan
        const shown = await dev.command('plugins', 'plan', '--on', 'dev', 'tool');
        const digest = /"digest":"(?<digest>[^"]+)"/u.exec(shown[1])?.groups?.digest ?? '';
        const told = await dev.command(...installing('tool'), '--seen', digest);

        // Then - installed on the first try: root refreshed the lists, then installed tool at the 1.0 the plan showed
        expect([shown[0], told[0], told[2], root.asked]).toStrictEqual([
            0,
            0,
            '',
            [
                [
                    'apt-get update -qq',
                    'apt-get install -y -qq --no-remove tool=1.0',
                    'apt-get install -y -qq --no-remove tool-data=1.0',
                    'apt-get install -y -qq --no-remove git=1.0',
                ],
            ],
        ]);
    });

    test('an archive the user cannot refresh refuses the plan before anything is asked of apt, root or the record', async () => {
        // Given - dev, whose apt cannot refresh the lists its plans read
        const { dev, root } = bench();
        readsTheArchive(dev, `${folder}\nE: Could not get lock\n`, 100);

        // When - the install of tool is planned
        const told = await dev.command('plugins', 'plan', '--on', 'dev', 'tool');

        // Then - refused by the read, in apt's words, apt-cache and root never asked
        expect([
            told,
            archiveRan(dev.ran),
            names.map((name) => asks(dev.ran, name)),
            root.asked,
        ]).toStrictEqual([
            [
                1,
                '',
                `plugins.step-failed: tool: apt's archive could not be read as the user: Could not get lock`,
            ],
            [archiveRead.update],
            [0, 0, 0],
            [],
        ]);
    });

    // invariant: apt ends well on an archive it could not reach and keeps the lists it had, so what it printed decides.
    test.each([
        [
            'reaches no source',
            reachedNot,
            'http://withheld@ppa.example/ubuntu noble InRelease: Could not connect',
        ],
        [
            'does not know the key of a source that answered, beside one it took',
            `${reached}${unsigned}`,
            "http://ports.ubuntu.com/ubuntu-ports noble InRelease: The following signatures couldn't be verified because the public key is not available: NO_PUBKEY 871920D1991BC93C",
        ],
        [
            'finds the signature of a source bad',
            `${reached}Get:1 http://ppa.example/ubuntu noble InRelease [957 B]\nErr:1 http://ppa.example/ubuntu noble InRelease\n  The following signatures were invalid: BADSIG 86F6632F9EF156D3 key@x.example\n`,
            'http://ppa.example/ubuntu noble InRelease: The following signatures were invalid: BADSIG 86F6632F9EF156D3 key@x.example',
        ],
        [
            'loses a list on a full disk',
            `${reached}${lostList}`,
            'http://archive.ubuntu.com/ubuntu noble/main Packages: Error writing to file - write (28: No space left on device)',
        ],
    ])('a refresh that ends well but %s refuses the plan with why', async (_, output, why) => {
        // Given - dev, whose apt ends well and says so of its refresh
        const { dev } = bench();
        readsTheArchive(dev, `${folder}\n${output}`);

        // When - the install of tool is planned
        const [exit, , said] = await dev.command('plugins', 'plan', '--on', 'dev', 'tool');

        // Then - refused with apt's reason, no word of an address's user
        expect([exit, said]).toStrictEqual([
            1,
            `plugins.step-failed: tool: apt's archive could not be read as the user: ${why}`,
        ]);
    });

    // value: what apt ends 100 on, beside a source it took: each stops the plan with apt's own line.
    test.each([
        [
            'refused with a 4xx',
            'Err:1 http://ppa.example/ubuntu noble InRelease\n  403  Forbidden [IP: 192.0.2.1 80]\nE: Failed to fetch http://ppa.example/ubuntu/dists/noble/InRelease  403  Forbidden [IP: 192.0.2.1 80]\n',
            'http://ppa.example/ubuntu noble InRelease: 403  Forbidden [IP: 192.0.2.1 80]',
        ],
        [
            'whose Release expired, beside one in trouble',
            'Err:3 http://other.example/ubuntu noble InRelease\n  503  Service Unavailable\nGet:1 http://ppa.example/ubuntu noble InRelease [1000 B]\nE: Release file for http://ppa.example/ubuntu/dists/noble/InRelease is expired (invalid since 15min 38s). Updates for this repository will not be applied.\n',
            'Release file for http://ppa.example/ubuntu/dists/noble/InRelease is expired (invalid since 15min 38s). Updates for this repository will not be applied.',
        ],
        [
            'whose Release is dated in the future',
            'Get:1 http://ppa.example/ubuntu noble InRelease [957 B]\nE: Release file for http://ppa.example/ubuntu/dists/noble/InRelease is not valid yet (invalid for another 1d 0h 59min 10s). Updates for this repository will not be applied.\n',
            'Release file for http://ppa.example/ubuntu/dists/noble/InRelease is not valid yet (invalid for another 1d 0h 59min 10s). Updates for this repository will not be applied.',
        ],
    ])('a source %s stops the plan', async (_, output, why) => {
        // Given - dev, one of whose sources is so
        const { dev } = bench();
        readsTheArchive(dev, `${folder}\n${reached}${output}`, 100);

        // When - the install of tool is planned
        const told = await dev.command('plugins', 'plan', '--on', 'dev', 'tool');

        // Then - refused in apt's words
        expect(told[2]).toBe(
            `plugins.step-failed: tool: apt's archive could not be read as the user: ${why}`,
        );
    });

    test.each([
        ['no longer answers', reachedNot],
        [
            'is in trouble',
            'Err:1 http://ppa.example/ubuntu noble InRelease\n  503  Service Unavailable [IP: 192.0.2.1 80]\n',
        ],
    ])('a source of the owner that %s leaves the plan to the ones that do', async (_, output) => {
        // Given - dev, one of whose two sources is so
        const { dev } = bench();
        readsTheArchive(dev, `${folder}\n${output}${reached}`);

        // When - the install of tool is planned
        const [exit] = await dev.command('plugins', 'plan', '--on', 'dev', 'tool');

        // Then - it is planned
        expect(exit).toBe(0);
    });

    // value: recorded of apt on Ubuntu 24.04, whose source answered 2.0, then a signed Release two weeks older that holds
    // 1.0: apt says nothing of it, ends well and keeps the newer list.
    test('a source that answers a Release older than the one held leaves the plan on the newer list', async () => {
        // Given - dev, and what apt and apt-cache answered then
        const { dev } = bench();
        const older = 'Get:1 http://ppa.example/ubuntu noble InRelease [957 B]\n';
        readsTheArchive(dev, `${folder}\n${older}${reached}`);
        inArchive(dev, 'Package: tool\nVersion: 2.0\n', 0, 'tool');

        // When - the install of tool is planned
        const [exit, answer] = await dev.command('plugins', 'plan', '--on', 'dev', 'tool');

        // Then - it is planned at the newer version, and nothing is said of the source
        expect([
            exit,
            answer.includes('install tool (2.0)'),
            answer.includes('notices'),
        ]).toStrictEqual([0, true, false]);
    });

    test.each([
        ['an hour', 3600, []],
        [
            'three days',
            3 * 86_400 + 60,
            [
                'the package list of http://withheld@ppa.example/ubuntu noble on dev is 3 days old: it could not be refreshed',
            ],
        ],
    ])(
        'a source that did not answer, read %s ago, is dated by the plan once its list is over a day old',
        async (_, ago, notices) => {
            // Given - dev, whose silent source last answered then, and whose other answers now
            const { dev } = bench();
            const seen = `Seen:${String(ago)} http://me:secret@ppa.example/ubuntu noble\nSeen:0 http://archive.ubuntu.com/ubuntu noble\n`;
            readsTheArchive(dev, `${folder}\n${reachedNot}${reached}${seen}`);

            // When - the install of two plugins of apt is planned
            const [exit, answer] = await dev.command(
                'plugins',
                'plan',
                '--on',
                'dev',
                'tool',
                'plain',
            );

            // Then - planned, and said in one line at most, with no word of the address's user
            const said = /"notices":(?<notices>\[[^\]]*\])/u.exec(answer)?.groups?.notices ?? '[]';
            expect([exit, JSON.parse(said)]).toStrictEqual([0, notices]);
        },
    );

    test.each([
        [137, 'apt was killed before it ended'],
        [124, 'it had not ended after 30 minutes, and was stopped'],
    ])('a refresh that ends %d says how it was ended', async (exit, why) => {
        // Given - dev, whose refresh was ended by another
        const { dev } = bench();
        readsTheArchive(dev, `${folder}\n${reached}`, exit);

        // When - the install of tool is planned
        const told = await dev.command('plugins', 'plan', '--on', 'dev', 'tool');

        // Then - refused by what ended it
        expect(told[2]).toBe(
            `plugins.step-failed: tool: apt's archive could not be read as the user: ${why}`,
        );
    });

    test.each([
        ['dlstatus:25:36.5000:Retrieving file 25 of 36 (21s remaining)', 'dev, 36 % so far'],
        ['', 'dev, waiting for a package server to answer'],
        ['dlstatus:0:0:Running', 'dev, waiting for a package server to answer'],
    ])(
        'a read that must answer in time says the lists are still coming, and how far',
        async (progress, subject) => {
            // Given - dev, whose refresh goes on past the wait
            const { dev } = bench();
            readsTheArchive(dev, `${folder}\n${progress}\n`, 75);
            const [context, , unfinished] = counting(background());

            // When - a plan asks for the lists
            const refused = await failed(
                reading(context, dev, async (lists) => await lists.options(context, 'tool')),
            );

            // Then - it ends with a code of its own, by the machine, and so does the call whatever wraps it
            expect(refused).toBe(`plugins.list-downloading: ${subject}`);
            expect(String(unfinished())).toContain('plugins.list-downloading');
        },
    );

    test('an act waits for the lists, on the one refresh, and never ends with their code', async () => {
        // Given - dev, whose refresh goes on past the first wait and ends within the second
        const { dev } = bench();
        const answers = [
            { exit: 75, output: `${folder}\n` },
            { exit: 0, output: archiveRead.current },
        ];
        const slow = new Proxy(dev, {
            get: (of, name): unknown =>
                name === 'run'
                    ? async () => await Promise.resolve(answers.shift())
                    : Reflect.get(of, name, of),
        });

        // When - an act asks for the lists
        const options = await reading(
            background(),
            slow,
            async (lists) => await lists.options(background(), 'tool'),
        );

        // Then - it asked twice, and reads the folder kept
        expect([options, answers.length]).toStrictEqual([[...pointed], 0]);
    });

    test('a plan that asks apt for nothing reads no archive', async () => {
        // Given - dev, and a plugin that installs by a script of its own
        const { dev } = bench();

        // When - its install is planned
        const [exit] = await dev.command('plugins', 'plan', '--on', 'dev', 'script');

        // Then - nothing of apt ran
        expect([exit, archiveRan(dev.ran)]).toStrictEqual([0, []]);
    });
});
