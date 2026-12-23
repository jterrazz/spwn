import { settled } from '@spwn/test/double';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { roleOnly } from '../../../../../engine/specs/extensiontest/__setup__/home.ts';
import { newMachine } from '../../../../../engine/specs/extensiontest/__setup__/machine.adapter.ts';
import type { Ran, Traits } from '../../../../../extension/machine.ts';
import { background } from '../../../../../kernel/confirmation/context.ts';
import type { Context } from '../../../../../kernel/confirmation/context.ts';
import { held } from '../../../../../kernel/failure/failure.ts';
import { document } from '../../../../../plugin/manifest.ts';
import type { Manifest } from '../../../../../plugin/manifest.ts';
import { compose } from '../../../composition.ts';
import { noSystem, silent } from '../../../contract/modes.ts';
import { lookup } from '../../../internal/application/held.ts';
import { osOf, systemOf } from '../../../internal/application/system.ts';
import type { Waiting } from '../../../internal/application/system.ts';
import { brings, way } from '../../../internal/domain/method.ts';
import { providers } from '../../../internal/domain/providers/registry.ts';
import { covers } from '../../../internal/domain/ranking.ts';
import { resolve, unruled } from '../../../internal/domain/resolution.ts';
import { Shelf } from '../__setup__/bench.ts';

const store = join(import.meta.dir, '../../../../../../store/plugins');

// value: a probe given all its caller's time, no wait of the kernel handed; and one whose time is spent at once, the
// kernel's wait ending as soon as it is asked.
const UNTIMED: Waiting = undefined;
const SPENT: Waiting = async () => {
    await Promise.resolve();
};

// value: a machine whose facts name the system given, as a guest's record holds it when it never answered, empty for
// none; whose every command answers nothing, exit 127, or, when it `waits`, waits until it is stopped, as `tart exec`
// waits on an agent that is not there; `stopped` counts the commands stopped.
function recorded(
    name: string,
    system: string,
    waits = false,
): {
    readonly facts: () => Traits;
    readonly name: () => string;
    readonly run: (context: Context) => Promise<Ran>;
    readonly stopped: () => number;
} {
    let stopped = 0;
    return {
        facts: () => ({ ...roleOnly(true), system }),
        name: () => name,
        run: async (context) =>
            waits
                ? await new Promise((_resolve, reject) => {
                      context.signal.addEventListener('abort', () => {
                          stopped += 1;
                          reject(new Error('stopped'));
                      });
                  })
                : await Promise.resolve({ exit: 127, output: '' }),
        stopped: () => stopped,
    };
}

// value: a plugin of the store, read from its file as the Library reads it.
function stored(name: string): Manifest {
    const [manifest, , refusals] = document.parse(
        `${name}.yaml`,
        readFileSync(join(store, `${name}.yaml`)),
    );
    if (manifest === undefined || refusals.list.length > 0) {
        throw new Error(refusals.error());
    }
    return manifest;
}

describe('stored', () => {
    afterEach(settled);

    test("the store's rtk installs by its formula on a Mac, and brings the store's Homebrew where the Mac has none", () => {
        // Given - the store's rtk and Homebrew, as the Library reads them
        const library = new Map([['@spwn/homebrew', stored('homebrew')]]);
        const rtk = stored('rtk');
        if (rtk.app === undefined) {
            throw new Error('rtk has no app');
        }

        // When - its way is resolved on a Mac, and asked what it brings with Homebrew and without it
        const { method } = resolve(
            '@spwn/rtk',
            rtk.app,
            { named: [], system: { families: [], os: 'macos', ways: [] } },
            unruled,
        );
        const bare = brings(method, { families: [], os: 'macos', ways: [] }, library);
        const brewed = brings(
            method,
            { families: [], os: 'macos', ways: ['brew', 'cask'] },
            library,
        );

        // Then - the formula rtk, brought by Homebrew only where it is missing
        expect([way(method), method.names, bare, brewed]).toStrictEqual([
            'brew',
            ['rtk'],
            ['@spwn/homebrew'],
            [],
        ]);
    });

    test('a Mac whose Homebrew answers has its two ways, casks and formulae, and one whose Homebrew does not has none', async () => {
        // Given - a Mac whose brew answers, and one whose brew is missing
        const part = compose({ shelf: new Shelf() });
        const brewed = newMachine('mac', part)
            .answer('Darwin\n', 0, 'uname', '-s')
            .answer('', 0, 'brew', 'list', '--cask');
        const bare = newMachine('mac', part)
            .answer('Darwin\n', 0, 'uname', '-s')
            .answer('absent\n', 0, ...lookup('brew'));

        // When - each is read for the plan
        const systems = [
            await systemOf(background(), brewed, UNTIMED),
            await systemOf(background(), bare, UNTIMED),
        ];

        // Then - the Mac with Homebrew has both ways, the other none
        expect(systems.map((one) => one.ways)).toStrictEqual([['brew', 'cask'], []]);
    });

    // invariant: a machine's system is the one its facts name, its record's where it never answered, never the guess a
    // probe makes: a Mac at its login window, whose agent answers no command, is a Mac (amendment 221, open item).
    test('a Mac whose facts name it a Mac is a Mac, though it answers no command', async () => {
        // Given - a Mac whose record names it so, at its login window: no command answers, uname among them
        const mac = recorded('mac', 'macos');

        // When - it is read for the plan
        const system = await osOf(background(), mac, UNTIMED);

        // Then - still a Mac, but inability to read its inventory cannot establish absence
        expect(system).toBe('macos');
        const failure = await systemOf(background(), mac, UNTIMED).catch(
            (error: unknown) => held(error)?.mode.code,
        );
        expect(failure).toBe('plugins.step-failed');
    });

    // invariant: a machine whose facts name no system and that does not say its kernel is refused by name, never read
    // as Linux (amendment 221, open item).
    test('a machine that names no system and says no kernel is refused, never read as Linux', async () => {
        // Given - a machine whose facts name no system, whose uname answers nothing, and one that says Linux
        const part = compose({ shelf: new Shelf() });
        const kernelless = newMachine('dev', part).answer('', 1, 'uname', '-s');
        const linux = newMachine('box', part).answer('Linux\n', 0, 'uname', '-s');

        // When - each is read for the plan
        const refused = await systemOf(background(), kernelless, UNTIMED).then(
            () => undefined,
            (error: unknown) => held(error),
        );
        const read = await systemOf(background(), linux, UNTIMED);

        // Then - the one that says no kernel refused as no system, by its name; the one that says Linux is Linux
        expect([refused?.mode.code, refused?.message.includes('dev'), read.os]).toStrictEqual([
            noSystem.code,
            true,
            'linux',
        ]);
    });

    // invariant: a probe of a machine's system runs within its time, then its command is stopped and the plan refused
    // `plugins.silent`, which says the guest answers no command, never `plugins.no-system`, which blames its system:
    // `tart exec` waits on an agent that is not there (amendment 221, open item; GUEST-READ-2).
    test('a probe that does not answer in its time is stopped and refused as silent, its kernel or its Homebrew', async () => {
        // Given - a machine whose facts name no system, and a Mac, each of whose commands waits until stopped
        const unnamed = recorded('dev', '', true);
        const mac = recorded('mac', 'macos', true);

        // When - each is read for the plan, by a kernel whose wait of a probe's time ends at once
        const refusals = await Promise.all(
            [unnamed, mac].map(
                async (machine) =>
                    await systemOf(background(), machine, SPENT).then(
                        () => undefined,
                        (error: unknown) => held(error),
                    ),
            ),
        );

        // Then - both refused as silent, by name and as a guest that answers no command, each with its one probe stopped
        expect([
            refusals.map((refusal) => refusal?.mode.code),
            refusals.map((refusal) => refusal?.message.split(': stopped')[0]),
            unnamed.stopped(),
            mac.stopped(),
        ]).toStrictEqual([
            [silent.code, silent.code],
            [
                'plugins.silent: dev: the guest answers no command (no session open?)',
                'plugins.silent: mac: the guest answers no command (no session open?)',
            ],
            1,
            1,
        ]);
    });

    // invariant: a manager is one word on the command line and in a file: the keys of `install:` the store's manager
    // plugins answer to (`manager: { keys }`, read by `--manager` and `--to`) are the keys a policy word covers
    // (`covers`, read by `managers.prefer`, `managers.deny` and `via:`), so `brew` never means less in his file than on the line.
    test.each([
        ['homebrew', 'brew'],
        ['bun', 'bun'],
        ['uv', 'uv'],
    ])("the store's %s answers to the keys the word %s covers", (name, word) => {
        // Given - the store's manager plugin, as the Library reads it
        const keys: readonly string[] = stored(name).manager?.keys ?? [];

        // When - the keys the policy word covers are read off the registry
        const covered = [...providers.keys()].filter((key) => covers([word], key));

        // Then - both name the same keys
        expect([...keys].toSorted()).toStrictEqual(covered.toSorted());
    });
});
