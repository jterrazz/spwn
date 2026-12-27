import { withCancel } from '../../../../../kernel/confirmation/context.ts';
import type { Context } from '../../../../../kernel/confirmation/context.ts';
import type { Said, Shell } from '../../application/gateway/guest.ts';
import type { Host } from './host.ts';

// value: what a command says when its machine stopped under it.
export const halted = 'the machine stopped before the command ended, so its connection was ended';

// invariant: the machine is watched while a command runs in it, so one Spwn knows stopped ends the command at once, and
// what is asked of its shell after, without waiting for the connection to fall silent. Only a list that was read and
// says the machine runs no more ends one: a list that could not be read is no proof, and the watch goes on.
export function attended(
    host: Pick<Host, 'open' | 'watch' | 'watchSignal'>,
    { context, name }: { readonly context: Context; readonly name: string },
    shell: Shell,
): Shell {
    let gone = false;
    const stopped = async (kept: Context): Promise<boolean> => {
        try {
            const opened = await host.open(kept);
            const guests = await opened.guests(kept);
            gone ||=
                !kept.signal.aborted && !guests.some((one) => one.name === name && one.running);
        } catch {
            return false;
        }
        return gone;
    };
    // value: the command's own end, or the machine's when it comes first.
    const watched = async (over: AbortController, running: Promise<Said>): Promise<Said> => {
        const kept: Context = { signal: over.signal, values: context.values };
        const look = async (): Promise<boolean> => {
            if (await stopped(kept)) {
                over.abort();
            }
            return false;
        };
        try {
            await host.watch(kept, look, host.watchSignal());
        } catch {
            return await running;
        }
        if (!gone) {
            return await running;
        }
        await shell.close();
        throw new Error(halted);
    };
    return {
        close: shell.close,
        run: async (asked, words, input) => {
            if (gone) {
                throw new Error(halted);
            }
            const [within, cut] = withCancel(asked);
            const over = new AbortController();
            const running = shell.run(within, words, input);
            try {
                return await Promise.race([running, watched(over, running)]);
            } finally {
                over.abort();
                if (gone) {
                    cut();
                }
            }
        },
    };
}
