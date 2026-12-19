import { writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { compare } from '../__setup__/differential.ts';
import type { Told } from '../__setup__/differential.ts';
import { settledAlike, tree } from '../__setup__/settled.ts';
import { folders, none, scripted } from './__setup__/scripted.ts';

const made = folders();

afterAll(made.clean);

describe('left', () => {
    test('a path both engines leave otherwise passes only as its row pins the very entry of the port, its mode and its sum', async () => {
        // Given - both engines leaving the configuration of ssh with other bytes, the row pinning the port's, then another
        const path = '.local/state/spwn-next/ssh/config';
        const oracle = scripted({}, [`${path} file 600 aaaa`]);
        const port = scripted({}, [`${path} file 600 bbbb`]);
        const listed = { left: new Set([path]), lines: new Map<string, Told>() };
        const unpinned = await compare([], oracle, port, listed);
        const pinned = await compare([], oracle, port, {
            ...listed,
            pinned: new Map([[path, `${path} file 600 bbbb`]]),
        });
        const other = await compare([], oracle, scripted({}, [`${path} file 644 cccc`]), {
            ...listed,
            pinned: new Map([[path, `${path} file 600 bbbb`]]),
        });

        // Then - listed alone it fails, pinned it passes, and any other entry of the port fails, both sides named
        expect([unpinned.differences, pinned.differences, other.differences]).toStrictEqual([
            [`the oracle left ${path} file 600 aaaa`, `the port left ${path} file 600 bbbb`],
            [],
            [`the oracle left ${path} file 600 aaaa`, `the port left ${path} file 644 cccc`],
        ]);
    });

    test('a file left with the same path and mode and another content differs, its own home written aside', async () => {
        // Given - the reader's attack: the port leaving a file of other bytes where the oracle left its own; then two files that differ only by the home each names
        const [theirs = '', ours = '', placedA = '', placedB = ''] = [1, 2, 3, 4].map(() =>
            made.home(),
        );
        writeFileSync(join(theirs, 'state.yaml'), 'open: true\n', { mode: 0o600 });
        writeFileSync(join(ours, 'state.yaml'), 'open: false\n', { mode: 0o600 });
        writeFileSync(join(placedA, 'socket.txt'), `${placedA}/engine.sock\n`, { mode: 0o600 });
        writeFileSync(join(placedB, 'socket.txt'), `${placedB}/engine.sock\n`, { mode: 0o600 });
        const other = await compare([], scripted({}, tree(theirs)), scripted({}, tree(ours)), none);
        const placed = await compare(
            [],
            scripted({}, tree(placedA)),
            scripted({}, tree(placedB)),
            none,
        );

        // Then - the other bytes are named on both sides, and the two homes are one
        expect([other.differences.length, placed.differences]).toStrictEqual([2, []]);
        expect(other.differences[0]).toMatch(
            /^the oracle left state\.yaml file 600 [0-9a-f]{64}$/u,
        );
    });

    test('a path the port owes excuses a file one side leaves alone, never a file both leave with other content, an empty lock among them', async () => {
        // Given - the reader's attack: the port appending to its lock where the oracle wrote its pid, the lock owed; then the lock the port leaves empty
        const [theirs = '', appended = '', empty = '', pid = ''] = [1, 2, 3, 4].map(() =>
            made.home(),
        );
        writeFileSync(join(theirs, 'engine.lock'), '4242\n', { mode: 0o600 });
        writeFileSync(join(appended, 'engine.lock'), '4242\nappended', { mode: 0o600 });
        writeFileSync(join(empty, 'engine.lock'), '', { mode: 0o600 });
        writeFileSync(join(pid, 'engine.lock'), '99', { mode: 0o600 });
        const owing = { left: new Set(['engine.lock']), lines: new Map<string, Told>() };
        const against = async (port: string, allowed: typeof owing): Promise<readonly string[]> => {
            const { differences } = await compare(
                [],
                scripted({}, tree(theirs)),
                scripted({}, tree(port)),
                allowed,
            );
            return differences;
        };
        const attack = await against(appended, owing);
        const unmarked = await against(empty, owing);
        const unowed = await against(empty, none);
        const written = await against(pid, none);
        const found = [attack.length, unmarked.length, unowed.length, written];

        // Then - the appended lock and the empty one are named on both sides, owed or not, and a pid of any value is the pid
        expect(found).toStrictEqual([2, 2, 2, []]);
    });

    test('two engines that ran other programs, or left the kit in another state, differ', () => {
        // Given - the reader's attack: a port that runs a program the oracle never ran, or leaves the kit otherwise
        const oracle = { ran: ['systemctl --user status'], state: '{"files":{}}' };
        const ran = settledAlike(oracle, { ran: [], state: '{"files":{}}' });
        const state = settledAlike(oracle, { ran: oracle.ran, state: '{"files":{"a":1}}' });

        // Then - each is named with both sides, and the same world is no difference
        expect([ran, state, settledAlike(oracle, oracle)]).toStrictEqual([
            ['the oracle ran [systemctl --user status], the port ran []'],
            ['the oracle left the kit in {"files":{}}, the port in {"files":{"a":1}}'],
            [],
        ]);
    });

    test('a read of the hypervisor a row names is compared by presence, and every other run exactly, in order and in count', () => {
        // Given - the oracle asking its hypervisor's list three times where the port asks it once, the same changes made in the same order, then a port that never asks the address, one that creates twice, and one judged with no read named
        const reads = ['tart list', 'tart ip', 'tart get'];
        const oracle = {
            ran: [
                '/w/bin/tart list --format json',
                '/w/bin/tart create dev',
                '/w/bin/tart list --format json',
                '/w/bin/tart ip dev',
                '/w/bin/tart list --format json',
            ],
            state: '{}',
        };
        const port = {
            ran: ['/w/bin/tart list --format json', '/w/bin/tart create dev', '/w/bin/tart ip dev'],
            state: '{}',
        };
        const unasked = { ran: port.ran.slice(0, 2), state: '{}' };
        const twice = { ran: [...port.ran, '/w/bin/tart create dev'], state: '{}' };

        // Then - the reads are alike by presence; a read never asked, a change made twice, and the reads counted with no row each differ
        expect([
            settledAlike(oracle, port, reads),
            settledAlike(oracle, unasked, reads),
            settledAlike(oracle, twice, reads),
            settledAlike(oracle, port).length,
        ]).toStrictEqual([
            [],
            [
                'the oracle asked its hypervisor [/w/bin/tart ip dev; /w/bin/tart list --format json], the port asked [/w/bin/tart list --format json]',
            ],
            [
                'the oracle ran [/w/bin/tart create dev], the port ran [/w/bin/tart create dev; /w/bin/tart create dev]',
            ],
            1,
        ]);
    });

    test('a row of the settled world is stale once the port asks its reads as often as the oracle, or more often', () => {
        // Given - the oracle asking its list twice; the port asking it once, then twice as the oracle does, then three times
        const reads = ['tart list'];
        const list = '/w/bin/tart list --format json';
        const oracle = { ran: [list, list], state: '{}' };
        const asked = (count: number): { ran: readonly string[]; state: string } => ({
            ran: Array.from({ length: count }, () => list),
            state: '{}',
        });

        // Then - fewer passes; as often or more often, the row lets through a difference no engine makes, and is named
        expect([
            settledAlike(oracle, asked(1), reads),
            settledAlike(oracle, asked(2), reads),
            settledAlike(oracle, asked(3), reads),
        ]).toStrictEqual([
            [],
            [
                'a row of the settled world lets the reads [tart list] be asked fewer times by the port, which asked them 2 times where the oracle asked 2: the row is stale',
            ],
            [
                'a row of the settled world lets the reads [tart list] be asked fewer times by the port, which asked them 3 times where the oracle asked 2: the row is stale',
            ],
        ]);
    });
});
