import { day, shaped } from './reading.ts';
import type { Answered, Reading } from './reading.ts';

// outside: `tmutil latestbackup` prints the path of the last backup, named for its local time
// (`2026-10-26-101010.backup`); a Mac with no backup says `No machine directory found`, `No backups` or has no
// destination, which `tmutil destinationinfo` says as `No destinations configured`.
const backupStamp =
    /(?<year>\d{4})-(?<month>\d{2})-(?<date>\d{2})-(?<hour>\d{2})(?<minute>\d{2})(?<second>\d{2})(?:\.backup)?\/?$/u;

function stampOf(path: string): Date | undefined {
    const read = backupStamp.exec(path)?.groups;
    if (read === undefined) {
        return;
    }
    const part = (name: string): number => Number.parseInt(read[name] ?? '', 10);
    return new Date(
        part('year'),
        part('month') - 1,
        part('date'),
        part('hour'),
        part('minute'),
        part('second'),
    );
}

const within = /^within-(?<days>[1-9]\d*)-days$/u;

// value: whether `tmutil` said the Mac never made a backup: it ran, and it or its destinations said there is none.
function neverBacked(latest: Answered | undefined, destination: Answered | undefined): boolean {
    const said = `${latest?.output ?? ''}\n${destination?.output ?? ''}`;
    const none = ['No machine directory', 'No destinations', 'No backups'];
    return latest !== undefined && latest.exit !== 127 && none.some((one) => said.includes(one));
}

export const timeMachine: Reading = {
    accepts: shaped(within, 'a number of days, as `within-7-days`'),
    asks: [
        ['tmutil', 'latestbackup'],
        ['tmutil', 'destinationinfo'],
    ],
    meets: (have, want, at) => {
        const days = Number.parseInt(within.exec(want)?.groups?.days ?? '', 10);
        const taken = Date.parse(have);
        return !Number.isNaN(taken) && at.getTime() - taken <= days * day;
    },
    value: ([latest, destination]) => {
        const taken = latest?.exit === 0 ? stampOf(latest.output.trim()) : undefined;
        if (taken !== undefined) {
            return taken.toISOString();
        }
        return neverBacked(latest, destination) ? 'never' : undefined;
    },
};

const under = /^under-(?<percent>[1-9]\d?)$/u;

// outside: `df -P` prints one line per disk after its head, whose fifth field is the share used, as `63%`.
// invariant: the home is named by the shell named from the root, never a `sh` the PATH finds first: a read runs before
// any consent (plan amendment 204).
export const diskUsed: Reading = {
    accepts: shaped(under, 'a share of the disk, as `under-80`'),
    asks: [['/bin/sh', '-c', 'df -P "$HOME"']],
    meets: (have, want) =>
        Number.parseInt(have, 10) < Number.parseInt(under.exec(want)?.groups?.percent ?? '', 10),
    value: ([disk]) => {
        const used = (disk?.output ?? '').trim().split('\n').at(1)?.trim().split(/\s+/u).at(4);
        return disk?.exit === 0 && used !== undefined && /^\d+%$/u.test(used) ? used : undefined;
    },
};
