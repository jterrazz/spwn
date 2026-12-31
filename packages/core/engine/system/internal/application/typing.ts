import type { Answer, Door, Kernel } from '../../contract/kernel.ts';
import type { Keys } from '../../contract/terminal.ts';

// value: how long an input that answers it has nothing yet is left before it is read again, in milliseconds.
const pause = 20;

// value: the standard input of this process.
const input = 0;

// value: how long is left before each look at what was typed ahead, and the longest it is waited for, in milliseconds:
// nothing at first, then more each time, as a paste longer than the queue of the terminal comes in as that is emptied.
const looks = [0, 1, 2, 4, 8, 16, 32, 64, 100];
const longest = 3000;

// value: what is asked of the kernel: its clock, its word for a refusal's number, and what is typed.
type Typed = {
    readonly clock: Pick<Kernel['clock'], 'now' | 'timer'>;
    readonly named: Kernel['named'];
    readonly self: Pick<Kernel['self'], 'typed'>;
};

// invariant: what was typed ahead is taken until every look in a row found nothing, and whether anything came is
// answered. A look takes a line not ended too, and waits for no key: it leaves nothing it did not count. An input that
// goes on past the longest wait is no person's, and is asked nothing.
async function emptied({ clock, named }: Typed, ahead: Door['ahead']): Promise<boolean> {
    const until = clock.now() + longest;
    let came = false;
    let quiet = 0;
    while (quiet < looks.length) {
        await clock.timer(clock.now() + (looks[quiet] ?? 0));
        const told = await ahead(input);
        if ('errno' in told) {
            throw new Error(`the system does not let go what was typed: ${named(told.errno)}`);
        }
        came ||= told.value > 0;
        quiet = told.value > 0 ? 0 : quiet + 1;
        if (quiet === 0 && clock.now() >= until) {
            throw new Error('what was typed ahead does not end');
        }
    }
    return came;
}

// value: the line typed at the terminal of this process, read through the kernel, and the door that takes what was
// typed before it. The door is loaded first, so nothing waits between a question and its answer.
export async function typing(
    kernel: Typed,
    door: () => Promise<Pick<Door, 'ahead'>>,
): Promise<Keys> {
    const { ahead } = await door();
    return {
        dropped: async () => await emptied(kernel, ahead),
        line: async () => await lineOf(async () => await nextOf(kernel)),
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
