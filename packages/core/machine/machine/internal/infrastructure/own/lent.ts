import { steppingOf } from '../../../../../kernel/call/stepping.ts';
import type { Reach } from './lockdown.ts';

// value: the dial of a guest's sshd as every act of the engine makes it.
// invariant: the act lends the engine's turn while the guest is dialed and while it runs a command, so a guest that
// answers nothing holds no act on another machine.
export function reachOnLoan(reach: Reach): Reach {
    return async (context, address, fingerprint) =>
        await steppingOf(context)(async (inside) => {
            const shell = await reach(inside, address, fingerprint);
            return {
                close: async () => {
                    await shell.close();
                },
                run: async (running, words, input) =>
                    await steppingOf(running)(
                        async (within) => await shell.run(within, words, input),
                    ),
            };
        });
}
