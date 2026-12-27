import { asReading } from '../../../../kernel/confirmation/context.ts';
import type { Context } from '../../../../kernel/confirmation/context.ts';
import { hold } from '../../../../kernel/secret/value.ts';
import type { Value } from '../../../../kernel/secret/value.ts';
import { notGranted, unfit, unproved, unreached } from '../../contract/modes.ts';
import type { Copy, Row } from '../../contract/vault.ts';
import { grantee } from '../domain/book.ts';
import type { Book } from '../domain/book.ts';
import {
    absent,
    ending,
    fileOf,
    giving,
    holding,
    looking,
    reasons,
    rooming,
    taking,
} from '../domain/placing.ts';
import { living, standing } from './access.ts';
import type { Machines } from './access.ts';
import type { Guests } from './gateway/guests.ts';
import type { Items } from './items.ts';
import { gone, kept, resting, unarrived, unknownYet, whenOf } from './told.ts';

// value: how long a machine is given to answer each command of the vault, in milliseconds.
const patience = 10_000;

// value: how long all the machines together are given to say what they hold, in milliseconds, since a person waits for the
// list.
export const glance = 5000;

// value: a limit that is over once its milliseconds passed, and ended before then once nothing waits for it.
export type Limit = { readonly end: () => void; readonly over: Promise<unknown> };

function limitOf(time: number): Limit {
    const { promise, resolve } = Promise.withResolvers<undefined>();
    const timer = setTimeout(() => {
        resolve(undefined);
    }, time);
    return {
        end: () => {
            clearTimeout(timer);
        },
        over: promise,
    };
}

// value: what a hand-over is given: the machines, what reaches them, and the time a list may take.
export type Road = Machines & {
    readonly guests: Guests;
    readonly limit?: ((time: number) => Limit) | undefined;
};

type Copies = Pick<Row, 'copies' | 'file'>;

// value: a secret, and the machines it is granted to now.
type Grants = { readonly machines: readonly string[]; readonly secret: string };

const encoder = new TextEncoder();

// value: why a machine that started holds no secret yet, while a change of the vault waits for the owner or for a machine.
export const waiting =
    'a change of the vault waits for your answer at this Mac, or for another machine';

// value: why a machine another device started holds no secret.
export const elsewhere =
    'another device asked for this start, and a secret goes only to a machine started at its own Mac';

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
    readonly #given: Road;
    readonly #items: Items;

    constructor(given: Road, items: Items) {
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
    // vault's own copies are overwritten whatever happened. Its folder is made as root before the value goes, and what became
    // of that step is read by the command that writes there, which refuses any other folder.
    async hand(context: Context, secret: string, creation: string): Promise<void> {
        const machine = grantee(creation);
        const value = await this.#items.open(context, secret);
        let input: undefined | Value;
        try {
            if ((await living(this.#given, context, machine)) !== creation) {
                throw notGranted.of(`${secret} to ${machine}`);
            }
            await this.#proved(context, machine);
            await this.#given.guests
                .rooted(asReading(context, patience), machine, rooming)
                .catch(() => undefined);
            input = framed(value);
            await this.#run(context, machine, giving(secret), input);
        } finally {
            value.wipe();
            input?.wipe();
        }
    }

    // value: every secret the book grants to the machine that stands there, handed in turn; why each one that failed did.
    // A start another device asked hands none of them, and says so.
    async handAll(
        context: Context,
        machine: string,
        read: () => Promise<Book>,
        far: boolean,
    ): Promise<string | undefined> {
        const failed: string[] = [];
        try {
            const book = await read();
            const names = book.names(machine);
            const creation = names ? await living(this.#given, context, machine) : '';
            const secrets = book.grantedTo(creation);
            if (far && secrets.length > 0) {
                return elsewhere;
            }
            for (const secret of secrets) {
                await this.hand(context, secret, creation).catch((error: unknown) => {
                    failed.push(whenOf(error));
                });
            }
        } catch (error) {
            failed.push(whenOf(error));
        }
        return unarrived(failed);
    }

    // value: why nothing is asked of a machine about its copies: it is stopped, or could not be proved; none for one to ask.
    async #quiet(context: Context, machine: string): Promise<string | undefined> {
        try {
            if (await this.#given.guests.stopped(context, machine)) {
                return resting;
            }
            await this.#proved(context, machine);
            return undefined;
        } catch {
            return unknownYet;
        }
    }

    // invariant: what became of a copy is read on the machine itself, by the file being there, and said not read when the
    // machine could not be proved or did not answer: never taken from the approval.
    async #copy(context: Context, secret: string, machine: string): Promise<string> {
        const status = await this.#given.guests
            .run(context, machine, holding(secret))
            .catch(() => undefined);
        if (status === 0) {
            return kept;
        }
        return status === absent ? gone : unknownYet;
    }

    // invariant: every copy is asked at once and one limit stands for them all, so a silent machine holds the list no longer
    // for ten secrets than for one; each machine is judged once.
    // value: the file of each secret and what became of each copy, in their order, none for one granted to no machine.
    async held(context: Context, grants: readonly Grants[]): Promise<readonly Copies[]> {
        const reading = asReading(context, glance);
        const limit = (this.#given.limit ?? limitOf)(glance);
        const over = async (): Promise<string> => {
            await limit.over;
            return unknownYet;
        };
        const late = over();
        const asked = new Set(grants.flatMap(({ machines }) => machines));
        const judged = new Map(
            [...asked].map((machine) => [machine, this.#quiet(reading, machine)] as const),
        );
        const read = async (secret: string, machine: string): Promise<Copy> => {
            const copy = async (): Promise<string> =>
                (await judged.get(machine)) ?? (await this.#copy(reading, secret, machine));
            return { machine, copy: await Promise.race([copy(), late]) };
        };
        try {
            return await Promise.all(
                grants.map(async ({ machines, secret }) =>
                    machines.length === 0
                        ? {}
                        : {
                              file: fileOf(secret),
                              copies: await Promise.all(
                                  machines.map(async (machine) => await read(secret, machine)),
                              ),
                          },
                ),
            );
        } finally {
            limit.end();
        }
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
