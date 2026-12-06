import type { Granted } from '../application/gateway/shell.ts';
import type { Work } from '../application/gateway/work.ts';
import type { Timer } from '../infrastructure/outbound/engine/watched.ts';

// value: how often, in ms, and how many times at most, the window reads macOS again after the Allow of the
// value: notifications, until it says the owner answered: every second, for two minutes.
export const ANSWERED_EVERY = 1000;
export const ANSWERED_TRIES = 120;

// invariant: after the Allow of the notifications, macOS is read again every ANSWERED_EVERY until it says the owner
// invariant: answered its prompt, granted or denied, then `answered` is called once; the prompt never brings the window
// invariant: back to the front, so no focus would tell it. Never past ANSWERED_TRIES reads (plan amendment 193 (1)).
export function answering(
    permissions: () => Promise<Granted | undefined>,
    work: Work,
    waited: Timer['after'],
): (answered: () => void) => void {
    const look = (answered: () => void, left: number): void => {
        waited(ANSWERED_EVERY, () => {
            work.begin(async () => {
                const said = await permissions();
                if (said !== undefined && said.notifications !== 'not-asked') {
                    answered();
                } else if (left > 1) {
                    look(answered, left - 1);
                }
            });
        });
    };
    return (answered) => {
        look(answered, ANSWERED_TRIES);
    };
}
