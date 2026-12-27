import type { Context } from '../../../../../kernel/confirmation/context.ts';
import type { Refused } from '../../../contract/status.ts';

// value: the process the program runs in, as the calls of its own life ask it: the engine held open by its app, or
// the command line that answers a call by itself. Only `answers` is asked of every process; a process that gives no
// other is no engine held open: it ignores an end, holds nothing, finds nothing foreign, left or first.
export type Process = {
    // value: whether an engine answers on the socket at the engine's place.
    readonly answers: () => boolean;
    readonly bundled?: () => string;
    // value: whether the app that started this engine starts it again when it ends without the app being quit, as a
    // `quit` asked in a terminal ends it; none is known when it is absent.
    readonly comesBack?: () => boolean;
    // invariant: asked by the call that ends the engine: the engine ends once that call answered and every call it took
    // has, then starts again in the same process when `again`, or, `anew`, has the app that holds it open again from the
    // program that replaced this one. It answers whether the end was kept: an end asked of no
    // engine held open, or behind another end, is not.
    readonly end?: (again: boolean, anew?: boolean) => boolean;
    // value: the program of that name the system finds first in the folders it searches, and whether it is this
    // program's own file, links followed; an empty path when none is found. Nothing is run to read it.
    readonly first?: (
        name: string,
        search: readonly string[],
    ) => Promise<{ readonly own: boolean; readonly path: string }>;
    // value: what stands at the place of the program's state that is not its own folder, read without writing
    // anything; empty when it is, or when it is not made yet.
    readonly foreign?: () => Promise<string>;
    // value: whether this process is the engine, held open by its app.
    readonly held?: () => boolean;
    // value: the folder the install links the program in, when the link there is this program's own; empty when it is not.
    readonly linked?: () => Promise<string>;
    // value: why the last start of an engine at this place was refused, as that engine left it; none when it was not.
    readonly refused?: (context: Context) => Promise<Refused | undefined>;
    // value: whether the program this engine was started from was replaced since by another, and the app that holds it
    // can open again from that one; none is known when it is absent.
    readonly replaced?: () => Promise<boolean>;
    // value: the operations that run now beside the engine's turn, each by its call and the guests it holds, which an
    // end cancels; none when it runs none.
    readonly running?: () => readonly string[];
    // value: the socket left at the engine's place when no engine answers on it; empty when there is none.
    readonly stale?: () => Promise<string>;
    // value: what stands at the place the install links the program at, and is not this program's own; empty when none does.
    readonly taken?: () => Promise<string>;
    // value: why the app that replaced this one cannot open as it lies: not whole, behind a link, or where others can
    // write; empty when it can.
    readonly unfit?: ((context: Context) => Promise<string>) | undefined;
};
