import { createHash } from 'node:crypto';

import { thisMac } from '../../../../extension/machine.ts';
import type { FailureError } from '../../../../kernel/failure/failure.ts';
import { from } from '../../../../kernel/failure/mode.ts';
import { byHand, far as farMode } from '../../contract/findings.ts';
import type { Count, Need } from '../../contract/findings.ts';

export const bad = 'bad';
export const warn = 'warn';

function toned(need: Need): number {
    return need.tone === bad ? 0 : 1;
}

function read(need: Need): number {
    return need.unread ? 1 : 0;
}

function far(need: Need): number {
    return need.from === thisMac ? 0 : 1;
}

// invariant: what stops a part of the work ranks first, then what was found, then a check that could not be read,
// since a found need carries a repair the owner can make now; then what this Mac read before what another Mac
// reported, each Mac followed by its own machines; within each, the needs keep the order of the machines, then of the
// checks, as they were given.
export function ranked(needs: readonly Need[]): readonly Need[] {
    return needs.toSorted((a, b) => toned(a) - toned(b) || read(a) - read(b) || far(a) - far(b));
}

// invariant: every machine that is there is counted, in the order it was listed, a machine that needs nothing too,
// with what this Mac read of it alone: a machine another Mac reported under the same name is that Mac's.
export function counted(machines: readonly string[], needs: readonly Need[]): readonly Count[] {
    return machines.map((machine) => ({
        machine,
        needs: needs.filter((need) => need.from === thisMac && need.machine === machine).length,
    }));
}

// value: a need written in the order the wire writes its keys, its call left out when it carries none.
function written(need: Omit<Need, 'id'> & { readonly id?: string }): Need {
    return {
        id: need.id ?? '',
        from: need.from,
        machine: need.machine,
        check: need.check,
        tone: need.tone,
        says: need.says,
        repair: need.repair,
        ...(need.fix === undefined ? {} : { fix: need.fix }),
        unread: need.unread,
        cleared: need.cleared,
    };
}

// invariant: a need is known by the same id while it says the same thing about the same machine, read on the same
// Mac by the same check: the id is drawn from those four alone.
export function identified(need: Omit<Need, 'id'> & { readonly id?: string }): Need {
    const sum = createHash('sha256')
        .update([need.from, need.machine, need.check, need.says].join('\u0000'))
        .digest('hex');
    return written({ ...need, id: sum.slice(0, 8) });
}

// invariant: what a check found on this Mac or one of its machines is a need read here, of the tone `warn`: a check
// says what is wrong and its repair in words, and carries no call.
export function found(machine: string, check: string, says: string, repair: string): Need {
    return identified({ check, cleared: false, from: thisMac, machine, repair, says, tone: warn, unread: false });
}

// invariant: a check that cannot be read is itself a need of its machine: it never fails the list, and never hides
// what the other checks found.
export function unread(machine: string, check: string, cause: unknown): Need {
    return identified({
        check,
        cleared: false,
        from: thisMac,
        machine,
        repair: 'list what needs you again, and report the check if it stays unread',
        says: `this check could not be read: ${from(cause).mode.when}`,
        tone: warn,
        unread: true,
    });
}

// invariant: what another Mac could not be asked is a need of that Mac, never a silence: the needs it holds are not
// known, and the list says so.
export function unasked(mac: string, cause: unknown): Need {
    return identified({
        check: 'reported',
        cleared: false,
        from: mac,
        machine: mac,
        repair: `list what needs you again once ${mac} answers`,
        says: `what ${mac} needs could not be read: ${from(cause).mode.when}`,
        tone: warn,
        unread: true,
    });
}

// value: the name of a machine, as a machine is named.
const machined = /^[a-z0-9][a-z0-9-]{0,62}$/u;

// invariant: a word another Mac gave is said as one line of printable letters: every control character, the escape
// that opens a terminal sequence and every line break included, becomes one space, and the spaces at its ends go.
function plain(said: string): string {
    return Array.from(said, (letter) => (/^[\p{L}\p{M}\p{N}\p{P}\p{S} ]$/u.test(letter) ? letter : ' '))
        .join('')
        .trim();
}

// invariant: a need another Mac reported is that Mac's, whatever it claims: it is read from that Mac, a need it says
// is about "This Mac", about the reporter by this Mac's name of it, or about no machine is about the reporter itself,
// its tone is `bad` or else `warn`, its words keep no control character and no line of their own, and it never
// carries a call, so nothing of it can run on this Mac whatever the reporter put in its place. Its machine is
// addressed by the reporter and its name, so a name another Mac has too, this one's included, is the reporter's own;
// a machine that is no machine's name (a "This Mac" in another case or other letters, a name in capitals or in
// letters that only look alike) or that is another Mac's name is outside the reporter's scope, and the need is
// dropped: none.
export function reported(mac: string, others: readonly string[], need: Need): Need | undefined {
    let { machine } = need;
    if (machine === '' || machine === thisMac || machine === mac) {
        machine = mac;
    } else if (!machined.test(machine) || others.includes(machine)) {
        return undefined;
    }
    return identified({
        check: plain(need.check),
        cleared: false,
        from: mac,
        machine,
        repair: plain(need.repair),
        says: plain(need.says),
        tone: need.tone === bad ? bad : warn,
        unread: need.unread,
    });
}

// invariant: what another Mac said of a machine outside its scope is dropped and counted, in one need of that Mac
// that names none of what it said and carries no call, so the count is seen and nothing it named reaches this Mac.
export function dropped(mac: string, count: number): Need {
    return identified({
        check: 'reported',
        cleared: false,
        from: mac,
        machine: mac,
        repair: `look at what runs on ${mac}: Spwn reports the needs of its own machines alone`,
        says: `${mac} reported ${String(count)} ${count === 1 ? 'need' : 'needs'} about a machine that is not its own, and they are not listed`,
        tone: warn,
        unread: false,
    });
}

// value: the check of what a device tried through the link.
export const link = 'link';

// invariant: a device that tried what is not its own is one `bad` need of this Mac, said by the name this Mac's book
// gives its key and the count of its frames. It names no call, no command and no path of what the device sent, and
// carries no call, so nothing the device chose reaches the list and nothing of it runs. Its words change with the
// count, so a need cleared is listed again at the next frame.
export function tried(device: string, frames: string): Need {
    const times = frames === '1' ? 'once' : `${frames} times`;
    return identified({
        check: link,
        cleared: false,
        from: thisMac,
        machine: thisMac,
        repair: `if ${device} is not a Mac of yours, forget it at this Mac: it reaches nothing from then on`,
        says: `${device} tried ${times} to reach what this Mac answers to itself alone, and nothing it sent ran`,
        tone: bad,
        unread: false,
    });
}

// value: the calls a need may carry, a closed list: the one call the needs brick knows to fix a need on this Mac.
// Any other call is refused, whatever gives it.
export const fixes: readonly string[] = ['permissions.ask'];

// invariant: a need is fixed by a call only when this Mac read it and its call is one of the closed list; anything
// else is refused before anything runs.
export function runnable(need: Need): FailureError | undefined {
    if (need.from !== thisMac) {
        return farMode.of(`${need.id}: read on ${need.from}`);
    }
    if (need.fix === undefined || !fixes.includes(need.fix.call)) {
        return byHand.of(`${need.id}: ${need.repair}`);
    }
    return undefined;
}
