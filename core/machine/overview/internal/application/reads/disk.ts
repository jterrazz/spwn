import { day, shaped } from './reading.ts';
import type { Answered, Reading } from './reading.ts';

// invariant: the Mac that made the backup resolves its wall time with the offset at that date.
// Only a timestamp reaches date, and -j prevents it from setting the clock.
const latestBackup = [
    'unset TZ',
    'path=$(/usr/bin/tmutil latestbackup) || { code=$?; echo "$path"; exit "$code"; }',
    `path=\${path%/}`,
    `stamp=\${path##*/}`,
    `stamp=\${stamp%.backup}`,
    'case "$stamp" in',
    '    *[!0-9-]*) echo "$path"; exit 1 ;;',
    '    ????-??-??-??????) /bin/date -j -f "%Y-%m-%d-%H%M%S" "$stamp" "+%Y-%m-%dT%H:%M:%S%z" ;;',
    '    *) echo "$path"; exit 1 ;;',
    'esac',
].join('\n');

function stampOf(output: string): Date | undefined {
    if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}[+-]\d{4}$/u.test(output)) {
        return;
    }
    const taken = new Date(output);
    return Number.isNaN(taken.getTime()) ? undefined : taken;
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
        ['/bin/sh', '-c', latestBackup],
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
        if (
            latest?.exit === 1 &&
            latest.output.includes('Failed to find any backups found for current machine')
        ) {
            return 'no backup yet';
        }
        return neverBacked(latest, destination) ? 'never' : undefined;
    },
};

const under = /^under-(?<percent>[1-9]\d?)$/u;

// value: the check of the room a disk has left, by its name.
export const used = 'disk-used';

// outside: `df -P` prints one line per disk after its head, whose fifth field is the share used, as `63%`.
// invariant: the home is named by the shell named from the root, never a `sh` the PATH finds first: a read runs before
// any consent.
export const diskUsed: Reading = {
    accepts: shaped(under, 'a share of the disk, as `under-80`'),
    asks: [['/bin/sh', '-c', 'df -P "$HOME"']],
    meets: (have, want) =>
        Number.parseInt(have, 10) < Number.parseInt(under.exec(want)?.groups?.percent ?? '', 10),
    value: ([disk]) => {
        const share = (disk?.output ?? '').trim().split('\n').at(1)?.trim().split(/\s+/u).at(4);
        return disk?.exit === 0 && share !== undefined && /^\d+%$/u.test(share) ? share : undefined;
    },
};
