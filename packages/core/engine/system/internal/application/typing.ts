import { background } from '../../../../kernel/confirmation/context.ts';
import type { Answer, Door, Kernel } from '../../contract/kernel.ts';
import type { Runner } from '../../contract/local.ts';
import type { Keys } from '../../contract/terminal.ts';

// value: how long an input that answers it has nothing yet is left before it is read again, in milliseconds.
const pause = 20;

// value: the standard input of this process, the folders the system names its terminals in, the name any process has for
// the terminal that controls it, and the program that says which one that is.
const input = 0;
const folders = ['/dev', '/dev/pts'];
const controlling = '/dev/tty';
const lister = '/bin/ps';

// value: the most a look at a terminal takes, and how many in a row that find the end of the input mean it has ended.
const most = 1024;
const over = 20;

// value: how long nothing may come before what was typed ahead is over, twice in a row. How long it is left before each
// look: none at first, then more each time, as a paste longer than the queue of the terminal comes in only as that queue
// is emptied. And the longest it is waited for. In milliseconds.
const quiet = 100;
const waits = [0, 1, 2, 4, 8, 16, quiet];
const longest = 3000;

// value: what is asked of the kernel: its clock, its word for a refusal's number, what is typed, the names of its
// terminals, and a look at one.
type Typed = {
    readonly boot: Pick<
        Kernel['boot'],
        'close' | 'fstat' | 'lstat' | 'openFile' | 'read' | 'readdir'
    >;
    readonly clock: Pick<Kernel['clock'], 'now' | 'timer'>;
    readonly named: Kernel['named'];
    readonly self: Pick<Kernel['self'], 'pid' | 'typed'>;
};

// value: whether something was there to take, and what lets go all that the queue of the terminal holds.
type Queue = { readonly flush: () => Promise<void>; readonly look: () => Promise<boolean> };

// value: what the system answered, or its word for why not.
function sure<Value>(kernel: Typed, told: Answer<Value>): Value {
    if ('errno' in told) {
        throw new Error(`the system does not let go what was typed: ${kernel.named(told.errno)}`);
    }
    return told.value;
}

// value: the name of the terminal the input of this process is: the one that is the same file.
async function nameOf(kernel: Typed): Promise<string> {
    const own = sure(kernel, await kernel.boot.fstat(input));
    for (const folder of folders) {
        const names = await kernel.boot.readdir(folder);
        for (const name of 'value' in names ? names.value : []) {
            const path = `${folder}/${name}`;
            const told = await kernel.boot.lstat(path);
            if ('value' in told && told.value.dev === own.dev && told.value.ino === own.ino) {
                return path;
            }
        }
    }
    throw new Error('the system names no terminal its input is');
}

// invariant: the terminal looked at is the one a line is read from, opened by its own name. `/dev/tty` is another one
// for a process handed a terminal that does not control it: what waits here shows nothing there, and a look there stops
// a process left behind its shell. A terminal of another account, as after `su`, opens by no name of its own: it opens
// by that one, where the system says it is the same.
async function opened(kernel: Typed, programs: Runner): Promise<number> {
    const name = await nameOf(kernel);
    const told = await kernel.boot.openFile(name);
    if ('errno' in told && kernel.named(told.errno) === 'EACCES') {
        const args = ['-o', 'tty=', '-p', String(kernel.self.pid)];
        const { output } = await programs.run(background(), { args, program: lister });
        if (`/dev/${output.trim()}` === name) {
            return sure(kernel, await kernel.boot.openFile(controlling));
        }
    }
    return sure(kernel, told);
}

// invariant: the key that ends the input is typed as a line is: a look that finds it takes no byte, and what was pasted
// behind it is still to come. An input that has ended answers the same for ever, all let go or not, and is asked
// nothing.
function looking(kernel: Typed, fd: number): Queue['look'] {
    let ends = 0;
    return async () => {
        const told = await kernel.boot.read(fd, most);
        const taken = isNothing(kernel, told) ? undefined : sure(kernel, told).length;
        ends = taken === 0 ? ends + 1 : 0;
        if (ends === over) {
            throw new Error('the input has ended');
        }
        return taken !== undefined;
    };
}

// value: whether something comes before a quiet is over.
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
// emptied, and find it full. A look wakes them, whatever it finds. So looks alone judge a quiet, and nothing is let go
// within one. A line not ended shows to no look, and one that fills the queue of a Mac hides all that comes behind it:
// each quiet starts with an empty queue, and what the last one hid goes too. An input that goes on past the longest wait
// is no person's, and is asked nothing.
async function emptied(clock: Typed['clock'], queue: Queue): Promise<void> {
    const until = clock.now() + longest;
    let quiets = 0;
    while (quiets < 2) {
        await queue.flush();
        quiets = (await comes(clock, queue)) ? 0 : quiets + 1;
        if (quiets === 0 && clock.now() >= until) {
            throw new Error('what was typed ahead does not end');
        }
    }
    await queue.flush();
}

// value: the line typed at the terminal this process is handed as its input, read through the kernel, and the door that
// lets go what was typed before it. The door is taken first, so nothing waits between a question and its answer.
export async function typing(
    kernel: Typed,
    door: () => Promise<Pick<Door, 'tcflush'>>,
    programs: Runner,
): Promise<Keys> {
    const { tcflush } = await door();
    return {
        dropped: async () => {
            const fd = await opened(kernel, programs);
            try {
                await emptied(kernel.clock, {
                    flush: async () => {
                        sure(kernel, await tcflush(input));
                    },
                    look: looking(kernel, fd),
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
