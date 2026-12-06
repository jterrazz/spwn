import type { Granted, Granting } from '../../../application/gateway/shell.ts';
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

// invariant: what the window read of the permissions macOS says only to it is told the engine by `permissions.tell`,
// with no word, each permission by its flag in the engine's word, so the engine's status and the menu bar say what was
// read rather than not-read (plan amendment 195 (b)). The answer is the engine's to keep, and nothing waits for it.
export function tellerOf(transport: Transport): (read: Granted) => void {
    return (read) => {
        transport(
            'permissions.tell',
            {
                login: WORDS[read.login],
                notifications: WORDS[read.notifications],
                'touch-id': WORDS[read['touch-id']],
            },
            () => undefined,
        );
    };
}
