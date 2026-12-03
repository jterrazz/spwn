import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { watched } from '../__setup__/lines.ts';
import type { Asking } from '../__setup__/lines.ts';
import { stillHeld } from '../__setup__/socket.ts';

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

    test('a held line is red on an engine that answers it within the bound, and holds on one that stays silent', async () => {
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
        const once = await stillHeld('the port', join(folder, 'answering.sock'), [status]);
        const told = await stillHeld('the port', join(folder, 'chatty.sock'), [status]);
        const watch = await stillHeld('the port', join(folder, 'silent.sock'), [status]);
        answering.stop(true);
        chatty.stop(true);
        silent.stop(true);

        // Then - the one that answered and closed differs, and so does the one that answered and held open, each naming what it told; the silent one, asked the line, holds
        expect([
            once.length,
            once[0]?.includes(String.raw`{\"answer\":{\"open\":true}}`),
            told.length,
            told[0]?.includes(': open, '),
            watch,
            heard,
        ]).toStrictEqual([1, true, 1, true, [], [`${status}\n`]]);
    });
});
