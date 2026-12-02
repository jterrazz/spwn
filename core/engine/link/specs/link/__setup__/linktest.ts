import type { Socket } from 'node:net';

import { bind } from '../../../../../kernel/call/call.ts';
import type { Handler, Reads } from '../../../../../kernel/call/call.ts';
import {
    Answer,
    Frame,
    greet,
    Greeting,
    of,
    proved,
    readAnswer,
    readChallenge,
} from '../../../../../kernel/channel/channel.ts';
import type { Build } from '../../../../../kernel/channel/channel.ts';
import { given } from '../../../../../kernel/confirmation/confirmation.ts';
import { background, withCancel } from '../../../../../kernel/confirmation/context.ts';
import type { Context } from '../../../../../kernel/confirmation/context.ts';
import { wire } from '../../../../../kernel/schema/schema.ts';
import type { Wired } from '../../../../../kernel/schema/schema.ts';
import type { Row } from '../../../../device/contract/device.ts';
import { admittedFor } from '../../../../device/contract/presented.ts';
import type { Key } from '../../../../device/specs/device/__setup__/key.ts';
import { ask as asked, newMac } from '../../../../device/specs/device/__setup__/mac.ts';
import type { Mac as Device } from '../../../../device/specs/device/__setup__/mac.ts';
import { compose } from '../../../composition.ts';
import type { Dialed, Link, Transport } from '../../../composition.ts';
import { pair } from '../../../internal/infrastructure/door/__tests__/__setup__/held.ts';

const encoder = new TextEncoder();
const decoder = new TextDecoder();

// value: what a note answers in build A, and in a build where the notes are described otherwise; the shelf, the
// grant of the guard, the weather, each the same; and the way a build answers who asked: the name this Mac's book gave
// the device, and nothing it said.
export const note = wire.document('Note', { text: wire.text() });
export const altered = wire.document('Altered', { pinned: wire.bool(), text: wire.text() });
const shelf = wire.document('Shelf', { notes: wire.list(note) });
const shelfAltered = wire.document('ShelfAltered', { notes: wire.list(altered) });
const grant = wire.document('Grant', { granted: wire.bool() });
const grantAltered = wire.document('GrantAltered', { granted: wire.text() });
const weather = wire.document('Weather', { sky: wire.text() });
const weatherAltered = wire.document('WeatherAltered', { sky: wire.text(), wind: wire.number() });
const asker = wire.document('Asker', { device: wire.text() });

// value: what a call of the specimen reads: nothing.
export const noInput = {} as const;

// value: any document, as Go's `json.RawMessage` reads one.
export const anything = wire.any();

// value: the one guard of the specimen; a program's guards are the engine's to name.
export const guards = ['vault'];

// value: how build B departs from build A: a family described otherwise, a family it does not have, or a family whose
// mark it announces as A's while it answers otherwise: the mark that lies. A build may also answer calls of a brick
// composed beside it, as an engine answers its own, tell that brick what a device tried, as an engine does, and hear
// what broke at its door.
export type Option = {
    readonly adds?: readonly Handler[];
    readonly alters?: string;
    readonly broke?: (error: Error) => void;
    readonly lacks?: string;
    readonly lies?: string;
    readonly tells?: (context: Context, device: Row) => void;
};

// value: what ran: the name of each call whose handler a far Mac reached.
export class Ran {
    readonly #calls: string[] = [];

    names(): readonly string[] {
        return [...this.#calls];
    }

    add(name: string): void {
        this.#calls.push(name);
    }
}

// value: what the link of a Mac was told: each device, by the book's name and fingerprint, that tried a call answered
// at that Mac alone, in order.
export class Tried {
    readonly #devices: Row[] = [];

    devices(): readonly Row[] {
        return [...this.#devices];
    }

    add(device: Row): void {
        this.#devices.push(device);
    }
}

function bound<Out>(ran: Ran, name: string, far: boolean, answers: Wired<Out>, out: Out): Handler {
    const declared: Reads<typeof noInput, Out> = {
        answers,
        errors: [],
        example: name.replace('.', ' '),
        far,
        inputs: noInput,
        mark: 'reads',
        name,
        summary: `The specimen's ${name}.`,
    };
    return bind(declared, async () => {
        ran.add(name);
        return await Promise.resolve(out);
    });
}

function whoami(ran: Ran): Handler {
    const declared: Reads<typeof noInput, { readonly device: string }> = {
        answers: asker,
        errors: [],
        example: 'whoami read',
        far: true,
        inputs: noInput,
        mark: 'reads',
        name: 'whoami.read',
        summary: 'Say who asked.',
    };
    return bind(declared, async (context) => {
        ran.add('whoami.read');
        return await Promise.resolve({ device: admittedFor(context)?.name ?? '' });
    });
}

function notes(ran: Ran, otherwise: boolean): readonly Handler[] {
    return otherwise
        ? [
              bound(ran, 'notes.read', true, altered, { pinned: true, text: 'milk' }),
              bound(ran, 'shelves.read', true, shelfAltered, {
                  notes: [{ pinned: false, text: 'milk' }],
              }),
          ]
        : [
              bound(ran, 'notes.read', true, note, { text: 'milk' }),
              bound(ran, 'shelves.read', true, shelf, { notes: [{ text: 'milk' }] }),
          ];
}

// value: the calls of one build of the specimen: notes, a shelf of notes that needs them, the weather that needs
// nothing, the guard `vault`, who asked, and a call of this Mac alone; each departure of B from A by the option. The
// first list answers, the second is described.
export function calls(
    ran: Ran,
    options: readonly Option[],
): readonly [calls: readonly Handler[], described: readonly Handler[]] {
    const says = (key: 'alters' | 'lacks' | 'lies', family: string): boolean =>
        options.some((one) => one[key] === family);
    const build = (answering: boolean): readonly Handler[] => {
        const out: Handler[] = [];
        if (!says('lacks', 'notes')) {
            out.push(
                ...notes(ran, says('alters', 'notes') || (answering && says('lies', 'notes'))),
            );
        }
        if (!says('lacks', 'weather')) {
            out.push(
                says('alters', 'weather') || (answering && says('lies', 'weather'))
                    ? bound(ran, 'weather.read', true, weatherAltered, { sky: 'rain', wind: 4 })
                    : bound(ran, 'weather.read', true, weather, { sky: 'clear' }),
            );
        }
        out.push(
            says('alters', 'vault')
                ? bound(ran, 'vault.read', true, grantAltered, { granted: 'yes' })
                : bound(ran, 'vault.read', true, grant, { granted: true }),
            whoami(ran),
            bound(ran, 'notes.reset', false, note, { text: '' }),
            ...options.flatMap((one) => one.adds ?? []),
        );
        return out;
    };
    return [build(true), build(false)];
}

// value: the wire this Mac last dialed each other Mac on, by that Mac's name.
export type Wires = Map<string, Wire>;

// value: one Mac of the matrix, composed in this process: its device key, its book on a shelf of its own and the
// calls that keep it, the calls of its build behind its door, and its link.
export type Mac = {
    readonly device: Device;
    readonly devices: readonly Handler[];
    forged: number;
    readonly hello: string;
    readonly key: Key;
    readonly line: string;
    readonly link: Link;
    readonly name: string;
    readonly ran: Ran;
    readonly tried: Tried;
    readonly wires: Wires;
};

// invariant: a build is the program's calls and the channels described from them; the hello carries those marks and
// no other, unless the build is the one whose mark lies.
export async function newMacOf(name: string, version: string, ...options: Option[]): Promise<Mac> {
    const ran = new Ran();
    const [answering, described] = calls(ran, options);
    const families = [
        ...new Set(answering.filter((one) => one.meta().far).map((one) => brickOf(one))),
    ];
    const device = newMac(() => families);
    const line = await device.key.public(background());
    const channels = of(
        described.filter((one) => one.meta().far).map((one) => one.meta()),
        guards,
    );
    const build: Build = { commit: '', version };
    const tried = new Tried();
    const { brick } = device;
    const link = compose({
        broke: (error) => {
            for (const one of options) {
                one.broke?.(error);
            }
        },
        build,
        calls: brick.door([...answering, ...brick.calls]),
        channels,
        named: brick.named,
        own: brick.own,
        proves: brick.proves,
        recognize: brick.recognize,
        sign: brick.sign,
        tried: (context, row) => {
            tried.add(row);
            for (const one of options) {
                one.tells?.(context, row);
            }
        },
    });
    return {
        device,
        devices: brick.calls,
        forged: 0,
        hello: greet(build, channels).written(),
        key: device.key,
        line,
        link,
        name,
        ran,
        tried,
        wires: new Map(),
    };
}

function brickOf(handler: Handler): string {
    const { name } = handler.meta();
    return name.slice(0, name.indexOf('.'));
}

// value: a call of a brick asked at this Mac, with the owner's word given: his yes, and for a call that asks a name,
// that name typed again; what it answered, or the failure it threw.
export async function askHere(
    handlers: readonly Handler[],
    name: string,
    input: unknown,
): Promise<{ readonly error: Error | undefined; readonly out: unknown }> {
    return await asked(handlers, given(background()), name, input);
}

async function must(handlers: readonly Handler[], name: string, input: unknown): Promise<unknown> {
    const { error, out } = await askHere(handlers, name, input);
    if (error !== undefined) {
        throw error;
    }
    return out;
}

// value: the owner pairs the other Mac at this one, under its name, for the channels named, every one when none.
export async function pairOf(mac: Mac, other: Mac, channels = ''): Promise<void> {
    await must(mac.devices, 'devices.pair', { channels, key: other.line, name: other.name });
}

export async function forget(mac: Mac, name: string): Promise<void> {
    await must(mac.devices, 'devices.forget', { device: name });
}

// value: the in-memory transport from one Mac to another: it proves the dialer's key by handing the other's door the
// dialer's line, and nothing the dialer writes can change it; what the dialer sends is handed through `bend` and
// `reword`, for a test that alters a frame or a greeting in flight; it keeps every frame it carried, as sent, and the
// challenge the far door drew for the last hello.
export class Wire implements Transport {
    readonly from: string;
    readonly to: Mac;
    readonly #reword: ((greeting: string) => string) | undefined;
    readonly #sent: string[] = [];
    #challenge: Uint8Array = new Uint8Array(32);

    constructor(from: string, to: Mac, reword?: (greeting: string) => string) {
        this.from = from;
        this.to = to;
        this.#reword = reword;
    }

    async challenge(context: Context): Promise<Uint8Array> {
        const raw = await this.to.link.challenge(context, this.from);
        try {
            this.#challenge = readChallenge(decoder.decode(raw)).challenge;
        } catch {
            return raw;
        }
        return raw;
    }

    // invariant: the far door answers its own hello even when it refuses the link, and the wire carries that hello
    // alone: each side reaches the verdict by itself.
    async greet(context: Context, greeting: Uint8Array): Promise<Uint8Array> {
        const said =
            this.#reword === undefined
                ? greeting
                : encoder.encode(this.#reword(decoder.decode(greeting)));
        const { hello, refused } = await this.to.link.greet(context, this.from, said);
        if (hello === undefined) {
            throw refused ?? new Error('the door answered nothing');
        }
        return hello;
    }

    async send(context: Context, frame: Uint8Array): Promise<Uint8Array> {
        this.#sent.push(decoder.decode(frame));
        return await this.to.link.serve(context, this.from, frame);
    }

    drawn(): Uint8Array {
        return this.#challenge;
    }

    sent(): readonly string[] {
        return [...this.#sent];
    }
}

// value: this Mac dials another on a wire of its own, kept under that Mac's name.
export async function dialOf(mac: Mac, other: Mac): Promise<Dialed> {
    const wire = new Wire(mac.line, other);
    mac.wires.set(other.name, wire);
    return await mac.link.dial(background(), other.line, wire);
}

// value: a dials b: a's hello answered by b's door, b greeting a back from its side, each holding the verdict.
export async function join(a: Mac, b: Mac): Promise<readonly [Dialed, Dialed]> {
    const ab = await dialOf(a, b);
    const ba = await dialOf(b, a);
    return [ab, ba];
}

// value: the written frame `forge` sends, for a test that bends its words before it serves them: on the challenge of
// the hello this Mac last said to that one, and counted far above any frame the link sent.
export function counted(mac: Mac, to: Mac, name: string, input: string): string {
    mac.forged += 1;
    return new Frame({
        call: name,
        challenge: mac.wires.get(to.name)?.drawn() ?? new Uint8Array(32),
        count: 2 ** 32 + mac.forged,
        input,
    }).written();
}

// value: what a door answers a frame written as given, under the key line given.
export async function served(
    to: Mac,
    line: string,
    frame: string,
    context: Context = background(),
): Promise<Answer> {
    const raw = await to.link.serve(context, line, encoder.encode(frame));
    try {
        return readAnswer(decoder.decode(raw));
    } catch (error) {
        return new Answer({
            document: '',
            failure: {
                code: 'unread',
                says: error instanceof Error ? error.message : String(error),
            },
        });
    }
}

// value: a frame written by hand, as a far Mac that bends its own build would write one, sent at the door of the Mac
// this one last dialed, under the line given, so it is read for what it says alone.
export async function forge(
    mac: Mac,
    to: Mac,
    line: string,
    name: string,
    input: string,
): Promise<Answer> {
    return await served(to, line, counted(mac, to, name, input));
}

// value: a greeting written by hand: a hello, said under the key line given and signed by the key given, for the
// format, the door's key line and the challenge given.
export async function greeting(
    format: number,
    hello: string,
    line: string,
    key: Key,
    door: string,
    challenge: Uint8Array,
): Promise<Uint8Array> {
    const keyOf = (one: string): string => one.split(/\s+/u).slice(0, 2).join(' ');
    const proof = await key.sign(
        background(),
        proved({
            challenge,
            dialer: keyOf(line),
            door: keyOf(door),
            format,
            hello: encoder.encode(hello),
        }),
    );
    return encoder.encode(new Greeting({ hello, key: line, proof }).written());
}

// value: a call asked over the link, its document read as any.
export async function askFar(mac: Mac, dialed: Dialed, name: string): Promise<unknown> {
    if (dialed.peer === undefined) {
        throw new Error('no peer was dialed');
    }
    return await mac.link.ask(background(), dialed.peer, { answers: anything, name }, noInput);
}

// value: what a promise ended with: none when it was kept, its reason when it was not.
export async function outcome(promise: Promise<unknown>): Promise<unknown> {
    try {
        await promise;
        return undefined;
    } catch (error) {
        return error;
    }
}

const cuts: (() => void)[] = [];

// value: every connection `reachOf` opened, cut: a proof calls it once it ends.
export function cutAll(): void {
    for (const cut of cuts.splice(0)) {
        cut();
    }
}

// value: this Mac reaches another by the name its book gave that one, over one connection the other's door answers,
// both ends cut by `cutAll`.
export async function reachOf(mac: Mac, door: Mac, name: string): Promise<Dialed> {
    const [context, cancel] = withCancel(background());
    cuts.push(cancel);
    const [near, far] = await pair();
    void outcome(door.link.answer(context, far));
    return await mac.link.through(context, name, near);
}

// value: one connection on this host's loopback, as its two ends.
export async function connection(): Promise<readonly [near: Socket, far: Socket]> {
    return await pair();
}
