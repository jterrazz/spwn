import type { Answer, Door, Kernel } from '../../contract/kernel.ts';
import type { Keys } from '../../contract/terminal.ts';

// value: how long an input that answers it has nothing yet is left before it is read again, in milliseconds.
const pause = 20;

// value: the standard input of this process.
const input = 0;

// value: the terminal of this process, by the name the system gives a process its own by, and the most a look at it
// takes.
const terminal = '/dev/tty';
const most = 1024;

// value: how long nothing may come before what was typed ahead is over, twice in a row. How long it is left before each
// look: none at first, then more each time, as a paste longer than the queue of the terminal comes in only as that queue
// is emptied. And the longest it is waited for. In milliseconds.
const quiet = 100;
const waits = [0, 1, 2, 4, 8, 16, quiet, quiet];
const longest = 3000;

// value: what is asked of the kernel: its clock, its word for a refusal's number, what is typed, and a look at it.
type Typed = {
    readonly boot: Pick<Kernel['boot'], 'close' | 'openFile' | 'read'>;
    readonly clock: Pick<Kernel['clock'], 'now' | 'timer'>;
    readonly named: Kernel['named'];
    readonly self: Pick<Kernel['self'], 'typed'>;
};

// value: whether a line was there to take, and what lets go all that the queue of the terminal holds.
type Queue = { readonly flush: () => Promise<void>; readonly look: () => Promise<boolean> };

// value: whether a line comes before two quiets in a row are over.
async function comes(clock: Typed['clock'], queue: Queue): Promise<boolean> {
    for (const wait of waits) {
        await clock.timer(clock.now() + wait);
        if (await queue.look()) {
            return true;
        }
    }
    return false;
}

// invariant: what was typed ahead is let go, piece after piece, until two quiets in a row showed nothing. No read waits
// meanwhile: one that waits takes a line of the paste and, under load, gives it only once the question shows, as its
// answer. A look waits for no key, and nothing is judged before it answered, however late. What comes in between a look
// and the letting go after it goes unseen, and on a Mac the one who writes sleeps on: they are woken before the queue is
// emptied, and find it full. A look wakes them, whatever it finds. So looks alone judge the silence, and nothing is let
// go meanwhile. A line not ended shows to no look, and goes last. An input that goes on past the longest wait is no
// person's, and is asked nothing.
async function emptied(clock: Typed['clock'], queue: Queue): Promise<void> {
    const until = clock.now() + longest;
    while (await comes(clock, queue)) {
        await queue.flush();
        if (clock.now() >= until) {
            throw new Error('what was typed ahead does not end');
        }
    }
    await queue.flush();
}

// value: the line typed at the terminal of this process, read through the kernel, and the door that lets go what was
// typed before it. The door is taken first, so nothing waits between a question and its answer.
export async function typing(
    kernel: Typed,
    door: () => Promise<Pick<Door, 'tcflush'>>,
): Promise<Keys> {
    const { tcflush } = await door();
    const sure = <Value>(told: Answer<Value>): Value => {
        if ('errno' in told) {
            throw new Error(
                `the system does not let go what was typed: ${kernel.named(told.errno)}`,
            );
        }
        return told.value;
    };
    return {
        dropped: async () => {
            const fd = sure(await kernel.boot.openFile(terminal));
            try {
                await emptied(kernel.clock, {
                    flush: async () => {
                        sure(await tcflush(input));
                    },
                    look: async () => {
                        const told = await kernel.boot.read(fd, most);
                        return !isNothing(kernel, told) && sure(told).length > 0;
                    },
                });
            } finally {
                await kernel.boot.close(fd);
            }
        },
        line: async () => await lineOf(async () => await nextOf(kernel)),
    };
}

// value: whether an input answers that it has nothing yet.
function isNothing(kernel: Typed, told: Answer<Uint8Array>): boolean {
    return 'errno' in told && ['EAGAIN', 'EWOULDBLOCK'].includes(kernel.named(told.errno));
}

// value: the next bytes typed. An input another program left to answer at once is asked again until it has some.
async function nextOf(kernel: Typed): Promise<Uint8Array> {
    let told = await kernel.self.typed();
    while (isNothing(kernel, told)) {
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
