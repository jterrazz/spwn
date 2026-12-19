import type { Hypervisor } from '../../../application/gateway/engine.ts';
import type { Mac } from '../../../application/gateway/shell.ts';
import { UNREAD } from './granted.ts';
import type { Guided, State } from './granted.ts';

// value: the room a first machine takes on the disk of this Mac, in bytes, which the Guide asks of it: a macOS image of
// value: Tart unpacks to about 50 GB.
const ROOM = 50_000_000_000;

const GB = 1_000_000_000;

// invariant: the step that checks this Mac says what the shell read: a chip that is not Apple silicon first, since no
// invariant: machine runs there, then a disk with less than the room of a first machine, and "Not read" when nothing
// invariant: was read, never a check passed.
export function checked(mac: Mac | undefined): State {
    if (mac === undefined) {
        return UNREAD;
    }
    const free = `${String(Math.floor(mac.free / GB))} GB free`;
    if (mac.chip !== 'apple') {
        return ['bad', 'Not Apple silicon'];
    }
    if (mac.free < ROOM) {
        return ['warn', `${free}, ${String(ROOM / GB)} GB needed`];
    }
    return ['ok', `Apple silicon · ${free}`];
}

// value: what the step This Mac says of the hypervisor's copy, by the trust the engine read in it.
const HELD: Readonly<Record<Hypervisor['trust'], string>> = {
    'not-placed': 'its copy not placed yet',
    'not-read': 'its copy not read',
    trusted: 'trusted',
    untrusted: 'untrusted: Spwn will not run its copy',
};

// invariant: the step This Mac says the hypervisor as the engine read it, and "not read" while nothing answered; the
// invariant: reference's walk, which reads no engine, says nothing of it.
export function hypervised(detail: string, hypervisor: Guided['hypervisor']): string {
    if (hypervisor === undefined) {
        return detail;
    }
    if (hypervisor === 'unread') {
        return `${detail} Tart: not read.`;
    }
    const named =
        hypervisor.version === undefined
            ? hypervisor.name
            : `${hypervisor.name} ${hypervisor.version}`;
    return `${detail} Machines run on ${named}, ${HELD[hypervisor.trust]}.`;
}
