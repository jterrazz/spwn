import type { Seen } from '../../../../kernel/call/call.ts';
import type { Plan } from '../../../../kernel/call/meta.ts';
import { keychain as service } from '../../../../kernel/configuration/place.ts';
import type { Context } from '../../../../kernel/confirmation/context.ts';
import { keepingApp } from '../../contract/uninstall.ts';
import { owned } from './owned.ts';
import { preferred, windowed } from './places.ts';
import { caches, command, inHome, keychained, state } from './uninstall.ts';
import type { Install } from './uninstall.ts';

// invariant: the word of an uninstall is asked for what will go: an app that will be kept is said to stay, and two copies
// refuse here as they refuse the run.
export async function uninstallSeen(context: Context, found: Install): Promise<Seen> {
    const { left } = await owned(context, found, inHome(found, command));
    return left.length === 0 ? '' : keepingApp;
}

// invariant: the plan of an uninstall is the uninstall said in its order, with what it may take away: a step takes the
// app or its command only where the writes name them, and an app kept is said. Whose the app is is all it reads.
export async function uninstallPlan(context: Context, found: Install): Promise<Plan> {
    const { left, own: install } = await owned(context, found, inHome(found, command));
    const writes: string[] = [];
    if (install.home !== undefined) {
        if (install.apps !== undefined) {
            writes.push(inHome(install, command));
        }
        writes.push(
            ...[state, caches, ...windowed, preferred].map((part) => inHome(install, part)),
        );
    }
    if (install.apps !== undefined) {
        writes.push(`${install.at}/${install.app}`);
    }
    if (install.unled !== undefined && install.his !== '') {
        writes.push(install.his);
    }
    writes.push(keychained);
    return {
        steps: [
            'refuse while Spwn is open',
            ...(install.apps === undefined
                ? []
                : ['take away the link of the command on PATH, only when it points into the app']),
            'take away the folder of what Spwn keeps for itself: its memory, its log and its socket',
            "take away Spwn's caches",
            'take away what the window of the app keeps in ~/Library',
            ...(install.apps === undefined ? [] : ['take away the app']),
            "take Spwn's block back from your ssh configuration, when it holds what Spwn wrote; say when it is left",
            `take away the items Spwn keeps in this Mac's keychain, under ${service}; say when they are left`,
            'leave the disks of your machines and your preferences, and say where they are',
            ...left.map(({ path, why }) => `leave ${path}: ${why}`),
        ],
        writes,
    };
}
