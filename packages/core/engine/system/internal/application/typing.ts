import type { Answer, Door, Kernel } from '../../contract/kernel.ts';
import type { Keys } from '../../contract/terminal.ts';

// value: how long an input that answers it has nothing yet is left before it is read again, in milliseconds.
const pause = 20;

// value: the standard input of this process.
const input = 0;

// value: how long nothing may come before what was typed ahead is over, and the longest it is waited for, in
// milliseconds: a paste longer than the queue of the terminal comes in as that queue is emptied.
const quiet = 100;
const longest = 3000;

// value: what is asked of the kernel: its clock, its word for a refusal's number, and what is typed.
type Typed = {
    readonly clock: Pick<Kernel['clock'], 'now' | 'timer'>;
    readonly named: Kernel['named'];
    readonly self: Pick<Kernel['self'], 'typed'>;
};

// value: one read of the input, begun and not yet awaited, and what it gave, once it did.
type Begun = { readonly bytes: Promise<Uint8Array>; read?: Uint8Array };

function begun(kernel: Typed): Begun {
    const read = async (): Promise<Uint8Array> => {
        const bytes = await nextOf(kernel);
        one.read = bytes;
        return bytes;
    };
    const one: Begun = { bytes: read() };
    return one;
}

// value: what lets go what the queue of the terminal holds: once, or twice for the rest of a paste to come at once.
type Flush = { readonly once: () => Promise<void>; readonly twice: () => Promise<void> };

// invariant: letting go of a full queue wakes a writer. A read may take the line that follows and give it on a
// later turn. Keep the read open through a full quiet interval. Let go of the queue during that interval so that
// one turn need not be the last. Hand on the open read for the first key of the answer. If the time left is too
// short to hear silence, ask nothing. A stream that ended is waited for no more.
async function emptied(kernel: Typed, flush: Flush): Promise<Begun> {
    const until = kernel.clock.now() + longest;
    await flush.twice();
    let next = begun(kernel);
    const came = (): boolean => next.read !== undefined && next.read.length > 0;
    let silent = kernel.clock.now() + quiet;
    for (;;) {
        const at = Math.min(until, silent, kernel.clock.now() + pause);
        await Promise.race([next.bytes, kernel.clock.timer(at)]);
        await (came() ? flush.twice() : flush.once());
        const now = kernel.clock.now();
        const settled = next.read === undefined && silent <= until && now >= silent;
        if (next.read?.length === 0 || settled) {
            return next;
        }
        if (now >= until) {
            throw new Error('what was typed ahead does not end');
        }
        if (next.read !== undefined) {
            next = begun(kernel);
            silent = now + quiet;
        }
    }
}

// value: the line typed at the terminal of this process, read through the kernel, and the door that lets go what was
// typed before it. The door is taken first, so nothing waits between a question and its answer.
export async function typing(
    kernel: Typed,
    door: () => Promise<Pick<Door, 'tcflush'>>,
): Promise<Keys> {
    const { tcflush } = await door();
    // invariant: a Mac wakes the one who writes to the terminal before it empties the queue, so one whose paste filled it
    // finds it full and sleeps on. It is let go twice, for the rest of a paste to come before the question, never after.
    const once = async (): Promise<void> => {
        const told = await tcflush(input);
        if ('errno' in told) {
            throw new Error(
                `the system does not let go what was typed: ${kernel.named(told.errno)}`,
            );
        }
    };
    const twice = async (): Promise<void> => {
        await once();
        await once();
    };
    let ahead: Begun | undefined;
    return {
        dropped: async () => {
            ahead = await emptied(kernel, { once, twice });
        },
        line: async () =>
            await lineOf(async () => {
                const next = ahead ?? begun(kernel);
                ahead = undefined;
                return await next.bytes;
            }),
    };
}

// value: the next bytes typed. An input another program left to answer at once is asked again until it has some.
async function nextOf(kernel: Typed): Promise<Uint8Array> {
    const waits = (told: Answer<Uint8Array>): boolean =>
        'errno' in told && ['EAGAIN', 'EWOULDBLOCK'].includes(kernel.named(told.errno));
    let told = await kernel.self.typed();
    while (waits(told)) {
        await kernel.clock.timer(kernel.clock.now() + pause);
        told = await kernel.self.typed();
    }
    return 'value' in told ? told.value : new Uint8Array();
}

// invariant: a line is one its end of line ended: what an input that ended left without one answers nothing.
async function lineOf(next: () => Promise<Uint8Array>): Promise<string> {
    const decoder = new TextDecoder();
    let read = '';
    for (;;) {
        const bytes = await next();
        if (bytes.length === 0) {
            return '';
        }
        read += decoder.decode(bytes, { stream: true });
        const end = read.indexOf('\n');
        if (end !== -1) {
            return read.slice(0, end);
        }
    }
}
