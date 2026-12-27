import type { Granting, Permissions, Reached } from '../../../application/gateway/shell.ts';
import { request } from './deadline.ts';
import type { Line } from './deadline.ts';
import type { Meetings } from './met.ts';
import { windowTimer } from './tauri.ts';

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

// value: what became of the last telling: it is held, the engine answered it, or it ended with nobody told.
type Ending = 'answered' | 'held' | 'unheard';

// invariant: what the window read of the permissions macOS says only to it, and what its last ask of Local Network
// found, is told the engine by `permissions.tell`, with no word, each permission by its flag in the engine's word, so
// the engine's status and the menu bar say what was read rather than not-read. The answer is the engine's to keep, and
// no page waits for it.
// invariant: the engine holds what it was told in its memory alone, so it is told again as its watch meets it, never on
// a clock: another run of it always, and the same one where the last telling was not heard. A telling still held then is
// sent once more if it ends unheard, and never a second time before the next meeting.
export function tellerOf(transport: Line, meets?: Meetings): (read: Permissions) => void {
    let ending: Ending = 'answered';
    let isOwed = false;
    let last: Permissions | undefined;
    let turn = 0;
    function tell(read: Permissions): void {
        turn += 1;
        const mine = turn;
        [ending, isOwed, last] = ['held', false, read];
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
            (told) => {
                if (mine !== turn) {
                    return;
                }
                ending = told.kind === 'answer' ? 'answered' : 'unheard';
                if (isOwed && ending === 'unheard') {
                    tell(read);
                }
            },
        );
    }
    meets?.heard((isOther) => {
        if (last === undefined) {
            return;
        }
        if (isOther || ending === 'unheard') {
            tell(last);
        } else {
            isOwed = ending === 'held';
        }
    });
    return tell;
}
