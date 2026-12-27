import { failed, notFound, refused } from '../failure/failure.ts';
import { Mode } from '../failure/mode.ts';

export const unknown = new Mode({
    code: 'command.unknown',
    repair: 'run the program with no argument to list every command',
    type: notFound,
    when: 'no call of this program has that name',
});

export const badUsage = new Mode({
    code: 'command.bad-usage',
    repair: 'run the command with --help to read its inputs',
    type: refused,
    when: 'the words given are not the inputs the command reads',
});

export const twoTargets = new Mode({
    code: 'command.two-targets',
    repair: 'name what the call is made on once, as its target',
    type: refused,
    when: 'the call names what it is made on twice, as its target and in its input, so nothing ran',
});

export const noTarget = new Mode({
    code: 'command.no-target',
    repair: 'ask the call with its input alone',
    type: refused,
    when: 'the call takes no input that names what it is made on, so it is given no target and nothing ran',
});

export const lost = new Mode({
    code: 'command.engine-lost',
    repair: 'open Spwn again, then run it again: what finished before it stopped stays done',
    type: failed,
    when: 'the engine stopped answering in the middle of the call',
});

// value: an engine that went once it was told of a cancel: it keeps no line of what it did not end.
export const cancelLost = new Mode({
    code: 'command.cancel-lost',
    repair: 'open Spwn again, then run it with `--plan`, which writes nothing and says what is there now',
    type: failed,
    when: 'Spwn stopped answering after it was asked to cancel, so whether anything was done or left is not known',
});

export const broke = new Mode({
    code: 'command.call-broke',
    repair: 'run it again; the log of Spwn records each time it broke',
    type: failed,
    when: 'Spwn broke while it answered the call, and stays open',
});
