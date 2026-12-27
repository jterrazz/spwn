import type { Marked, Plan } from '../../../../kernel/call/meta.ts';
import type { Context } from '../../../../kernel/confirmation/context.ts';
import type { Entry, ForgetInput, PairInput } from '../../contract/device.ts';
import { ambiguous, duplicate, unknown } from '../../contract/modes.ts';
import { Book, maxGeneration, next } from '../domain/book.ts';
import { channels, named, publicOf, read } from '../domain/key.ts';
import type { Crypto } from '../domain/key.ts';
import { seenOf } from './shown.ts';
import type { Given, Standing, Trust } from './trust.ts';

// value: the step of a plan whose act makes this Mac's key.
const makesKey = "make this Mac's key, which it does not hold yet";

// value: a moment as Go's `time.RFC3339` writes it in UTC, truncated to the second.
function rfc3339(moment: Date): string {
    return `${moment.toISOString().slice(0, 19)}Z`;
}

// value: what the owner is asked to let in: the device, its key's fingerprint and its channels.
function letting(entry: Entry): string {
    return `let ${entry.name} (${entry.fingerprint}) into this Mac by ${entry.channels.join(', ')}`;
}

// value: what a pairing does to a list another program changed, none for a list as this Mac left it: it starts again,
// and every device it names is let go, each by its name.
function restarting({ book, changed }: Standing): readonly string[] {
    if (!changed) {
        return [];
    }
    const names = book.devices.map((one) => one.name);
    const gone =
        names.length === 0
            ? 'no device can be read on it'
            : `${String(names.length)} on it let go: ${names.join(', ')}`;
    return [`start the list of devices again, since it was changed outside Spwn, ${gone}`];
}

// invariant: the sheet of a pairing says all the owner accepts by it, a list that starts again first.
export function asking({ entry, standing }: Admitting): string {
    return [...restarting(standing), letting(entry)].join('; ');
}

// value: what a pairing is about, for the word that answers it.
export function pairSeen(crypto: Crypto, pairing: Admitting): Marked {
    return seenOf(crypto, pairing.entry.name, asking(pairing));
}

// value: a pairing before its owner is asked: the book it would write, the entry it adds, the book as it stands, and
// whether this Mac holds a key yet.
export type Admitting = {
    readonly admitted: Book;
    readonly entry: Entry;
    readonly keyed: boolean;
    readonly standing: Standing;
};

// value: the generation a book paired over this standing takes, above its head's and its own.
export function generationAfter(standing: Standing): bigint {
    const book =
        standing.book.generation < maxGeneration ? standing.book.generation : maxGeneration;
    return next(standing.head.generation > book ? standing.head.generation : book);
}

// value: the entry a pairing would add to the book, over the book it would be added to, or the refusal it would
// meet before the owner is asked: a name, a key or a channel that is not one, a name taken, a book unchecked. This
// Mac's key is looked for, and never made here.
export async function admitting(
    given: Given,
    trust: Trust,
    context: Context,
    input: PairInput,
): Promise<Admitting> {
    named(input.name);
    const fingerprint = read(given.crypto, input.key, input.name);
    const chosen = channels(input.channels, given.families());
    const line = await trust.kept(context);
    const own = line === undefined ? undefined : publicOf(given.crypto, line);
    const standing = await trust.stand(context);
    if (standing.unchecked !== undefined) {
        throw standing.unchecked.of(input.name);
    }
    if (await given.routes.has(context, input.name)) {
        throw duplicate.of(input.name);
    }
    const base = standing.changed ? new Book(given.crypto) : standing.book;
    const entry: Entry = {
        name: input.name,
        fingerprint,
        channels: chosen,
        added: rfc3339(given.clock.now()),
        seal: '',
    };
    const admitted = base.admit(entry, own?.fingerprint ?? '', own?.point);
    return { admitted, entry, keyed: line !== undefined, standing };
}

// invariant: the plan of a pairing is refused where the pairing would be before it asks, says the key's fingerprint
// and every channel it would open, and never asks the owner nor makes this Mac's key. A book another program changed
// starts again, so the plan says it first, with every device let go.
export async function pairPlan(
    given: Given,
    trust: Trust,
    context: Context,
    input: PairInput,
): Promise<Plan> {
    const pairing = await admitting(given, trust, context, input);
    const { entry, keyed, standing } = pairing;
    return {
        seen: pairSeen(given.crypto, pairing).seen,
        steps: [
            ...restarting(standing),
            ...(keyed ? [] : [makesKey]),
            'ask you at this Mac',
            letting(entry),
        ],
        writes: [
            ...(keyed ? [] : ["this Mac's key"]),
            'the list of paired devices',
            "its head in this Mac's keychain",
        ],
    };
}

// value: what asking for this Mac's key would do: make it when there is none, and nothing else.
export async function keyPlan(trust: Trust, context: Context): Promise<Plan> {
    const shows = 'show its public line and its fingerprint';
    return (await trust.kept(context)) === undefined
        ? { steps: [makesKey, shows], writes: ["this Mac's key"] }
        : { steps: ['find the key this Mac holds', shows], writes: [] };
}

type Taken = { readonly channels: readonly string[]; readonly left: Book };

// value: what a forgetting takes, none for a route alone, and what its person is asked about.
export type Forgetting = Marked & { readonly taken: Taken | undefined };

// value: what a forgetting would take: the route of a linked Mac, or a paired device and the book left without it.
export async function forgetting(
    given: Given,
    trust: Trust,
    context: Context,
    name: string,
): Promise<Forgetting> {
    const standing = await trust.stand(context);
    const paired = standing.book.devices.find((row) => row.name === name);
    if (await given.routes.has(context, name)) {
        if (paired !== undefined) {
            throw ambiguous.of(name);
        }
        const [route] = await given.routes.book.get(context, name);
        return {
            ...seenOf(given.crypto, name, `the way to ${route?.target ?? ''} goes`),
            taken: undefined,
        };
    }
    if (standing.unchecked !== undefined) {
        throw standing.unchecked.of(name);
    }
    if (standing.changed) {
        throw unknown.of(name);
    }
    const [rest, forgot] = standing.book.forget(name);
    if (!forgot) {
        throw unknown.of(name);
    }
    const { channels: opened = [], fingerprint = '' } = paired ?? {};
    return {
        ...seenOf(given.crypto, name, `${fingerprint} is let in by ${opened.join(', ')}`),
        taken: { channels: opened, left: rest.with(next(standing.head.generation)) },
    };
}

// value: the mark of what a forgetting would take, for the question that asks its name; none for a forgetting that will
// be refused, which its act says once the name is typed.
export async function forgetAsked(asked: Promise<Forgetting>): Promise<Marked> {
    const { seen } = await asked.catch(() => ({ seen: '' }));
    return { now: '', seen };
}

// invariant: the plan of a forgetting says which of the two it is, a route or an admission, and changes neither.
export async function forgetPlan(
    given: Given,
    trust: Trust,
    context: Context,
    input: ForgetInput,
): Promise<Plan> {
    const { seen, taken } = await forgetting(given, trust, context, input.device);
    const unchanged = 'SSH access is unchanged, on both sides';
    return taken === undefined
        ? {
              seen,
              steps: [`forget the way from this Mac to ${input.device}`, unchanged],
              writes: [`the address of ${input.device}`],
          }
        : {
              seen,
              steps: [
                  `stop ${input.device} from reaching this Mac by ${taken.channels.join(', ')}`,
                  'it is let in again only by a new pairing, asked at this Mac',
                  unchanged,
              ],
              writes: ['the list of paired devices', "its head in this Mac's keychain"],
          };
}
