import type { Decided } from './chosen.ts';
import { word } from './chosen.ts';

// value: a turn as it is foretold: the extension, the machine, what it becomes, what it is now, none when that could not
// be read, and whether it lets something go as it turns off.
export type Turning = {
    readonly lets: boolean;
    readonly machine: string;
    readonly name: string;
    readonly now: boolean | undefined;
    readonly on: boolean;
};

const by: Record<Decided['from'], string> = {
    all: 'the choice for every machine',
    default: 'the default',
    file: 'the file it follows',
    switch: 'its own choice',
};

// value: what decided an extension, as a sentence names it.
export function deciding(from: Decided['from']): string {
    return by[from];
}

function changes(machine: string, on: boolean): readonly string[] {
    return on
        ? [`its pages, calls, jobs and checks come back on ${machine}`]
        : [
              `its pages, calls, jobs and checks stop on ${machine}, and on no other machine`,
              'it lets go of what it keeps alive there; nothing it holds is deleted',
          ];
}

// value: what turning an extension on or off on one machine does there, or that nothing changes.
export function turningOf({ lets, machine, name, now, on }: Turning): readonly string[] {
    if (now === on) {
        const again =
            !on && lets
                ? ['it is asked again to let go of anything it still keeps alive there']
                : [];
        return [`${name} is already ${word(on)} on ${machine}`, ...again];
    }
    const unread =
        now === undefined
            ? [
                  `the switch of ${name} on ${machine} could not be read: it is written again, ${word(on)}`,
              ]
            : [];
    return [...unread, ...changes(machine, on)];
}

// value: what removing the choice of one machine does there: what it goes back to, and what comes back or stops.
export function removalOf(turning: Turning, next: Decided, chosen: boolean): readonly string[] {
    const { machine, name, now } = turning;
    if (!chosen) {
        return [
            `no choice of ${name} was made for ${machine}: it stays ${word(next.on)}, by ${deciding(next.from)}`,
        ];
    }
    return [
        `${name} goes back to ${deciding(next.from)} on ${machine}: ${word(next.on)}`,
        ...(now === next.on ? [] : changes(machine, next.on)),
    ];
}

// value: what a choice for every machine does on one it changes: what a turn of that machine says, in one line.
export function widelyTurned({ machine, name, now, on }: Turning): string {
    const does = on
        ? 'its pages, calls, jobs and checks come back there'
        : 'its pages, calls, jobs and checks stop there, and it lets go of what it keeps alive there; nothing it holds is deleted';
    const unread = now === undefined ? 'what stood there could not be read; ' : '';
    return `${machine}: ${name} turns ${word(on)}: ${unread}${does}`;
}
