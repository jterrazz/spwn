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

// invariant: what was typed ahead is let go until nothing came for a short while, twice in a row, then once more, so a
// line not ended goes too. Letting go wakes the one who writes, and a read may take the line they add and give it only
// after it was looked at: after one quiet alone that line would be the answer. So one flush follows the first quiet,
// and what it wakes comes before the second. The read that found nothing is handed on, for the first key of the answer
// to be its first. An input that goes on past the longest wait is no person's, and is asked nothing; one that ended is
// waited for no more.
async function emptied(kernel: Typed, flush: Flush): Promise<Begun> {
    const until = kernel.clock.now() + longest;
    await flush.twice();
    let next = begun(kernel);
    const came = (): boolean => next.read !== undefined && next.read.length > 0;
    for (let quiets = 0; ;) {
        await Promise.race([next.bytes, kernel.clock.timer(kernel.clock.now() + quiet)]);
        await (came() ? flush.twice() : flush.once());
        if (came()) {
            if (kernel.clock.now() >= until) {
                throw new Error('what was typed ahead does not end');
            }
            quiets = 0;
            next = begun(kernel);
            continue;
        }
        quiets += 1;
        if (quiets === 2 || next.read !== undefined) {
            return next;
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
