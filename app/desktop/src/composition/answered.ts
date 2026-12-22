import type { Granted } from '../application/gateway/shell.ts';
import type { Work } from '../application/gateway/work.ts';
import type { Timer } from '../infrastructure/outbound/engine/watched.ts';

// value: how often, in ms, and how many times at most, the window reads macOS again after the Allow of the
// value: notifications, until it says the owner answered: every second, for two minutes.
export const ANSWERED_EVERY = 1000;
export const ANSWERED_TRIES = 120;

// invariant: after the Allow of the notifications, macOS is read again every ANSWERED_EVERY until it says the owner
// invariant: answered its prompt, granted or denied, then the `answered` of the last Allow is called once; the prompt
// invariant: never brings the window back to the front, so no focus would tell it. Never past ANSWERED_TRIES reads
// invariant: (plan amendment 193 (1)), and one loop at a time: an Allow pressed while one runs starts none
// invariant: (GUIDE-FIX finding 7).
export function answering(
    permissions: () => Promise<Granted | undefined>,
    work: Work,
    waited: Timer['after'],
): (answered: (sample: Granted) => void) => void {
    let waiting: ((sample: Granted) => void) | undefined;
    const look = (left: number): void => {
        waited(ANSWERED_EVERY, () => {
            work.begin(async () => {
                const said = await permissions();
                if (said?.notifications === 'granted' || said?.notifications === 'denied') {
                    const answered = waiting;
                    waiting = undefined;
                    answered?.(said);
                } else if (left > 1) {
                    look(left - 1);
                } else {
                    waiting = undefined;
                }
            });
        });
    };
    return (answered) => {
        const running = waiting !== undefined;
        waiting = answered;
        if (!running) {
            look(ANSWERED_TRIES);
        }
    };
}
