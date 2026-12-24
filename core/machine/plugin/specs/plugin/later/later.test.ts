import { settled } from '@spwn/test/double';

import { withDocuments } from '../../../../../extension/filed.ts';
import type { Prepared } from '../../../../../extension/key.ts';
import { given } from '../../../../../kernel/confirmation/confirmation.ts';
import { background } from '../../../../../kernel/confirmation/context.ts';
import { recordOf } from '../__setup__/bench.ts';
import { inWorld, planOf, ubuntu } from '../__setup__/store.ts';
import { brewInstaller, bunPlaced, served } from '../__setup__/world.adapter.ts';
import type { World } from '../__setup__/world.adapter.ts';

const context = background();

// value: a plugin of the proofs that installs Homebrew on a Mac by its installer, and a formula that needs it.
const brewer = `kind: plugin\nsummary: 'Homebrew.'\napp:\n    install:\n        script:\n            - os: macos\n              url: ${brewInstaller}\n              installed-if: { path: /opt/homebrew/bin/brew }\nmanager:\n    keys: [brew, cask]\n`;
const formula = "kind: plugin\nsummary: 'A formula.'\napp:\n    install:\n        brew: tool\n";

// value: a plugin of the proofs that says it installs apt, and a plugin by apt that requires it.
const apter =
    "kind: plugin\nsummary: 'Apt.'\napp:\n    install:\n        script:\n            - run: install-apt\n              installed-if: { path: /usr/bin/apt-get }\nmanager:\n    keys: [apt]\n";
const plain =
    "kind: plugin\nsummary: 'Plain.'\nrequires: ['@fleet/apter']\napp:\n    install:\n        apt: [plain]\n";

// value: the plugin of the store that installs by Bun on Linux, the step its plan names before Bun is on the
// machine, and the one that links Bun itself, last of a plan that brings it.
const browser = '@spwn/agent-browser';
const later =
    'install agent-browser with bun for @spwn/agent-browser, checked once Bun is installed';
const linked = 'link bun in ~/.local/bin for @spwn/bun, where a shell finds it';

// value: what Bun's registry answers of agent-browser when it holds no package of that very name: another package.
const another = '{"name":"agent-browser-cli","version":"2.0.0"}\n';

// value: the refusal of a name Bun's registry does not hold exactly, in the words a plan refuses it with.
const refusal =
    'plugins.no-such-package: @spwn/agent-browser: Bun holds no package named exactly "agent-browser"';

function doesOf(answered: string): readonly string[] {
    return [...answered.matchAll(/"does":"(?<does>[^"]*)"/gu)].map((one) => one.groups?.does ?? '');
}

function digestOf(answered: string): string {
    return /"digest":"(?<digest>[^"]*)"/u.exec(answered)?.groups?.digest ?? '';
}

// value: the read, as the user, of the paths the store's scripts create, Bun's among them, which no record holds yet.
const probed = 'whether .bun/bin/bun is there';

// value: what the machine ran of Bun, of its installer and of the fetch of a script, in order, without the one read of
// the account's own shell nor the looks at the links of its commands, which `links` and `bunlinks` prove.
function bunRan(world: Pick<World, 'ran'>, from = 0): readonly string[] {
    return world.ran
        .slice(from)
        .filter((line) => !/bin\/dscl|echo "missing \$p"| bun-link$| google-chrome /u.test(line))
        .filter(
            (line) =>
                line.startsWith('bun ') ||
                line.startsWith('curl ') ||
                line.startsWith('/bin/sh -c') ||
                line.startsWith('/bin/bash -c'),
        )
        .map((line) => {
            const read = line.includes('==lock==') ? 'its packages' : 'the commands there';
            return line.endsWith(bunPlaced) || !line.includes('bun pm ls -g')
                ? line.replace(/^.* home \.bun\/bin\/bun.*$/su, probed)
                : read;
        });
}

// value: the packages Bun installed on the machine, each at the version it was asked for.
function globals(world: World): readonly string[] {
    return [...world.held].filter((one) => one.startsWith('bun:'));
}

function installOf(digest: string, named = browser): readonly string[] {
    return ['plugins', 'install', '--on', 'dev', named, '--seen', digest, '--confirm', named];
}

// value: the machine given, once the store's `@spwn/bun` alone was planned and installed on it.
async function withBun(world: World): Promise<void> {
    const bun = '@spwn/bun';
    const [, planned] = await planOf(world, bun);
    await world.command(...installOf(digestOf(planned), bun));
}

// value: the key `plugins` of a Machinefile, prepared for the plugins wanted on the machine and carried out as a
// Machinefile carries it, at an apply or at night alike, with no admin step: what ran, and the failure that stopped it.
async function keyed(
    world: ReturnType<typeof inWorld>,
    wanted: readonly string[],
): Promise<readonly [Prepared, Awaited<ReturnType<NonNullable<Prepared['carry']>>>]> {
    const key = (world.part.keys ?? []).find((one) => one.name === 'plugins');
    if (key?.prepare === undefined) {
        throw new Error('the brick gives no key `plugins` that carries out its own steps');
    }
    const prepared = await key.prepare(
        withDocuments(context, new Map(), new Map()),
        world,
        JSON.stringify(wanted),
        [],
    );
    const carried =
        (await prepared.carry?.(given(context), async () => {
            await Promise.resolve();
            throw new Error('no admin step was planned');
        })) ?? ([[], undefined] as const);
    return [prepared, carried];
}

describe('later', () => {
    afterEach(settled);

    // invariant: a step whose manager an earlier step of the same plan installs is not asked of that manager at plan
    // time, which the machine cannot answer yet: the plan names it as checked once the manager is installed (plan
    // amendment 199, EXACT-LATER).
    test('a plugin by Bun plans on a fresh Ubuntu with no Bun: its exact name is checked once Bun is installed', async () => {
        // Given - a fresh Ubuntu of the world, which holds no Bun
        const dev = ubuntu();

        // When - agent-browser is planned on it
        const [exit, answered, refused] = await planOf(dev, browser);

        // Then - Bun's installer first, then agent-browser checked once Bun is installed; Bun was only looked for
        expect([exit, refused]).toStrictEqual([0, '']);
        const does = doesOf(answered);
        expect(does.slice(-2)).toStrictEqual([later, linked]);
        expect(does.slice(0, -2).every((one) => one.includes('@spwn/bun'))).toBe(true);
        expect(bunRan(dev)).toStrictEqual(['bun --version', probed]);
    });

    // invariant: the apply installs the manager first, then asks it for the exact name just before the step, and the step
    // installs the package at the version the manager answered then; the digest of the plan binds the steps shown.
    test('the apply installs Bun, then asks it for the exact name, then installs agent-browser at the version it answered', async () => {
        // Given - the plan of agent-browser on a fresh Ubuntu, and its digest
        const dev = ubuntu();
        const [, planned] = await planOf(dev, browser);
        const ran = dev.ran.length;

        // When - it is installed under that digest, on the owner's word
        const [exit, answered, refused] = await dev.command(...installOf(digestOf(planned)));

        // Then - Bun was placed by the store's script, which fetches its maker's, asked for agent-browser, which it installed at 1.0.0
        expect([exit, refused]).toStrictEqual([0, '']);
        expect(bunRan(dev, ran)).toStrictEqual([
            'bun --version',
            probed,
            bunPlaced,
            'bun pm view agent-browser --json',
            'its packages',
            'bun pm view agent-browser@1.0.0 --json',
            'bun add -g agent-browser@1.0.0',
            'its packages',
        ]);
        expect(doesOf(answered).slice(-2)).toStrictEqual([
            'install agent-browser (1.0.0) with bun for @spwn/agent-browser',
            linked,
        ]);
    });

    // invariant: a name the manager does not hold exactly, once it is installed, stops the apply just before that step,
    // with the words and the mode a plan refuses it with: nothing of that step runs, what ran before is kept.
    test('a name Bun does not hold exactly stops the apply before its step, Bun installed and its record kept', async () => {
        // Given - a fresh Ubuntu whose Bun, once installed, answers another package for agent-browser, and its plan
        const dev = ubuntu();
        dev.registry.set('agent-browser', another);
        const [planExit, planned] = await planOf(dev, browser);
        const ran = dev.ran.length;

        // When - it is installed under the plan's digest
        const told = await dev.command(...installOf(digestOf(planned)));

        // Then - the plan answered, the apply is refused by name once Bun is installed, and agent-browser never installed
        expect([planExit, told]).toStrictEqual([0, [2, '', refusal]]);
        expect(bunRan(dev, ran)).toStrictEqual([
            'bun --version',
            probed,
            bunPlaced,
            'bun pm view agent-browser --json',
            'its packages',
        ]);
        expect([dev.held.has('bun'), globals(dev)]).toStrictEqual([true, []]);
        const record = await recordOf(dev.shelf, context, '@spwn/bun');
        expect([record?.way, record?.begun]).toStrictEqual(['script', undefined]);
    });

    // invariant: a manager the machine holds and the plan does not install is asked at plan time, as before: the plan
    // names the package at the version it answers, and a name it does not hold exactly refuses the plan.
    test('with Bun installed before, agent-browser is asked of Bun at plan time, and a name it does not hold refuses the plan', async () => {
        // Given - a fresh Ubuntu on which Bun alone was installed
        const dev = ubuntu();
        await withBun(dev);
        const ran = dev.ran.length;

        // When - it is planned again, then planned while Bun's registry answers another package
        const [exit, answered] = await planOf(dev, browser);
        const between = dev.ran.length;
        dev.registry.set('agent-browser', another);
        const told = await planOf(dev, browser);

        // Then - Bun was asked at plan time, its step names the version, and the second plan is refused
        expect(exit).toBe(0);
        expect(doesOf(answered)).toStrictEqual([
            'install agent-browser (1.0.0) with bun for @spwn/agent-browser',
        ]);
        expect(dev.ran.slice(ran, between)).toContain('bun pm view agent-browser --json');
        expect(told).toStrictEqual([2, '', refusal]);
    });

    // invariant: a plugin by Bun keeps no record, so what Bun holds is read from Bun itself, as the user: once Bun's
    // global packages list that very name, the plugin plans nothing, and the machine matches what wants it (plan
    // amendment 204 (c), MF day M1); only a successful list can show it absent.
    test('once agent-browser is installed, Bun lists it among its global packages and a plan of it holds no step (plan amendment 204)', async () => {
        // Given - a fresh Ubuntu on which agent-browser, and so Bun, was installed
        const dev = ubuntu();
        const [, first] = await planOf(dev, browser);
        await dev.command(...installOf(digestOf(first)));
        const ran = dev.ran.length;

        // When - it is planned again, then planned once Bun's list no longer holds it
        const [exit, answered, refused] = await planOf(dev, browser);
        const between = dev.ran.length;
        dev.held.delete('bun:agent-browser@1.0.0');
        const [, again] = await planOf(dev, browser);

        // Then - Bun's list was read, nothing is planned while it holds agent-browser, its install once it does not
        expect([exit, refused, doesOf(answered)]).toStrictEqual([0, '', []]);
        expect(bunRan({ ran: dev.ran.slice(0, between) }, ran)).toContain('its packages');
        expect(doesOf(again)).toStrictEqual([
            'install agent-browser (1.0.0) with bun for @spwn/agent-browser',
        ]);
    });

    test('a failed global listing cannot authorize another install', async () => {
        // Given - the tool is installed but Bun cannot list it
        const dev = ubuntu();
        await withBun(dev);
        dev.held.add('bun:agent-browser@1.0.0');
        dev.listExit = 1;

        // Then - the plan reports the failed read
        const [exit, , error] = await planOf(dev, browser);
        expect(exit).not.toBe(0);
        expect(error).toContain('cannot read package inventory');
    });

    // invariant: a package of another name, one whose name only begins or ends as the asked one, or a list Bun could
    // not read is never taken for the package asked (plan amendment 204 (c)).
    test.each([
        ['another package', 'bun:agent-browser-cli@2.0.0', 0],
        ['a scoped package of the same last name', 'bun:@vercel/agent-browser@1.0.0', 0],
    ])('a plugin by Bun is planned when Bun lists %s', async (_what, listed, exit) => {
        // Given - a fresh Ubuntu with Bun, whose global list holds the package given, read with the exit given
        const dev = ubuntu();
        await withBun(dev);
        dev.held.add(listed);
        dev.listExit = exit;

        // When - agent-browser is planned
        const [planExit, answered] = await planOf(dev, browser);

        // Then - its install is planned
        expect([planExit, doesOf(answered)]).toStrictEqual([
            0,
            ['install agent-browser (1.0.0) with bun for @spwn/agent-browser'],
        ]);
    });

    // invariant: a Machinefile's key carries the same plan, at an apply and at night alike: the check runs just before
    // the step, and a refusal stops the carry there, saying what ran.
    test('the key of a Machinefile checks the exact name just before the step, and a refusal says what ran', async () => {
        // Given - two fresh Ubuntus, the second one's Bun answering another package for agent-browser
        const dev = ubuntu();
        const odd = ubuntu();
        odd.registry.set('agent-browser', another);

        // When - the key `plugins` of a file naming agent-browser is prepared and carried on each
        const [prepared, [done, failed]] = await keyed(dev, [browser]);
        const [, [oddDone, oddFailed]] = await keyed(odd, [browser]);

        // Then - the plan named the step as checked later; the first carried it at 1.0.0, the second stopped before it
        expect(prepared.steps.map((step) => step.does()).slice(-2)).toStrictEqual([later, linked]);
        expect([failed, done.at(-2)?.does]).toStrictEqual([
            undefined,
            'install agent-browser (1.0.0) with bun for @spwn/agent-browser',
        ]);
        expect([oddFailed?.message, oddDone.length]).toStrictEqual([refusal, done.length - 2]);
        expect([globals(dev), globals(odd)]).toStrictEqual([['bun:agent-browser@1.0.0'], []]);
    });

    // invariant: Homebrew installed by an earlier step of the same plan is asked for a formula only once it is installed,
    // just before the formula's step, and the formula's record holds the version it answered then, once the step ran.
    test('a formula plans on a Mac with no Homebrew, which the plan installs: its name is asked of Homebrew just before its step', async () => {
        // Given - a Mac with no Homebrew, whose Library holds a plugin that installs it and a formula that needs it
        const mac = inWorld('bare macos', {
            beside: new Map([
                ['@fleet/brewer', brewer],
                ['@fleet/tool', formula],
            ]),
            store: false,
        });

        // When - the formula is planned, then installed under the plan's digest
        const [planExit, planned, planRefused] = await planOf(mac, '@fleet/tool');
        const ran = mac.ran.length;
        const named = '@fleet/tool';
        const [exit, answered, refused] = await mac.command(
            'plugins',
            'install',
            '--on',
            'dev',
            named,
            '--seen',
            digestOf(planned),
            '--confirm',
            named,
        );

        // Then - the plan named the step as checked once Homebrew is installed; the carry asked Homebrew just before it
        expect([planExit, planRefused, doesOf(planned).at(-1)]).toStrictEqual([
            0,
            '',
            'install the formula tool for @fleet/tool, checked once Homebrew is installed',
        ]);
        expect([exit, refused, doesOf(answered).at(-1)]).toStrictEqual([
            0,
            '',
            'install the formula tool (1.0) for @fleet/tool',
        ]);
        const brewing = mac.ran
            .slice(ran)
            .filter((line) => / \/bin\/sh -c |brew info|brew install/u.test(line));
        expect(brewing).toStrictEqual([
            `/usr/bin/sandbox-exec -p profile /bin/sh -c ${served(brewInstaller)}`,
            'brew info --formula --json=v2 tool',
            'env HOMEBREW_NO_AUTO_UPDATE=1 HOMEBREW_NO_AUTOREMOVE=1 brew install --formula tool',
        ]);
        expect(mac.ran.slice(0, ran).some((line) => line.startsWith('brew info'))).toBe(false);
        const record = await recordOf(mac.shelf, context, '@fleet/tool');
        expect([mac.held.has('formula:tool'), record?.way, record?.versions]).toStrictEqual([
            true,
            'brew',
            [{ name: 'tool', version: '1.0' }],
        ]);
    });

    // invariant: a step checked once its manager is installed, of a plugin a Machinefile's key plans again since its file
    // changed, is marked as every other step of it: as the plan shows it, and as its carry runs it once the manager
    // answered (DECISIONS of 2026-12-10, FLEET-CONSENT).
    test('a formula whose file changed, planned again beside a changed Homebrew, is marked as the plan shows its step checked once Homebrew is installed, and as its carry runs it on the word', async () => {
        // Given - a Mac where the key installed Homebrew and the formula, then Homebrew gone and each file changed
        const library = new Map([
            ['@fleet/brewer', brewer],
            ['@fleet/tool', formula],
        ]);
        const mac = inWorld('bare macos', { beside: library, store: false });
        const [, [, installed]] = await keyed(mac, ['@fleet/tool']);
        mac.held.delete('brew');
        library.set('@fleet/brewer', `${brewer}permissions: [full-disk-access]\n`);
        library.set('@fleet/tool', `${formula}permissions: [full-disk-access]\n`);

        // When - the key is prepared and carried again on the word
        const [prepared, [carried, failed]] = await keyed(mac, ['@fleet/tool']);

        // Then - the formula's step, shown checked later and carried at its version, each says it changed
        const mark = /; changed since its install, its sum now sha256:[0-9a-f]{64}$/u;
        const shown = prepared.steps.map((step) => step.does()).at(-1) ?? '';
        const ran = carried.at(-1)?.does ?? '';
        expect([installed, failed]).toStrictEqual([undefined, undefined]);
        expect([
            shown.startsWith(
                'install the formula tool for @fleet/tool, checked once Homebrew is installed; changed',
            ),
            mark.test(shown),
            ran.startsWith('install the formula tool (1.0) for @fleet/tool; changed'),
            mark.test(ran),
        ]).toStrictEqual([true, true, true, true]);
    });

    // invariant: apt is on every machine, so its names are asked at plan time even after a plugin that says it installs
    // apt.
    test('a name of apt is asked at plan time, even after a plugin of the same plan that says it installs apt', async () => {
        // Given - a fresh Ubuntu whose Library holds a plugin that says it installs apt, and one by apt that needs it
        const dev = inWorld('linux', {
            beside: new Map([
                ['@fleet/apter', apter],
                ['@fleet/plain', plain],
            ]),
            store: false,
        });

        // When - the plugin by apt is planned
        const [exit, answered] = await planOf(dev, '@fleet/plain');

        // Then - its step names the version apt answered at plan time
        expect([exit, doesOf(answered).at(-1)]).toStrictEqual([
            0,
            'install plain (1.0) with apt for @fleet/plain',
        ]);
    });
});
