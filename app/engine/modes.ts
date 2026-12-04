import { failed, refused } from '@spwn/core/kernel/failure/failure';
import { Mode } from '@spwn/core/kernel/failure/mode';

export const held = new Mode({
    code: 'engine.held',
    repair: 'quit the Spwn Next that holds it, or wait for it to end, then open it again',
    type: refused,
    when: 'another engine answers on this socket',
});

export const foreign = new Mode({
    code: 'engine.foreign',
    repair: 'move aside what stands at that place, then open Spwn again: the engine makes its own folder there',
    type: refused,
    when: "a folder the engine works in is not spwn-next's own",
});

export const unplaced = new Mode({
    code: 'engine.unplaced',
    repair: "set HOME to an absolute path, written clean and short enough that the socket's path holds under 104 bytes, then open Spwn again",
    type: failed,
    when: 'the engine has no place to answer on',
});

export const closed = new Mode({
    code: 'engine.closed',
    repair: 'open Spwn Next, then reach the machine again',
    type: failed,
    when: 'Spwn is not open: no engine of yours answers on its socket',
});

export const unreached = new Mode({
    code: 'engine.unreached',
    repair: 'start the machine, or wait for it to finish starting, then reach it again',
    type: failed,
    when: "the machine's port 22 could not be reached",
});

// value: the bytes a socket's path may not reach on every system the engine runs on: macOS's 104, its end included,
// the smallest. The engine binds on a bare name, but whoever asks it dials the whole path.
export const socketBytes = 104;
