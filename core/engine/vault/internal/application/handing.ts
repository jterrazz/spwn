import { asReading } from '../../../../kernel/confirmation/context.ts';
import type { Context } from '../../../../kernel/confirmation/context.ts';
import { hold } from '../../../../kernel/secret/value.ts';
import type { Value } from '../../../../kernel/secret/value.ts';
import { notGranted, unfit, unproved, unreached } from '../../contract/modes.ts';
import { grantee } from '../domain/book.ts';
import type { Book } from '../domain/book.ts';
import { ending, giving, looking, reasons, taking } from '../domain/placing.ts';
import { living, standing } from './access.ts';
import type { Machines } from './access.ts';
import type { Guests } from './gateway/guests.ts';
import type { Items } from './items.ts';
import { whenOf } from './told.ts';

// value: how long a machine is given to answer each command of the vault, in milliseconds.
const patience = 10_000;

const encoder = new TextEncoder();

// value: why a machine that started holds no secret yet, while the owner has a question of the vault to answer.
export const waiting = 'a question of the vault waits for your answer at this Mac';

// value: what the command that writes a secret reads: the value, then what says it came whole.
function framed(value: Value): Value {
    const plain = value.reveal() ?? new Uint8Array();
    const end = encoder.encode(ending);
    const whole = new Uint8Array(plain.length + end.length);
    whole.set(plain);
    whole.set(end, plain.length);
    const input = hold(String(value), whole);
    plain.fill(0);
    whole.fill(0);
    return input;
}

// value: the road of a secret from this Mac's keychain to the memory of a machine, and back out of it.
export class Handing {
    readonly #given: Machines & { readonly guests: Guests };
    readonly #items: Items;

    constructor(given: Machines & { readonly guests: Guests }, items: Items) {
        this.#given = given;
        this.#items = items;
    }

    // invariant: a machine is told apart from one that only stands under its name before anything is asked of it.
    async #proved(context: Context, machine: string): Promise<void> {
        const proved = await this.#given.guests.proved(context, machine).catch(() => false);
        if (!proved) {
            throw unproved.of(machine);
        }
    }

    // invariant: a command is answered by its status alone. Neither what the machine wrote nor the words of a failure to run
    // it are said, since either could hold what it was handed.
    async #run(
        context: Context,
        machine: string,
        command: readonly string[],
        input?: Value,
    ): Promise<void> {
        const status = await this.#given.guests
            .run(asReading(context, patience), machine, command, input)
            .catch(() => undefined);
        if (status === 0) {
            return;
        }
        const reason = status === undefined ? undefined : reasons.get(status);
        throw reason === undefined ? unreached.of(machine) : unfit.of(`${machine}: ${reason}`);
    }

    // value: whether the machine runs, once it is known fit to hold a secret; one that is stopped is asked as it starts.
    async fit(context: Context, machine: string): Promise<boolean> {
        const { guests } = this.#given;
        await this.#proved(context, machine);
        if ((await guests.system(context, machine)) !== 'linux') {
            throw unfit.of(`${machine}: it does not run Linux`);
        }
        if (await guests.stopped(context, machine)) {
            return false;
        }
        await this.#run(context, machine, looking);
        return true;
    }

    // invariant: a machine is judged again once the value is read, so one replaced meanwhile is handed nothing; and the
    // vault's own copies are overwritten whatever happened.
    async hand(context: Context, secret: string, creation: string): Promise<void> {
        const machine = grantee(creation);
        const value = await this.#items.open(context, secret);
        let input: undefined | Value;
        try {
            if ((await living(this.#given, context, machine)) !== creation) {
                throw notGranted.of(`${secret} to ${machine}`);
            }
            await this.#proved(context, machine);
            input = framed(value);
            await this.#run(context, machine, giving(secret), input);
        } finally {
            value.wipe();
            input?.wipe();
        }
    }

    // value: every secret the book grants to the machine that stands there, handed in turn; why the first one that failed did.
    async handAll(
        context: Context,
        machine: string,
        read: () => Promise<Book>,
    ): Promise<string | undefined> {
        const failed: unknown[] = [];
        try {
            const book = await read();
            const names = book.names(machine);
            const creation = names ? await living(this.#given, context, machine) : '';
            for (const secret of book.grantedTo(creation)) {
                await this.hand(context, secret, creation).catch((error: unknown) => {
                    failed.push(error);
                });
            }
        } catch (error) {
            failed.push(error);
        }
        return failed.length === 0 ? undefined : whenOf(failed[0]);
    }

    // value: the machines of those whose copy could not be taken back: one gone or stopped holds none, its memory went with it.
    async takeBack(
        context: Context,
        secret: string,
        creations: readonly string[],
    ): Promise<readonly string[]> {
        const left: string[] = [];
        for (const creation of creations) {
            const machine = grantee(creation);
            try {
                const lives = (await standing(this.#given, context, machine)) === creation;
                if (lives && !(await this.#given.guests.stopped(context, machine))) {
                    await this.#proved(context, machine);
                    await this.#run(context, machine, taking(secret));
                }
            } catch {
                left.push(machine);
            }
        }
        return left;
    }
}
