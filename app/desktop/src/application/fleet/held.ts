import type { Call } from './model.ts';
import { plural } from './said.ts';
import type { Said, View } from './viewed.ts';
import { deviceName, placed, plain, text } from './viewed.ts';

const termOf = (term: string): string =>
    term.endsWith('h') ? plural(Number(term.slice(0, -1)), 'hour') : term;

export function heldAwake(call: Call, view: View): Said {
    const device = text(call, 'device');
    return plain(device, {
        body: 'It will not sleep when idle before then. You can stop it sooner from here.',
        title: `Keep ${deviceName(view, device)} awake for ${termOf(text(call, 'for'))}?`,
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

// invariant: the words promise what the extension does today, a mark and a check, and nothing it only plans.
export function madeServer(call: Call, view: View): Said {
    const id = text(call, 'machine');
    const name = placed(view, id).machine?.name ?? deviceName(view, id);
    return plain(
        id,
        {
            body: 'Spwn marks it as a server and says here whether it answers. It does not start it, restart it or open it to anyone.',
            title: `Make ${name} a server?`,
            verb: 'Make it a server',
        },
        { typed: id },
    );
}
