import type { Ran } from '../../../../application/fleet/gateway.ts';
import { listOf, textOf } from './asked.ts';

// invariant: a machine is said signed in only on the word of the engine, which read it there after the sign-in
// invariant: (extensions/accounts/README.md); an answer of another shape is no sign-in.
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
