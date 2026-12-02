import { failed as failedType, notFound, refused } from '../../../kernel/failure/failure.ts';
import { Mode } from '../../../kernel/failure/mode.ts';

export const outside = new Mode({
    code: 'system.outside',
    repair: 'name the file by a path below its folder, like `notes/plan.md`',
    type: refused,
    when: 'the name leaves its folder: it is empty, absolute, climbs with `..`, or is not a clean path',
});

export const notAFile = new Mode({
    code: 'system.not-a-file',
    repair: 'name a plain file',
    type: refused,
    when: 'the name holds no plain file: a folder, a pipe, a socket or a device',
});

export const noProgram = new Mode({
    code: 'system.no-program',
    repair: 'install the program, or put its folder on the path it is run with',
    type: notFound,
    when: 'the program is not an absolute path, nor a name on the path it is given',
});

export const interrupted = new Mode({
    code: 'system.interrupted',
    repair: 'run it again',
    type: failedType,
    when: 'the program was interrupted before it ended, and what it started ended with it',
});

export const tooLoud = new Mode({
    code: 'system.too-much-output',
    repair: 'ask it for less, or for its answer in a file',
    type: failedType,
    when: 'the program said more than its bound, and it was ended with what it started',
});

export const notMade = new Mode({
    code: 'system.not-made',
    repair: 'run the step on a machine Spwn made, or run it there yourself',
    type: refused,
    when: "the machine's record does not say Spwn made it, so nothing runs as root there and nothing was asked",
});

export const rootRefused = new Mode({
    code: 'system.root-refused',
    repair: 'plan again, and give the rights when the plan asks for them',
    type: refused,
    when: 'the rights of an administrator were not given for the plan, so none of its steps ran',
});

export const rootKept = new Mode({
    code: 'system.root-kept',
    repair: 'give them back yourself with `sudo -k` in a terminal',
    type: failedType,
    when: 'the rights of an administrator given for the plan could not be given back at its end',
});

export const failed = new Mode({
    code: 'system.failed',
    repair: 'run it again, and report the message above if it fails the same way',
    type: failedType,
    when: 'the computer did not answer as expected',
});

export const unsigned = new Mode({
    code: 'system.unsigned',
    repair: 'use a copy signed by its maker, as its release gives it',
    type: refused,
    when: 'the code is not signed, its signature does not hold under a strict check, or it names no team',
});
