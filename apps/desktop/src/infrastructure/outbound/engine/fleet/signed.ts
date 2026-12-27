import type { Account } from '../../../../application/fleet/exposed.ts';
import type { Ran } from '../../../../application/fleet/gateway.ts';
import { boolOf, everyOf, listOf, textOf } from './asked.ts';

// invariant: a machine is said signed in only on the word of the engine, which read it there after the sign-in
// invariant: (packages/extensions/machines/accounts/README.md); an answer of another shape is no sign-in.
export function signInOf(service: string, said: string, answer: unknown): Ran {
    const who = textOf(answer, 'who') ?? '';
    if (listOf(answer, 'session') !== undefined) {
        return { kind: 'refused', said: `Sign in to ${service} from a terminal on ${said}.` };
    }
    return textOf(answer, 'label') === undefined
        ? { kind: 'refused', said: `Who is signed in to ${service} on ${said} could not be read.` }
        : {
              kind: 'done',
              said: `${said} is signed in to ${service}${who === '' ? '' : ` as ${who}`}`,
          };
}

// value: the sentence of a sign-in, by the state accounts.list says (packages/extensions/machines/accounts/internal/domain/signin.ts).
function signedOf(state: string, who: string): string | undefined {
    if (state === 'signed-in') {
        return who === '' ? 'Signed in' : `Signed in as ${who}`;
    }
    return {
        expired: 'Its sign-in expired',
        'signed-out': 'Signed out',
        unread: 'Could not be read',
    }[state];
}

function accountOf(value: unknown): Account | undefined {
    const [id, name, state, who] = ['provider', 'label', 'state', 'who'].map((key) =>
        textOf(value, key),
    );
    const absent = state === 'unread' && boolOf(value, 'absent') === true;
    const read = state === undefined ? undefined : signedOf(state, who ?? '');
    const said = absent ? `${name ?? ''} is not installed on this machine` : read;
    return id === undefined || name === undefined || said === undefined
        ? undefined
        : {
              id,
              name,
              said,
              signedIn: state === 'signed-in',
              ...(boolOf(value, 'terminal') === true ? { terminal: true } : {}),
              ...(state === 'unread' ? { unknown: true } : {}),
              ...(absent ? { absent } : {}),
          };
}

// value: the sign-ins of a machine as accounts.list answers them (packages/extensions/machines/accounts/contract/signins.ts, `signIns`).
export function accountsOf(answer: unknown): readonly Account[] | undefined {
    return everyOf(listOf(answer, 'signins'), accountOf);
}
