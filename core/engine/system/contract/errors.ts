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

export const failed = new Mode({
    code: 'system.failed',
    repair: 'run it again, and report the message above if it fails the same way',
    type: failedType,
    when: 'the computer did not answer as expected',
});
