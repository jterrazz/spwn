import type { Kernel } from '../../../contract/kernel.ts';
import type { Opened } from '../../../contract/local.ts';
import { held, trusted } from './held.ts';
import { opened as loaded } from './placed.ts';

// invariant: the system the engine runs on, opened once at its start over the kernel it is composed with: the folders
// from the home to the folder of the state judged first, then the door loaded from that folder alone. Whatever
// refuses it, or throws on the way, is a sentence, and nothing of the door is handed.
export async function opened(kernel: Kernel, state: string, home: string): Promise<Opened> {
    try {
        const refused = await trusted(kernel, state, home);
        if (refused !== undefined) {
            return { refused };
        }
        const told = await loaded(kernel, state);
        if ('refused' in told) {
            return told;
        }
        const { door } = told;
        return {
            local: {
                dial: async (path) => {
                    const dialled = await kernel.dial(path);
                    return 'errno' in dialled
                        ? await Promise.reject(new Error(kernel.named(dialled.errno)))
                        : dialled.value;
                },
                exit: (code) => kernel.self.exit(code),
                held: async (at) => await held(kernel, door, at),
                now: () => kernel.clock.now(),
                peer: async (connection) => await door.peercred(connection),
                pid: kernel.self.pid,
                signalled: (handler) => kernel.self.signalled(['SIGTERM', 'SIGINT'], handler),
                uid: kernel.self.uid,
                wait: async (ms, cancelled) => {
                    await kernel.clock.timer(kernel.clock.now() + ms, cancelled);
                },
            },
        };
    } catch (error) {
        return { refused: `refused: the system could not be opened: ${described(error)}` };
    }
}

function described(thrown: unknown): string {
    const told: unknown =
        typeof thrown === 'object' && thrown !== null ? Reflect.get(thrown, 'code') : undefined;
    return typeof told === 'string' ? told : 'an error the system did not name';
}
