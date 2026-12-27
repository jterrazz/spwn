import { day, oneOf, same } from './reading.ts';
import type { Reading } from './reading.ts';

// value: the preferences macOS keeps of its own updates, readable by every user.
const updates = '/Library/Preferences/com.apple.SoftwareUpdate.plist';

function extract(key: string): readonly string[] {
    return ['plutil', '-extract', key, 'raw', '-o', '-', updates];
}

// outside: the security responses install by themselves unless `CriticalUpdateInstall` is false in the SoftwareUpdate
// preferences; a file without the key is the macOS default, on, which `plutil` says as no value at that key path.
export const automaticUpdates: Reading = {
    accepts: oneOf('on', 'off'),
    asks: [extract('CriticalUpdateInstall')],
    meets: same,
    value: ([critical]) => {
        const printed = (critical?.output ?? '').trim();
        if (critical?.exit === 0) {
            return printed === 'false' || printed === '0' ? 'off' : 'on';
        }
        return printed.includes('No value at that key path') ? 'on' : undefined;
    },
};

// invariant: the updates that wait are read from the list macOS's own background check wrote, and never by a call to
// the network; a list older than a week, or none, is not read.
export const pendingUpdates: Reading = {
    accepts: oneOf('none'),
    asks: [extract('LastSuccessfulDate'), extract('RecommendedUpdates')],
    meets: same,
    value: ([last, list], at) => {
        const checked = last?.exit === 0 ? Date.parse(last.output.trim()) : Number.NaN;
        const printed = list?.exit === 0 ? list.output.trim() : '';
        const fresh = at.getTime() - checked < 7 * day;
        if (!fresh || !/^\d+$/u.test(printed)) {
            return;
        }
        return printed === '0' ? 'none' : printed;
    },
};
