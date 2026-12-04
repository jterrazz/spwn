import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { watched } from '../__setup__/lines.ts';
import type { Asking } from '../__setup__/lines.ts';
import { heldAlike, heldBy } from '../__setup__/socket.ts';
import type { Held } from '../__setup__/socket.ts';

const folders: string[] = [];

afterAll(() => {
    for (const folder of folders) {
        rmSync(folder, { force: true, recursive: true });
    }
});

const status = '{"call":"engine.status","input":{}}';

describe('watch', () => {
    test('a watch is compared by its refusals, its accepted line held, and a watch with no line of refused.txt is red', () => {
        // Given - a watch asked its built input to accept, its built input to refuse and a line of refused.txt; then one with no such line
        const accepted: Asking = { kind: 'accepted', line: '{"call":"engine.notices","input":{}}' };
        const built: Asking = {
            kind: 'refused',
            line: '{"call":"engine.notices","input":{"undeclared":true}}',
        };
        const written: Asking = {
            kind: 'refusal',
            line: '{"call":"engine.notices","input":{"since":1}}',
        };

        // When - each is judged as a watch
        const kept = watched('engine.notices', [accepted, built, written]);
        const bare = watched('engine.notices', [accepted, built]);

        // Then - the accepted input, which never closes, is held and never compared by its answer, and a watch with no line of refused.txt differs
        const held: Asking = { kind: 'held', line: accepted.line };
        expect([kept, bare]).toStrictEqual([
            { asked: [held, built, written], refused: [] },
            {
                asked: [held, built],
                refused: [
                    'engine.notices is a watch, compared by its refusals alone, and no line of refused.txt asks it',
                ],
            },
        ]);
    });

    test('a held line is red where either engine closes it within the bound, or where the port tells otherwise than the oracle; a first tell alike holds', () => {
        // Given - a watch of the machines, whose first tell is the list it watches, as both engines tell it on an empty home
        const line = '{"call":"machines.watch","input":{}}';
        const first = '{"each":{"machines":[]}}\n';
        const told = (read: string, closed = false): ReadonlyMap<string, Held> =>
            new Map([[line, { closed, read }]]);

        // When - the port's tells are judged against the oracle's
        const judged = [
            heldAlike(told(first), told(first)),
            heldAlike(told(''), told('')),
            heldAlike(told(first), told('')),
            heldAlike(told(first, true), told(first)),
            heldAlike(told(first), told(first, true)),
        ];

        // Then - the same tell holds, a tell the oracle did not make differs, and a watch closed by either engine differs
        expect(judged).toStrictEqual([
            [],
            [],
            [
                `the port told the watch ${line} "" within 500 ms, where the oracle told ${JSON.stringify(first.trim())}`,
            ],
            [`the oracle closed the watch ${line} within 500 ms, where a watch holds open`],
            [`the port closed the watch ${line} within 500 ms, where a watch holds open`],
        ]);
    });

    test('a held line is compared by its first tell alone, a second tell within the bound never changing the verdict', () => {
        // Given - the oracle telling the list once, the port telling it, then a second time within the bound; then the port's first tell other
        const line = '{"call":"machines.watch","input":{}}';
        const first = '{"each":{"machines":[]}}\n';
        const told = (read: string): ReadonlyMap<string, Held> =>
            new Map([[line, { closed: false, read }]]);

        // Then - a second tell is not read, and a first tell otherwise is named by itself
        expect([
            heldAlike(told(first), told(`${first}${first}`)),
            heldAlike(told(`${first}{"each":{"machines":[1]}}\n`), told(first)),
            heldAlike(told(first), told('{"each":{"machines":[1]}}\n{"each":{"machines":[]}}\n')),
        ]).toStrictEqual([
            [],
            [],
            [
                `the port told the watch ${line} "{\\"each\\":{\\"machines\\":[1]}}" within 500 ms, where the oracle told "{\\"each\\":{\\"machines\\":[]}}"`,
            ],
        ]);
    });

    test('a held line on which an engine told part of a line, with no end, is compared by what it read', () => {
        // Given - the oracle silent on the watch, the port telling a part of a line it never ended; then both the same part
        const line = '{"call":"machines.watch","input":{}}';
        const part = '{"each":{"mach';
        const told = (read: string): ReadonlyMap<string, Held> =>
            new Map([[line, { closed: false, read }]]);

        // Then - a part told where the oracle told nothing differs, and the same part on both holds
        expect([heldAlike(told(''), told(part)), heldAlike(told(part), told(part))]).toStrictEqual([
            [
                `the port told the watch ${line} ${JSON.stringify(part)} within 500 ms, where the oracle told ""`,
            ],
            [],
        ]);
    });

    test('a held line whose first tell comes after the bound is waited for, and read whole', async () => {
        // Given - a socket that holds the line open and tells its first line only after the bound
        const folder = mkdtempSync(join(tmpdir(), 'port-late-'));
        folders.push(folder);
        const late = Bun.listen({
            socket: {
                data: (socket) => {
                    setTimeout(() => {
                        socket.write('{"each":{"machines":[]}}\n');
                    }, 800);
                },
            },
            unix: join(folder, 'late.sock'),
        });

        // When - it is asked the line as a watch's held line
        const told = await heldBy(join(folder, 'late.sock'), [status]);
        late.stop(true);

        // Then - the first tell is read, and the line still open
        expect(told.get(status)).toStrictEqual({
            closed: false,
            read: '{"each":{"machines":[]}}\n',
        });
    });

    test('a held line is read for what an engine tells within the bound, and whether it closed it', async () => {
        // Given - three sockets: one that answers a line and closes, as a call that is no watch does; one that answers and holds it open; one that holds it open silent
        const folder = mkdtempSync(join(tmpdir(), 'port-held-'));
        folders.push(folder);
        const answering = Bun.listen({
            socket: {
                data: (socket) => {
                    socket.write('{"answer":{"open":true}}\n');
                    socket.end();
                },
            },
            unix: join(folder, 'answering.sock'),
        });
        const chatty = Bun.listen({
            socket: {
                data: (socket) => {
                    socket.write('{"answer":{"open":true}}\n');
                },
            },
            unix: join(folder, 'chatty.sock'),
        });
        const heard: string[] = [];
        const silent = Bun.listen({
            socket: {
                data: (_socket, chunk) => {
                    heard.push(new TextDecoder().decode(chunk));
                },
            },
            unix: join(folder, 'silent.sock'),
        });

        // When - each is asked the line as a watch's held line
        const once = await heldBy(join(folder, 'answering.sock'), [status]);
        const told = await heldBy(join(folder, 'chatty.sock'), [status]);
        const watch = await heldBy(join(folder, 'silent.sock'), [status]);
        answering.stop(true);
        chatty.stop(true);
        silent.stop(true);

        // Then - the one that answered and closed is read closed with its answer, the one that answered and held open is read open with it, and the silent one, asked the line, open with nothing
        const answer = '{"answer":{"open":true}}\n';
        expect([once.get(status), told.get(status), watch.get(status), heard]).toStrictEqual([
            { closed: true, read: answer },
            { closed: false, read: answer },
            { closed: false, read: '' },
            [`${status}\n`],
        ]);
    }, 15_000);
});
