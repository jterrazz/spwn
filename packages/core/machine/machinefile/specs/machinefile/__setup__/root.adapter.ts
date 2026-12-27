import {
    rootKept,
    rootRefused,
    rootUnsupervised,
    tooLong,
} from '../../../../../engine/system/contract/errors.ts';
import type { Command } from '../../../../../engine/system/contract/local.ts';
import type { Admin, Authorized, RootPort } from '../../../../../engine/system/contract/root.ts';
import type { Context } from '../../../../../kernel/confirmation/context.ts';

function said(command: Command): string {
    return [command.program, ...(command.args ?? [])].join(' ');
}

// value: the port of root of the proofs: it keeps what it was asked, refuses a plan that installs `refuse`, and
// cannot give back the rights of one that installed `keep`. Told to, it acts the moment it authorizes, and a command it
// is told is answered as a step whose guard was killed, or as one that ran past its bound in a guest.
export class Held implements RootPort {
    readonly asked: string[][] = [];
    readonly ran: string[] = [];
    ended = 0;
    authorized: (() => void) | undefined;
    unsupervised = '';
    tooLong = '';

    readonly port = async (): Promise<RootPort> => await Promise.resolve(this);

    readonly authorize = async (
        _context: Context,
        steps: readonly Admin[],
    ): Promise<Authorized> => {
        const asked = steps.map((step) => `${step.does} (${said(step.command)})`);
        this.asked.push(asked);
        if (asked.includes('admin: install refuse as root (apt-get install refuse)')) {
            throw rootRefused.of('the owner');
        }
        this.authorized?.();
        return await Promise.resolve({
            end: async () => {
                this.ended += 1;
                if (this.ran.includes('apt-get install keep')) {
                    throw rootKept.of('/usr/bin/sudo');
                }
                await Promise.resolve();
            },
            run: async (_ran: Context, command: Command) => {
                this.ran.push(said(command));
                if (said(command) === this.unsupervised) {
                    throw rootUnsupervised.of(command.program);
                }
                if (said(command) === this.tooLong) {
                    throw tooLong.of(command.program);
                }
                return await Promise.resolve({ errors: '', exit: 0, output: 'as root' });
            },
        });
    };
}
