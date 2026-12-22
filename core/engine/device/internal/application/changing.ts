import type { Plan } from '../../../../kernel/call/meta.ts';
import type { Context } from '../../../../kernel/confirmation/context.ts';
import type { Entry, ForgetInput, PairInput } from '../../contract/device.ts';
import { ambiguous, duplicate, unchecked, unknown } from '../../contract/modes.ts';
import { Book, next } from '../domain/book.ts';
import { channels, named, publicOf, read } from '../domain/key.ts';
import type { Given, Standing, Trust } from './trust.ts';

// value: a moment as Go's `time.RFC3339` writes it in UTC, truncated to the second.
function rfc3339(moment: Date): string {
    return `${moment.toISOString().slice(0, 19)}Z`;
}

// value: what the owner is asked to let in: the device, its key's fingerprint and its channels.
export function letting(entry: Entry): string {
    return `let ${entry.name} (${entry.fingerprint}) into this Mac by ${entry.channels.join(', ')}`;
}

// value: the entry a pairing would add to the book, over the book it would be added to, or the refusal it would
// meet before the owner is asked: a name, a key or a channel that is not one, a name taken, a book unchecked.
export async function admitting(
    given: Given,
    trust: Trust,
    context: Context,
    input: PairInput,
): Promise<{
    readonly admitted: Book;
    readonly entry: Entry;
    readonly standing: Standing;
}> {
    named(input.name);
    const fingerprint = read(given.crypto, input.key, input.name);
    const chosen = channels(input.channels, given.families());
    const own = publicOf(given.crypto, await trust.own(context));
    const standing = await trust.stand(context);
    if (standing.unchecked) {
        throw unchecked.of(input.name);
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
    return { admitted, entry, standing };
}

// invariant: the plan of a pairing is refused where the pairing would be before it asks, says the key's fingerprint
// and every channel it would open, and never asks the owner. A book another program changed starts again, so the
// plan says every device on it is let go.
export async function pairPlan(
    given: Given,
    trust: Trust,
    context: Context,
    input: PairInput,
): Promise<Plan> {
    const { entry, standing } = await admitting(given, trust, context, input);
    const again = standing.changed
        ? [
              'start the list of devices again, letting go of every device on it: it was changed outside Spwn',
          ]
        : [];
    return {
        steps: ['ask you at this Mac', ...again, letting(entry)],
        writes: ['the list of paired devices', "its head in this Mac's keychain"],
    };
}

// value: what a forgetting would take: the route of a linked Mac, or a paired device and the book left without it.
export async function forgetting(
    given: Given,
    trust: Trust,
    context: Context,
    name: string,
): Promise<undefined | { readonly channels: readonly string[]; readonly left: Book }> {
    const standing = await trust.stand(context);
    const paired = standing.book.devices.find((row) => row.name === name);
    if (await given.routes.has(context, name)) {
        if (paired !== undefined) {
            throw ambiguous.of(name);
        }
        return undefined;
    }
    if (standing.unchecked) {
        throw unchecked.of(name);
    }
    if (standing.changed) {
        throw unknown.of(name);
    }
    const [rest, forgot] = standing.book.forget(name);
    if (!forgot) {
        throw unknown.of(name);
    }
    return {
        channels: paired?.channels ?? [],
        left: rest.with(next(standing.head.generation)),
    };
}

// invariant: the plan of a forgetting says which of the two it is, a route or an admission, and changes neither.
export async function forgetPlan(
    given: Given,
    trust: Trust,
    context: Context,
    input: ForgetInput,
): Promise<Plan> {
    const taken = await forgetting(given, trust, context, input.device);
    const unchanged = 'SSH access is unchanged, on both sides';
    return taken === undefined
        ? {
              steps: [`forget the way from this Mac to ${input.device}`, unchanged],
              writes: [`the address of ${input.device}`],
          }
        : {
              steps: [
                  `stop ${input.device} from reaching this Mac by ${taken.channels.join(', ')}`,
                  'it is let in again only by a new pairing, asked at this Mac',
                  unchanged,
              ],
              writes: ['the list of paired devices', "its head in this Mac's keychain"],
          };
}
