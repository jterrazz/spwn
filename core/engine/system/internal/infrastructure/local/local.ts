import type { Opened } from '../../../contract/local.ts';
import { opened as loaded } from './door.ts';
import { held, trusted } from './held.ts';
import { peer } from './peer.ts';
import { code } from './placed.ts';

// invariant: the system the shipped programs run on, opened once at the engine's start: the folders from the home to
// the folder of the state judged first, then the door loaded from that folder alone. Whatever refuses it, or throws
// on the way, is a sentence, and nothing of the door is handed.
export function opened(state: string, home: string): Opened {
    try {
        const refused = trusted(state, home);
        if (refused !== undefined) {
            return { refused };
        }
        const told = loaded(state);
        if ('refused' in told) {
            return told;
        }
        const { door } = told;
        return {
            local: {
                held: (at) => held(door, at),
                peer: (connection) => peer(door, connection),
            },
        };
    } catch (error) {
        return { refused: `refused: the system could not be opened: ${code(error)}` };
    }
}
