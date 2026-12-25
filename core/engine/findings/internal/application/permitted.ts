import { thisMac } from '../../../../extension/machine.ts';
import type { Context } from '../../../../kernel/confirmation/context.ts';
import { bad, warn } from '../domain/rank.ts';
import type { Draft } from '../domain/rank.ts';
import type { Permission } from './gateway/mac.ts';
import type { Given } from './judging.ts';
import { drafted } from './reading.ts';
import type { Read } from './reading.ts';

// value: the tone and the words of the need a permission raises by its state: refused, or never asked; none else.
function raised(permission: Permission): readonly [tone: string, says: string] | undefined {
    switch (permission.state) {
        case 'missing': {
            return [
                bad,
                `${permission.name} is refused to Spwn, which needs it: ${permission.reason}`,
            ];
        }
        case 'not-asked': {
            return [
                warn,
                `${permission.name} was never asked of this Mac, and Spwn needs it: ${permission.reason}`,
            ];
        }
        default: {
            return undefined;
        }
    }
}

function needOf(permission: Permission): readonly Draft[] {
    const said = raised(permission);
    if (!permission.required || said === undefined) {
        return [];
    }
    const [tone, says] = said;
    return [
        {
            check: 'permissions',
            cleared: false,
            fix: { arguments: { permission: permission.name }, call: 'permissions.ask' },
            from: thisMac,
            machine: thisMac,
            repair: `give it in System Settings, ${permission.place}, or press Ask`,
            says,
            tone,
            unread: false,
        },
    ];
}

// invariant: a permission raises a need only from what it was read to be: one the work needs that this Mac refused is
// `bad`, one macOS never asked is `warn`, each fixed by asking it here; a list that cannot be read is a need.
export async function permitted(context: Context, mac: Given | undefined): Promise<Read> {
    if (mac === undefined) {
        return { at: Number.POSITIVE_INFINITY, drafts: [] };
    }
    return await drafted(thisMac, 'permissions', {
        drawn: (permissions) => permissions.flatMap((permission) => needOf(permission)),
        word: async () => await mac.permissions(context),
    });
}
