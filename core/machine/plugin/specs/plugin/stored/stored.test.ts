import { settled } from '@spwn/test/double';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { roleOnly } from '../../../../../engine/specs/extensiontest/__setup__/home.ts';
import {
    Machine,
    newMachine,
} from '../../../../../engine/specs/extensiontest/__setup__/machine.adapter.ts';
import type { Extension } from '../../../../../extension/extension.ts';
import type { Ran, Traits } from '../../../../../extension/machine.ts';
import { background } from '../../../../../kernel/confirmation/context.ts';
import type { Context } from '../../../../../kernel/confirmation/context.ts';
import { held } from '../../../../../kernel/failure/failure.ts';
import { document } from '../../../../../plugin/manifest.ts';
import type { Manifest } from '../../../../../plugin/manifest.ts';
import { compose } from '../../../composition.ts';
import { noSystem } from '../../../contract/modes.ts';
import { systemOf } from '../../../internal/application/system.ts';
import { brings, choose, way } from '../../../internal/domain/method.ts';
import { Shelf } from '../__setup__/bench.ts';

const store = join(import.meta.dir, '../../../../../../store/plugins');

// value: a machine of the kit whose facts name the system given, as a guest's record holds it when it never answered,
// empty for none; whose every command answers nothing, exit 127, or, when it `waits`, waits until it is stopped, as
// `tart exec` waits on an agent that is not there, `stopped` counting the commands stopped.
class Recorded extends Machine {
    stopped = 0;
    readonly #system: string;
    readonly #waits: boolean;

    constructor(name: string, of: Extension, system: string, waits = false) {
        super(name, of);
        this.#system = system;
        this.#waits = waits;
    }

    override readonly facts = (): Traits => ({ ...roleOnly(this.guest()), system: this.#system });

    override readonly run = async (context: Context): Promise<Ran> =>
        this.#waits
            ? await new Promise((_resolve, reject) => {
                  context.signal.addEventListener('abort', () => {
                      this.stopped += 1;
                      reject(new Error('stopped'));
                  });
              })
            : await Promise.resolve({ exit: 127, output: '' });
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

        // When - its method is chosen on a Mac, and asked what it brings with Homebrew and without it
        const method = choose('@spwn/rtk', rtk.app, { families: [], os: 'macos', ways: [] });
        const bare = brings(method, { families: [], os: 'macos', ways: [] }, library);
        const brewed = brings(
            method,
            { families: [], os: 'macos', ways: ['cask', 'formula'] },
            library,
        );

        // Then - the formula rtk, brought by Homebrew only where it is missing
        expect([way(method), method.formula, bare, brewed]).toStrictEqual([
            'formula',
            'rtk',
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
        const bare = newMachine('mac', part).answer('Darwin\n', 0, 'uname', '-s');

        // When - each is read for the plan
        const systems = [await systemOf(background(), brewed), await systemOf(background(), bare)];

        // Then - the Mac with Homebrew has both ways, the other none
        expect(systems.map((one) => one.ways)).toStrictEqual([['cask', 'formula'], []]);
    });

    // invariant: a machine's system is the one its facts name, its record's where it never answered, never the guess a
    // probe makes: a Mac at its login window, whose agent answers no command, is a Mac (amendment 221, open item).
    test('a Mac whose facts name it a Mac is a Mac, though it answers no command', async () => {
        // Given - a Mac whose record names it so, at its login window: no command answers, uname among them
        const part = compose({ shelf: new Shelf() });
        const mac = new Recorded('mac', part, 'macos');

        // When - it is read for the plan
        const system = await systemOf(background(), mac);

        // Then - a Mac, with no way of Homebrew it could not read
        expect([system.os, system.ways]).toStrictEqual(['macos', []]);
    });

    // invariant: a machine whose facts name no system and that does not say its kernel is refused by name, never read
    // as Linux (amendment 221, open item).
    test('a machine that names no system and says no kernel is refused, never read as Linux', async () => {
        // Given - a machine whose facts name no system, whose uname answers nothing, and one that says Linux
        const part = compose({ shelf: new Shelf() });
        const silent = newMachine('dev', part).answer('', 1, 'uname', '-s');
        const linux = newMachine('box', part).answer('Linux\n', 0, 'uname', '-s');

        // When - each is read for the plan
        const refused = await systemOf(background(), silent).then(
            () => undefined,
            (error: unknown) => held(error),
        );
        const read = await systemOf(background(), linux);

        // Then - the silent one refused as no system, by its name; the one that says Linux is Linux
        expect([refused?.mode.code, refused?.message.includes('dev'), read.os]).toStrictEqual([
            noSystem.code,
            true,
            'linux',
        ]);
    });

    // invariant: a probe of a machine's system runs within its time, then its command is stopped and the plan refused
    // `plugins.no-system`, never waited on: `tart exec` waits on an agent that is not there (amendment 221, open item).
    test('a probe that does not answer in its time is stopped and refused by name, its kernel or its Homebrew', async () => {
        // Given - a machine whose facts name no system, and a Mac, each of whose commands waits until stopped
        const part = compose({ shelf: new Shelf() });
        const unnamed = new Recorded('dev', part, '', true);
        const mac = new Recorded('mac', part, 'macos', true);

        // When - each is read for the plan, given 20 ms a probe
        const refusals = await Promise.all(
            [unnamed, mac].map(
                async (machine) =>
                    await systemOf(background(), machine, 20).then(
                        () => undefined,
                        (error: unknown) => held(error)?.mode.code,
                    ),
            ),
        );

        // Then - both refused as no system, each with its one probe stopped
        expect([refusals, unnamed.stopped, mac.stopped]).toStrictEqual([
            [noSystem.code, noSystem.code],
            1,
            1,
        ]);
    });
});
