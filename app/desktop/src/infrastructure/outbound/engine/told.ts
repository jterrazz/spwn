import type { Granting, Permissions, Reached } from '../../../application/gateway/shell.ts';
import { request } from './deadline.ts';
import { windowTimer } from './tauri.ts';
import type { Transport } from './watched.ts';

// value: each state the window reads of a permission, in the engine's word for it: one of its four, and `not-read`
// value: for a sensor this Mac has not, which the engine has no word for.
const WORDS: Readonly<Record<Granting, string>> = {
    denied: 'missing',
    granted: 'granted',
    'not-asked': 'not-asked',
    unavailable: 'not-read',
    unread: 'not-read',
};

// value: Local Network as the last ask of the app found it, in the engine's word: let through is granted, and every
// value: other answer, which may be a refusal, a network that did not answer or no ask yet, is not read.
const REACHED: Readonly<Record<Reached, string>> = {
    allowed: 'granted',
    'not-yet': 'not-read',
    'refused-or-unreachable': 'not-read',
    unread: 'not-read',
    untried: 'not-read',
};

// invariant: what the window read of the permissions macOS says only to it, and what its last ask of Local Network
// found, is told the engine by `permissions.tell`, with no word, each permission by its flag in the engine's word, so
// the engine's status and the menu bar say what was read rather than not-read (plan amendment 195 (b)). The answer is
// the engine's to keep, and nothing waits for it.
export function tellerOf(transport: Transport): (read: Permissions) => void {
    return (read) => {
        request(
            { timer: windowTimer, transport },
            {
                call: 'permissions.tell',
                input: {
                    'local-network': REACHED[read['local-network']],
                    login: WORDS[read.login],
                    notifications: WORDS[read.notifications],
                    'touch-id': WORDS[read['touch-id']],
                },
            },
            () => undefined,
        );
    };
}
