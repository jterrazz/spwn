import type { Call } from './model.ts';
import type { Said, View } from './viewed.ts';
import { deviceName, placed, plain, text } from './viewed.ts';

// value: how long a device may be kept awake, as the act takes it (packages/extensions/machines/awake/contract/awake.ts: 1m to 24h, or
// value: `until` an hour of its clock) and as a person says it. No term is without end: a day is the longest.
export const TERMS: readonly (readonly [term: string, said: string])[] = [
    ['1h', 'for 1 hour'],
    ['4h', 'for 4 hours'],
    ['until 0:00', 'until midnight'],
    ['24h', 'for 24 hours'],
];

const termOf = (term: string): string => TERMS.find(([one]) => one === term)?.[1] ?? term;

export function heldAwake(call: Call, view: View): Said {
    const device = text(call, 'device');
    return plain(device, {
        body: 'It will not sleep when idle before then. You can stop it sooner from here.',
        title: `Keep ${deviceName(view, device)} awake ${termOf(text(call, 'for'))}?`,
        verb: 'Keep awake',
    });
}

export function letSleep(call: Call, view: View): Said {
    const device = text(call, 'device');
    return plain(device, {
        body: 'It may sleep when idle; its running machines pause while it sleeps.',
        title: `Stop keeping ${deviceName(view, device)} awake?`,
        verb: 'Stop keeping awake',
    });
}

// invariant: the words promise what the extension does today, and say the one way to leave the machine stopped.
export function madeServer(call: Call, view: View): Said {
    const id = text(call, 'machine');
    const name = placed(view, id).machine?.name ?? deviceName(view, id);
    return plain(
        id,
        {
            body: 'While Spwn is open, it starts this machine when Spwn opens and when it stops by itself. To leave it stopped, press Stop here: a shutdown from inside the machine counts as stopping by itself. It opens it to no one.',
            title: `Make ${name} a server?`,
            verb: 'Make it a server',
        },
        { typed: name },
    );
}

// invariant: only the yes is taken back: the machine is not stopped, and the mark its Machinefile gives it stays there.
export function letGo(call: Call, view: View): Said {
    const id = text(call, 'machine');
    const name = placed(view, id).machine?.name ?? deviceName(view, id);
    return plain(id, {
        body: 'This does not stop it. When it stops, Spwn leaves it stopped, even when Spwn opens. Its Machinefile still makes it a server, and Spwn asks you again before keeping it running.',
        title: `Stop keeping ${name} running?`,
        verb: 'Stop keeping it running',
    });
}
