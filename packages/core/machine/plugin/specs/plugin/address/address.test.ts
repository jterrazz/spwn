import { settled } from '@spwn/test/double';

import { Witness, witnessed } from '../../../../../engine/host/told.ts';
import { machineOf } from '../../../../../extension/__tests__/support/machine.ts';
import { withDocuments } from '../../../../../extension/filed.ts';
import { given } from '../../../../../kernel/confirmation/confirmation.ts';
import {
    background,
    recordedOutput,
    recording,
} from '../../../../../kernel/confirmation/context.ts';
import { digestOf, planning } from '../../../__tests__/plugin/asked.ts';
import {
    address,
    bench,
    fetchedPlugin,
    fetchOf,
    folder,
    installing,
    readsTheArchive,
    updating,
} from '../../../__tests__/plugin/bench.ts';
import type { Bench } from '../../../__tests__/plugin/bench.ts';
import { inWorld, planOf } from '../../../__tests__/plugin/store.ts';
import { blank } from '../../../internal/application/blank.ts';
import { repeated } from '../../../internal/application/repeating.ts';
import { digestOf as stepsDigest } from '../../../internal/application/seen.ts';
import { packaged } from '../../../internal/domain/providers/package.ts';
import { unreachedServers } from '../../../internal/domain/served.ts';
import { refreshes } from '../../../internal/domain/steps.ts';

const context = background();

// value: a secret of no shape the screen knows, so only what hides a whole part of an address hides it.
const planted = ['orchid', 'lantern', 'velvet'].join('-');
const whole = `${address}?k=${planted}#${planted}`;
const shown = `${address}?withheld#withheld`;
const body = 'echo installed\n';

const fetchedFrom = (from: string): string => fetchedPlugin.replace(address, () => from);

// value: dev with a plugin whose script is at the whole address, which serves a body that prints what is given.
function serving(printed: string, exit = 0): Bench {
    const benched = bench();
    benched.root.library.set('fetched', fetchedFrom(whole));
    benched.dev.answer(body, 0, ...fetchOf(whole)).answer(printed, exit, '/bin/sh', '-c', body);
    return benched;
}

// value: a package of macOS at an address, by a plugin of the Library.
const boxed = (from: string): string =>
    `kind: plugin\nsummary: 'An app.'\napp:\n    installed-if: { path: /Applications/App.app }\n    install:\n        pkg:\n            url: '${from}'\n`;

// value: an address no plugin may name, with a password and a query.
const refused = `https://me:${planted}@get.example/x?k=${planted}`;
const refusedAt =
    '"https://withheld@get.example/x?withheld" (what stands before the @ is a user part, not the host: the host is get.example)';

describe('address', () => {
    afterEach(settled);

    test('no answer of an install, no list, no update and no record holds a hidden part of the address, and the fetch is handed it whole', async () => {
        // Given - a script that prints its own address and its secret
        const { dev, shelf } = serving(`from ${whole}: ${planted}\n`);

        // When - it is planned, installed, listed, shown, and updated
        const plan = await dev.command(...planning('fetched'));
        const answers = [
            plan,
            await dev.command(...installing('fetched')),
            await dev.command('plugins', 'list', '--on', 'dev'),
            await dev.command('plugins', 'show', '--on', 'dev', 'fetched'),
            await dev.command(...updating('fetched')),
        ];
        const held = await shelf.rows(context);
        const rows = [...held.values()];

        // Then - each ended well and says the address without what it hides
        expect(answers.map(([exit]) => exit)).toStrictEqual([0, 0, 0, 0, 0]);
        expect(JSON.stringify([answers, rows])).not.toContain(planted);
        expect(plan[1]).toContain(`fetched from ${shown} as the install runs`);
        expect(rows.some((row) => row.includes(shown))).toBe(true);
        expect(dev.ran).toContain(fetchOf(whole).join(' '));
    });

    test('a script that fails and repeats its address tells neither the answer nor the journal what it hides', async () => {
        // Given - a script that says its address and its secret on its errors
        const { dev, part } = serving('');
        const { run } = dev;
        Object.defineProperty(dev, 'run', {
            value: async (...words: Parameters<typeof run>) =>
                words.at(-1) === body
                    ? { errors: `tool: ${whole} refused ${planted}\n`, exit: 3, output: '' }
                    : await run(...words),
        });
        const journal = recording(given(context), 'plugins.install');
        const key = part.keys?.find((one) => one.name === 'plugins');

        // When - the key of a file is carried, and the plugin is installed by its name
        const plan = await key?.prepare?.(
            withDocuments(journal, new Map(), new Map()),
            dev,
            '["fetched"]',
            [],
        );
        const carried = await plan?.carry?.(journal, async () => {
            throw new Error('no admin step');
        });
        const told = await dev.command(...installing('fetched'));

        // Then - the sentence of the tool is there, its secret is not
        const said = `tool: ${shown} refused withheld`;
        expect(recordedOutput(journal)).toBe(said);
        expect(carried?.[1]?.message.endsWith(`exit 3: ${said}`)).toBe(true);
        expect(told[2].endsWith(`exit 3: ${said}`)).toBe(true);
        expect(JSON.stringify([carried?.[0], told])).not.toContain(planted);
    });

    test('an update whose script fails repeats no more of it', async () => {
        // Given - the script installed, which then fails and says its address
        const { dev } = serving('');
        await dev.command(...installing('fetched'));
        const { run } = dev;
        Object.defineProperty(dev, 'run', {
            value: async (...words: Parameters<typeof run>) =>
                words.at(-1) === body
                    ? { errors: `tool: ${whole} refused ${planted}\n`, exit: 3, output: '' }
                    : await run(...words),
        });

        // When - it is updated
        const told = await dev.command(...updating('fetched'));

        // Then - its sentence is told without what it hides
        expect(told[2].endsWith(`exit 3: tool: ${shown} refused withheld`)).toBe(true);
    });

    test('what apt prints of its lists is repeated without what their addresses hide', () => {
        // Given - the step that refreshes the lists, and what it prints of one
        const act = {
            fetched: false,
            plugin: 'tool',
            refreshes: true,
            step: refreshes(true),
        } as const;
        const said = `Err:1 https://me:${planted}@ppa.example/u?k=${planted} noble InRelease`;

        // Then - both streams name the list by its place
        const place = 'Err:1 https://withheld@ppa.example/u?withheld noble InRelease';
        expect(repeated(act, { errors: said, exit: 1, output: said })).toStrictEqual({
            errors: place,
            exit: 1,
            output: place,
        });
    });

    test('a preview lists the address of a package without what it hides', async () => {
        // Given - a Mac, and a plugin whose package is at an address with a secret
        const from = `https://get.example/app.pkg?k=${planted}`;
        const mac = inWorld('macos', {
            beside: new Map([['@fleet/app', boxed(from)]]),
            store: false,
        });
        const witness = new Witness();
        const key = mac.part.keys?.find((one) => one.name === 'plugins');

        // When - it is planned before a witness, as a preview is
        await key?.prepare?.(
            withDocuments(witnessed(context, witness), new Map(), new Map()),
            mac,
            '["@fleet/app"]',
            [],
        );

        // Then - the address it fetches is its place
        expect(witness.plugins().map((one) => one.fetches)).toStrictEqual([
            ['https://get.example/app.pkg?withheld'],
        ]);
    });

    test('a machine not made yet names a command it could not answer without what its address hides', async () => {
        // Given - a guest that does not exist
        const guest = blank({
            arch: '',
            distro: 'ubuntu',
            like: ['debian'],
            role: 'guest',
            system: 'linux',
            version: '24.04',
        });

        // When - it is asked a command it has no answer of
        await guest.machine.run(context, 'fetch', whole).catch(() => undefined);

        // Then - the question it leaves shows the address alone
        expect(guest.unanswered().map((one) => one.says)).toStrictEqual([
            `what the command fetch ${shown} answers`,
        ]);
    });

    test('a server no plugin file could name is refused in the same words', () => {
        // Given - a server at an address with a password and a query
        const [said = ''] = unreachedServers([{ name: 'hub', url: refused }]);

        // Then - the sentence says where alone
        expect(said).toContain(refusedAt);
        expect(said).not.toContain(planted);
    });

    test.each([3, 22, 28, 56, 63])(
        'a fetch that ends %i names the address without what it hides',
        async (exit) => {
            // Given - an address curl gives up on
            const { dev } = serving('');
            dev.answer('', exit, ...fetchOf(whole));

            // When - it is planned
            const told = await dev.command(...planning('fetched'));

            // Then - the refusal names it as it is shown
            expect(told[0]).not.toBe(0);
            expect([told[2].includes(shown), told[2].includes(planted)]).toStrictEqual([
                true,
                false,
            ]);
        },
    );

    test('a body too large is refused in words that hide the same parts', async () => {
        // Given - an address that serves one byte past the limit
        const { dev } = serving('');
        dev.answer('#'.repeat(128 * 1024 + 1), 0, ...fetchOf(whole));

        // When - it is planned
        const told = await dev.command(...planning('fetched'));

        // Then - refused, and the secret is not said
        expect([told[0], told[2].includes(shown), told[2].includes(planted)]).toStrictEqual([
            2,
            true,
            false,
        ]);
    });

    test.each([
        ['a script', fetchedFrom(refused)],
        ['a package', boxed(refused)],
        [
            'a server',
            "kind: plugin\nsummary: 'A server.'\nmcp:\n    from: hub.json\napp:\n    install:\n        apt: [tool]\n",
        ],
    ])('%s at an address that is refused is named without what it hides', async (_, manifest) => {
        // Given - a plugin at an address with a password and a query
        const { dev, root } = bench();
        root.library.set('odd', manifest);
        root.files.set(
            'odd/hub.json',
            JSON.stringify({ mcpServers: { hub: { type: 'http', url: refused } } }),
        );

        // When - it is planned
        const told = await dev.command(...planning('odd'));

        // Then - the refusal says where, never the secret
        expect(told[0]).toBe(2);
        expect(told[2]).toContain(refusedAt);
        expect(told[2]).not.toContain(planted);
    });

    test('a hidden part that changed is another plan, though it reads the same', async () => {
        // Given - the plan of a script, and of a package
        const { dev, root } = serving('');
        const before = await dev.command(...planning('fetched'));
        const packages = [whole, `${address}?k=other`].map((url) =>
            stepsDigest(machineOf(), [{ plugin: 'app', step: packaged('app', { url }) }]),
        );

        // When - the secret alone changes
        const other = `${address}?k=other#other`;
        root.library.set('fetched', fetchedFrom(other));
        dev.answer(body, 0, ...fetchOf(other));
        const after = await dev.command(...planning('fetched'));

        // Then - both show the same address, and no digest stands for the two
        expect([before, after].map(([, plan]) => plan.includes(shown))).toStrictEqual([true, true]);
        expect(digestOf(after)).not.toBe(digestOf(before));
        expect(new Set(packages).size).toBe(2);
    });

    test('an installed script whose hidden part changed is a change of its plugin', async () => {
        // Given - the script installed, then its secret changed
        const { dev, root } = serving('');
        await dev.command(...installing('fetched'));
        root.library.set('fetched', fetchedFrom(`${address}?k=other`));

        // When - it is updated
        const told = await dev.command(...updating('fetched'));

        // Then - it is refused as changed
        expect(told[2].startsWith('plugins.source-changed: fetched')).toBe(true);
    });

    test('a record an older engine wrote with the whole address is listed without it', async () => {
        // Given - the row as it was written
        const { dev, shelf } = serving('');
        await dev.command(...installing('fetched'));
        const [[key, row] = ['', '']] = [...(await shelf.rows(context))];
        shelf.lay(
            key,
            row.replace(shown, () => whole),
        );

        // When - it is listed and shown
        const told = [
            await dev.command('plugins', 'list', '--on', 'dev'),
            await dev.command('plugins', 'show', '--on', 'dev', 'fetched'),
        ];

        // Then - the address is there as it is shown
        expect(told.map(([, said]) => said.includes(`"names":["${shown}"]`))).toStrictEqual([
            true,
            true,
        ]);
        expect(JSON.stringify(told)).not.toContain(planted);
    });

    test('an update rewrites the record an older engine wrote with the whole address', async () => {
        // Given - the row as it was written
        const { dev, shelf } = serving('');
        await dev.command(...installing('fetched'));
        const [[key, row] = ['', '']] = [...(await shelf.rows(context))];
        shelf.lay(
            key,
            row.replace(shown, () => whole),
        );

        // When - it is updated
        const [exit] = await dev.command(...updating('fetched'));

        // Then - the row is the one this engine writes, and holds the secret no more
        expect(exit).toBe(0);
        expect([...(await shelf.rows(context))]).toStrictEqual([[key, row]]);
    });

    test('a package of macOS that is not served says its address without what it hides', async () => {
        // Given - a Mac whose network does not serve the package
        const from = `https://get.example/app.pkg?k=${planted}`;
        const mac = inWorld('macos', {
            beside: new Map([['@fleet/app', boxed(from)]]),
            store: false,
        });

        // When - it is planned, then installed
        const plan = await planOf(mac, '@fleet/app');
        const told = await mac.command(...installing('@fleet/app'));

        // Then - planned and failed, the step handed the whole address, the secret in neither answer
        expect([plan[0], told[0] === 0]).toStrictEqual([0, false]);
        expect(
            mac.ran.some((line) =>
                line.endsWith(` sh https://get.example/app.pkg?withheld < url = "${from}"`),
            ),
        ).toBe(true);
        expect(JSON.stringify([plan, told])).not.toContain(planted);
        expect(plan[1]).toContain('https://get.example/app.pkg?withheld');
    });

    test('the address of a package list that is old or refused hides its user and its query', async () => {
        // Given - a source with both, silent beside one that answers, then alone
        const list = `https://me:${planted}@ppa.example/ubuntu?k=${planted} noble`;
        const lost = `Err:1 ${list} InRelease\n  Could not connect to ppa.example:443\n`;
        const old = `Seen:${String(3 * 86_400 + 60)} ${list}\n`;
        const { dev } = bench();
        readsTheArchive(
            dev,
            `${folder}\n${lost}Hit:2 http://archive.ubuntu.com/ubuntu noble InRelease\n${old}`,
        );

        // When - an install is planned over each
        const dated = await dev.command(...planning('tool'));
        readsTheArchive(dev, `${folder}\n${lost}`);
        const none = await dev.command(...planning('tool'));

        // Then - each names the list by its host and path
        const named = 'https://withheld@ppa.example/ubuntu?withheld noble';
        expect(dated[1]).toContain(`the package list of ${named} on dev is 3 days old`);
        expect(none[2]).toContain(named);
        expect(JSON.stringify([dated, none])).not.toContain(planted);
    });
});
