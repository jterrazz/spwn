import {
    failed as failedType,
    FailureError,
    notFound,
    refused,
} from '../../../kernel/failure/failure.ts';
import { Mode } from '../../../kernel/failure/mode.ts';
import { Restated } from '../../../kernel/failure/restated.ts';

export const outside = new Mode({
    code: 'system.outside',
    repair: 'name the file by a path below its folder, like `notes/plan.md`',
    type: refused,
    when: 'the name leaves its folder: it is empty, absolute, climbs with `..`, or is not a clean path',
});

export const link = new Mode({
    code: 'system.link',
    repair: 'name the file the link points to, by its own path',
    type: refused,
    when: 'a symbolic link is on the way to the file, and a link is never followed',
});

export const twoNames = new Mode({
    code: 'system.two-names',
    repair: 'remove the other name, or copy the file so that it has one name, then run it again',
    type: refused,
    when: 'the file has a second name, a hard link, which may be outside the folder: it is neither read nor written',
});

export const moved = new Mode({
    code: 'system.moved',
    repair: 'make the folder again, then run it again',
    type: refused,
    when: 'the folder the files are held below, held open since it was opened, can no longer be opened from itself: it was removed',
});

export const changed = new Mode({
    code: 'system.changed',
    repair: 'run it again: the file is read again as it is now',
    type: refused,
    when: 'the file changed since it was read, and the change is kept',
});

export const notOwner = new Mode({
    code: 'system.not-owner',
    repair: 'give the file and its folder back to their user, then run it again',
    type: refused,
    when: "the file or its folder is not the owner's, and it is left as it is",
});

export const openFolder = new Mode({
    code: 'system.open-folder',
    repair: 'take the right to write away from others with `chmod go-w <folder>`, then run it again',
    type: refused,
    when: 'its group or others can write the folder of the file, so what is written there could be swapped',
});

export const tooLarge = new Mode({
    code: 'system.too-large',
    repair: 'make the file smaller, then run it again',
    type: refused,
    when: 'the file is past its bound, and it is not read',
});

export const notAFile = new Mode({
    code: 'system.not-a-file',
    repair: 'name a plain file',
    type: refused,
    when: 'the name holds no plain file: a folder, a pipe, a socket or a device',
});

export const noFolder = new Mode({
    code: 'system.no-folder',
    repair: 'make the folder first, then run it again',
    type: notFound,
    when: 'a folder on the way to the file is not there, and a write makes no folder',
});

// value: the same refusal where the disk answers to the name but holds it spelled otherwise, by letter case or by
// form: its cause is the name as the disk spells it, by its path from the root.
export const respelled = new Restated(noFolder, {
    repair: 'name the folder as the disk spells it, or give it the name asked, then run it again',
});

export const noFile = new Mode({
    code: 'system.no-file',
    repair: 'check the name',
    type: notFound,
    when: 'no file has that name',
});

export const taken = new Mode({
    code: 'system.taken',
    repair: 'remove what has the name, or choose another one',
    type: refused,
    when: 'something already has the name it would land at, and it lands only where nothing is',
});

export const hostile = new Mode({
    code: 'system.hostile-archive',
    repair: 'take the archive from its source again, or ask its author for one of plain files',
    type: refused,
    when: 'the archive holds a link, an absolute or climbing name, an entry written twice, or an entry that is no plain file or folder, and nothing of it landed',
});

export const overflowing = new Mode({
    code: 'system.archive-too-large',
    repair: 'take a smaller archive',
    type: refused,
    when: 'the archive is past its bound, in all, in one entry or in entries, and nothing of it landed',
});

export const otherDisk = new Mode({
    code: 'system.other-disk',
    repair: 'unmount or move what is mounted there yourself, then run it again',
    type: refused,
    when: 'something is mounted in the folder named, or what is mounted there could not be read, and an erase or a move never crosses a mount, so nothing changed',
});

export const elsewhere = new Mode({
    code: 'system.elsewhere',
    repair: 'look at what stands there: it was put by another program or by hand, and stays until it is moved by hand',
    type: refused,
    when: 'what stands at the name is no link to what was said, so it was kept',
});

export const apart = new Mode({
    code: 'system.apart',
    repair: 'name two things of the same folder',
    type: refused,
    when: 'the two names are not in one folder, and only the names of one folder trade places',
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

export const tooLong = new Mode({
    code: 'system.too-long',
    repair: 'run the step in the machine yourself, or plan it as smaller steps',
    type: failedType,
    when: 'a step run as root in a machine ran past its bound, so its run was ended; what it started there may still run, since no guard runs in a machine',
});

export const notMade = new Mode({
    code: 'system.not-made',
    repair: 'run the step on a machine Spwn made, or run it there yourself',
    type: refused,
    when: "the machine's record does not say Spwn made it, so nothing runs as root there and nothing was asked",
});

export const noDoor = new Mode({
    code: 'system.no-door',
    repair: 'run it on the machine itself, with its own Spwn',
    type: refused,
    when: 'the engine holds no door to the files of this machine: only the files of the Mac it runs on are reached',
});

export const rootRefused = new Mode({
    code: 'system.root-refused',
    repair: 'plan again, and give the rights when the plan asks for them',
    type: refused,
    when: 'the rights of an administrator were not given for the plan, so none of its steps ran',
});

export const notAdmin = new Mode({
    code: 'system.not-admin',
    repair: 'plan the step as the user, or install it through a plugin whose manifest says it needs the rights of an administrator',
    type: refused,
    when: 'a step claims to run as root, and no manifest of a plugin that says `sudo: true` vouches for it, so nothing of its plan runs',
});

export const escalates = new Mode({
    code: 'system.escalates',
    repair: 'plan the step as an admin step of a plugin that says it needs the rights of an administrator, which runs it through the one port of root',
    type: refused,
    when: 'a step that is no admin step runs a program that reaches root by itself, so nothing of its plan runs',
});

export const rootKept = new Mode({
    code: 'system.root-kept',
    repair: 'clear every sudo ticket of your account with `sudo -K` in a terminal, or wait five minutes',
    type: failedType,
    when: 'the rights of an administrator given for the plan could not be given back at its end',
});

export const rootUnsupervised = new Mode({
    code: 'system.root-unsupervised',
    repair: 'look for what the step started with `ps -U 0` in a terminal, and end it with `sudo kill`',
    type: failedType,
    when: 'the guard of a step run as root was killed before it ended what the step started, so some of it may still run as root',
});

export const failed = new Mode({
    code: 'system.failed',
    repair: 'run it again, and report the message above if it fails the same way',
    type: failedType,
    when: 'the computer did not answer as expected',
});

// value: the failure of a program that was never started: none was found, its context had ended, or the system refused
// the start. It crosses as any failure of its mode; whoever ran the program tells by it that nothing ran.
export class UnstartedError extends FailureError {
    constructor(mode: Mode, subject: string, cause?: unknown) {
        super(mode, subject, cause);
        this.name = 'UnstartedError';
    }
}

export const unsigned = new Mode({
    code: 'system.unsigned',
    repair: 'use a copy signed by its maker, as its release gives it',
    type: refused,
    when: 'the code is not signed, its signature does not hold under a strict check, or it names no team',
});
