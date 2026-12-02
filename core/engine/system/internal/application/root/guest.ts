import type { Context } from '../../../../../kernel/confirmation/context.ts';
import { notMade, rootRefused } from '../../../contract/errors.ts';
import type { Admin, Authorized, GuestRun, RootPort } from '../../../contract/root.ts';
import { argv, authorized, sound } from './steps.ts';

// invariant: a command is its program and its words behind `sudo -n --`, run in the guest; what the guest's run does
// not carry, a folder and an environment, it is not given. Once ended, nothing runs.
function guestRoot(run: GuestRun, steps: readonly Admin[]): Authorized {
    let ended = false;
    return {
        end: async () => {
            ended = true;
            await Promise.resolve();
        },
        run: async (context, command) => {
            if (ended || !authorized(steps, command)) {
                throw rootRefused.of(command.program);
            }
            return await run(context, argv(command, 'sudo', '-n'));
        },
    };
}

// value: root in a guest Spwn made, whose user `admin` is locked down and runs `sudo -n` asking nothing: the engine runs
// it there itself, over the machine's own run. `made` is what the record the host keeps of the machine says: Spwn made
// it.
export class Guest implements RootPort {
    readonly #made: boolean;
    readonly #name: string;
    readonly #run: GuestRun | undefined;

    constructor(name: string, made: boolean, run: GuestRun | undefined) {
        this.#made = made;
        this.#name = name;
        this.#run = run;
    }

    // invariant: whether Spwn made a machine is read from a record the host keeps, never from anything inside the
    // guest, which the guest itself could write. A guest that record does not say Spwn made, and one with no record,
    // are refused before anything runs; one Spwn made is asked nothing, since its `sudo -n` asks no one.
    async authorize(_context: Context, steps: readonly Admin[]): Promise<Authorized> {
        if (!this.#made || this.#run === undefined) {
            throw notMade.of(this.#name);
        }
        sound(steps);
        return await Promise.resolve(guestRoot(this.#run, steps));
    }
}
