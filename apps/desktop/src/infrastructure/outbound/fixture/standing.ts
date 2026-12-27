import type { Standing } from '../../../application/fleet/exposed.ts';
import type { Served } from '../../../application/fleet/read.ts';
import { UNSERVED } from '../../../application/fleet/read.ts';
import { fileOf } from './checks.ts';
import { EXTENSIONS } from './found.ts';
import type { Mutable } from './state.ts';

const DEFAULT = 'on';

// value: how an extension stands on a place of the demo: on by default, off by the Machinefile of a bench that signs in
// value: to nothing, a server where one is kept, or as it was turned there; an away device answers nothing.
export function standingOf(state: Mutable, id: string, place: string): Served<Standing> {
    const raw = state.machines[place];
    const extension = EXTENSIONS.find((one) => one.id === id);
    if (raw === undefined || extension === undefined || raw.reach === 'away') {
        return UNSERVED;
    }
    if (extension.hostOnly === 1 && raw.kind === 'vm') {
        return { state: 'absent' };
    }
    if (id === 'servers') {
        return state.servers.has(place)
            ? { default: 'off', from: 'switch', own: 'on', state: 'on' }
            : { default: 'off', from: 'default', state: 'off' };
    }
    if (id === 'accounts' && raw.mf === 'bench') {
        return { default: DEFAULT, file: fileOf(raw.mf).file, from: 'file', state: 'off' };
    }
    const own = state.turned[`${id}:${place}`];
    return own === undefined
        ? { default: DEFAULT, from: 'default', state: DEFAULT }
        : { default: DEFAULT, from: 'switch', own, state: own };
}
