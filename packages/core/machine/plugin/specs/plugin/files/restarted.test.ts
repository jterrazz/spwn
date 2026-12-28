import { readFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';

import { background } from '../../../../../kernel/confirmation/context.ts';
import { plugin, roots } from '../../../__tests__/plugin/files/home.ts';
import {
    autohide,
    fakeMac,
    held,
    mac,
    manifestOf,
    markNames,
    planned,
    run,
    scaling,
    theirsRun,
    tilesize,
} from '../../../__tests__/plugin/files/macos.ts';
import { homeOf } from '../../../internal/application/agentry.ts';
import { defaultTakings } from '../../../internal/application/defaulting.ts';
import { marksOf } from '../../../internal/application/filing.ts';
import type { Given } from '../../../internal/domain/agented.ts';
import { marks } from '../../../internal/domain/filed.ts';

// value: a step of a plan as one line: what it does, then the hour it runs at.
function lineOf(one: Given): string {
    return `${one.step.does()} | ${one.daytime ?? 'any hour'}`;
}

// value: the line of a default given back, which runs at any hour.
function back(domain: string, key: string): string {
    return `${plugin}: give the default ${domain} ${key} back the value it held before Spwn wrote it, while it is as Spwn wrote it | any hour`;
}

describe('restarted', () => {
    afterEach(() => {
        for (const root of roots.splice(0)) {
            rmSync(root, { force: true, recursive: true });
        }
    });

    // invariant: a default is read, written, given back and its process restarted by the programs of the system alone.
    test('a person’s own defaults and killall, first on their PATH, never answer for the system’s', async () => {
        // Given - a Mac whose person keeps a program of each name before the system's
        const at = mac();

        // When - a default of the Dock is written, then taken back
        const plan = await planned(at, manifestOf([autohide]));
        const exits = plan.map((one) => run(at, one.step));
        const written = held(at, 'com.apple.dock', 'autohide');
        const read = await homeOf(background(), fakeMac(at), [`${marks}/*`]);
        const taken = defaultTakings(plugin, marksOf(read)).map(({ step }) => run(at, step));

        // Then - each step ended well, and neither program of theirs ran
        expect([exits, written, taken]).toStrictEqual([[0, 0], 'bool 1', [0, 0]]);
        expect(theirsRun(at)).toStrictEqual([]);
    });

    // invariant: a default's mark records the process its write restarted, so a taking back restarts it as well, once,
    // last and by day alone, whether the plugin is taken back whole with no manifest or drops the default from its list.
    test('a default taken back restarts the process its mark records, once and by day alone', async () => {
        // Given - a Mac where a plugin wrote two defaults of the Dock and one of no process
        const at = mac();
        const first = await planned(at, manifestOf([autohide, tilesize, scaling]));
        const exits = first.map((one) => run(at, one.step));
        const lines = markNames(at).map(
            (name) => readFileSync(join(at, marks, name), 'utf8').split('\n')[1] ?? '',
        );

        // When - the plugin drops tilesize from its list, then is taken back whole with no manifest
        const dropped = await planned(at, manifestOf([autohide, scaling]));
        const droppedExits = dropped.map((one) => run(at, one.step));
        const read = await homeOf(background(), fakeMac(at), [`${marks}/*`]);
        const taken = defaultTakings(plugin, marksOf(read));
        const takenExits = taken.map(({ step }) => run(at, step));

        // Then - each mark says what it restarts; each taking back ends with the one restart of the Dock, by day alone
        const restart = 'restart Dock, so it reads the defaults written | it restarts Dock';
        const said = taken.map(lineOf);
        expect([exits, lines.toSorted((one, other) => one.localeCompare(other))]).toStrictEqual([
            [0, 0, 0, 0],
            ['restarts -', 'restarts Dock', 'restarts Dock'],
        ]);
        expect([
            dropped.map(lineOf),
            said.slice(0, -1).toSorted((one, other) => one.localeCompare(other)),
            said.at(-1),
        ]).toStrictEqual([
            [back('com.apple.dock', 'tilesize'), restart],
            [
                back('NSGlobalDomain', 'com.apple.mouse.scaling'),
                back('com.apple.dock', 'autohide'),
            ].toSorted((one, other) => one.localeCompare(other)),
            restart,
        ]);
        expect([
            droppedExits,
            takenExits,
            held(at, 'com.apple.dock', 'autohide'),
            held(at, 'com.apple.dock', 'tilesize'),
            markNames(at),
        ]).toStrictEqual([[0, 0], [0, 0, 0], 'none', 'none', []]);
    });
});
