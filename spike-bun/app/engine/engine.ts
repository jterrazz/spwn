import { chmodSync, existsSync, unlinkSync } from 'node:fs';
import path from 'node:path';

import { composed } from '../../core/core.js';
import type { World } from '../../core/core.js';
import { open } from '../../core/engine/memory/memory.js';
import type { Shelf } from '../../core/engine/memory/memory.js';
import { peer } from '../../core/engine/system/peer.js';
import type { Handler } from '../../core/kernel/call.js';
import { serve } from '../../core/kernel/command.js';

export const socket = 'engine.sock';

type Held = { asked: string; gone: AbortController };

export type Engine = { readonly calls: readonly Handler[]; stop: () => void };

// value: who the engine answers: the user it runs as, as the kernel says the peer of each connection runs.
export type Door = {
    readonly log: (line: string) => void;
    readonly reads: (connection: number) => number | undefined;
    readonly user: number;
};

export const own: Door = {
    log: (line: string): void => {
        console.error(line);
    },
    reads: peer,
    user: process.getuid?.() ?? -1,
};

// invariant: the engine listens on one socket in the folder it holds, open to its user alone. Beside the socket's
// mode, a connection is answered only when the kernel says its peer runs as the engine's own user: a peer of another
// user, or one whose user cannot be read, is closed unanswered, and the log says so in one line. One connection
// answers one call, and the one who asked going ends what the call started.
export function listen(folder: string, world: World, door: Door = own): Engine {
    const at = path.join(folder, socket);
    if (existsSync(at)) {
        unlinkSync(at);
    }
    const shelf: Shelf = open(path.join(folder, 'memory.db'));
    const calls = composed(world, shelf);
    let asked = 0;
    const server = Bun.listen<Held>({
        socket: {
            close(connection): void {
                connection.data.gone.abort();
            },
            data(connection, part): void {
                connection.data.asked += part.toString();
                const end = connection.data.asked.indexOf('\n');
                if (end === -1) {
                    return;
                }
                const line = connection.data.asked.slice(0, end);
                void serve(line, calls, connection.data.gone.signal).then((told) => {
                    if (told !== undefined) {
                        asked += 1;
                        shelf.put(
                            'engine.asked',
                            String(asked).padStart(12, '0'),
                            JSON.stringify({ call: (JSON.parse(line) as { call: string }).call }),
                        );
                        connection.write(`${told}\n`);
                    }
                    connection.end();
                });
            },
            open(connection): void {
                connection.data = { asked: '', gone: new AbortController() };
                const user = door.reads((connection as unknown as { fd: number }).fd);
                if (user !== door.user) {
                    door.log(
                        `a connection of ${user === undefined ? 'a user that cannot be read' : `user ${user}`} was closed unanswered`,
                    );
                    connection.end();
                }
            },
        },
        unix: at,
    });
    chmodSync(at, 0o600);
    return {
        calls,
        stop: (): void => {
            server.stop(true);
            shelf.close();
            if (existsSync(at)) {
                unlinkSync(at);
            }
        },
    };
}
