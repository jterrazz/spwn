import type { Meta } from '../../../../kernel/call/call.ts';
import type { Context } from '../../../../kernel/confirmation/context.ts';
import { held } from '../../../../kernel/failure/failure.ts';
import { noMachine } from '../../../host/modes.ts';
import type { Parts } from './parts.ts';
import { aimed } from './standing.ts';

// value: a machine that is not there, which is another than any made since.
const none = 'none';

// invariant: whose answer a kept read gives is the creation of the machine it names, so a machine deleted and made again
// under its name is another, for every read that takes one. It starts no program: the creation is in the memory.
export function holderOf(
    creation: Parts['creation'],
): (read: Meta) => (context: Context, raw: string) => Promise<string | undefined> {
    return (read) => async (context, raw) => {
        const machine = aimed(read, raw);
        try {
            return machine === '' ? '' : await creation(context, machine);
        } catch (error) {
            return held(error)?.mode.code === noMachine.code ? none : undefined;
        }
    };
}
