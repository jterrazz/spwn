import { withCancel } from '../../../../../kernel/confirmation/context.ts';
import type { Context } from '../../../../../kernel/confirmation/context.ts';
import { failedWords } from '../../../../../kernel/secret/address.ts';
import { notMade, rootRefused, tooLong } from '../../../contract/errors.ts';
import type { KernelClock } from '../../../contract/kernel.ts';
import type { Command, Ran } from '../../../contract/local.ts';
import type { Admin, Authorized, GuestRun, RootPort } from '../../../contract/root.ts';
import { argv, authorized, sound } from './steps.ts';

// value: the clock a guest's root steps are bounded by: the time of the wall, and a timer to a time of it.
export type Bounding = Pick<KernelClock, 'now' | 'timer'>;

// value: the longest a root step runs in a guest, thirty minutes: no guard runs there to end what it started, so the
// step's run is ended at its bound (DECISIONS, the engine checkpoint's finding 8, a residue named for beta 1.0).
const bound = 30 * 60 * 1000;

// invariant: a root step in a guest runs until its bound at most: past it, the step's run is ended by its context and
// the step is refused as `system.too-long`, whatever the run then answers. What it started in the guest may outlive
// it, since no guard runs there.
async function bounded(
    context: Context,
    step: { readonly clock: Bounding; readonly command: Command; readonly name: string },
    running: (context: Context) => Promise<Ran>,
): Promise<Ran> {
    const { clock, command } = step;
    const [stepping, end] = withCancel(context);
    const timer = async (): Promise<'bound'> => {
        await clock.timer(clock.now() + bound, stepping.signal);
        return 'bound';
    };
    const ran = running(stepping);
    try {
        const first = await Promise.race([ran, timer()]);
        if (first !== 'bound') {
            return first;
        }
        if (context.signal.aborted) {
            return await ran;
        }
        end();
        const words = failedWords([command.program, ...(command.args ?? [])]);
        throw tooLong.of(`${step.name}: ${words}, past 30 minutes`);
    } finally {
        end();
    }
}

// invariant: sudo that refuses a step runs nothing of it, answers 1 and says why itself. The step is then refused in
// words that name the rule to look at: one that allows `apt-get` alone does not cover the words Spwn runs it by. A
// program sudo did not find is no refusal of its rule: the step failed, and sudo's words say what is missing.
function refusedBySudo(name: string, command: Command, ran: Ran): void {
    const lines = ran.errors.trim().split('\n');
    const last = lines.at(-1) ?? '';
    const sudo =
        ran.exit === 1 && ran.output === '' && lines.every((one) => one.startsWith('sudo: '));
    if (sudo && !/resolve host|command not found$/iu.test(last)) {
        const words = failedWords([command.program, ...(command.args ?? [])]);
        throw rootRefused.of(
            `${name}: ${words}: ${last}. The sudo rule of this machine has to allow every command without a password (NOPASSWD: ALL). One for apt-get alone does not cover this step`,
        );
    }
}

// invariant: a command is its program and its words behind `sudo -n --`, run in the guest, bounded; what the guest's
// run does not carry, a folder and an environment, it is not given. Once ended, nothing runs.
function guestRoot(
    given: { readonly clock: Bounding; readonly name: string; readonly run: GuestRun },
    steps: readonly Admin[],
): Authorized {
    const { clock, name, run } = given;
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
            const ran = await bounded(
                context,
                { clock, command, name },
                async (stepping) => await run(stepping, argv(command, 'sudo', '-n'), command.input),
            );
            refusedBySudo(name, command, ran);
            return ran;
        },
    };
}

// value: root in a guest Spwn made, whose user `admin` is locked down and runs `sudo -n` asking nothing: the engine runs
// it there itself, over the machine's own run. `made` is what the record the host keeps of the machine says: Spwn made
// it.
export class Guest implements RootPort {
    readonly #clock: Bounding;
    readonly #made: boolean;
    readonly #name: string;
    readonly #run: GuestRun | undefined;

    constructor(name: string, made: boolean, run: GuestRun | undefined, clock: Bounding) {
        this.#clock = clock;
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
        return await Promise.resolve(
            guestRoot({ clock: this.#clock, name: this.#name, run: this.#run }, steps),
        );
    }
}
