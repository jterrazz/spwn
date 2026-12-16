import type { Said } from './fleet.ts';

const unknown =
    'nothing in this build owns that key, so the whole file is refused and nothing was planned';
const rejected = 'the owner of the key did not accept what the file declares under it';

function diagnostic(ran: Said): string {
    return `${ran.stderr}${ran.stdout}`.split('\n')[0]?.trim() ?? '';
}

// invariant: the first follow or plan must repeat a whole diagnostic of this file before its validation
// can be counted with it. An unrelated error, even under the same key, counts separately.
export function repeats(file: string, checked: Said, ran: Said): boolean {
    if (ran.exit === 0 || ran.exit !== checked.exit) {
        return false;
    }
    const reason = diagnostic(ran);
    let detail: string;
    if (reason.startsWith(`${unknown}: `)) {
        detail = `${reason.slice(unknown.length + 2)}: ${unknown}`;
    } else if (reason.startsWith(`${rejected}: `)) {
        detail = reason.slice(rejected.length + 2);
    } else {
        return false;
    }
    const validation = diagnostic(checked);
    const match = `${file}: ${detail}`;
    return validation.endsWith(match) || validation.includes(`${match}; ${file}: `);
}
