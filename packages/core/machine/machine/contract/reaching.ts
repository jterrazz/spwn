import type { Acts, Plans } from '../../../kernel/call/call.ts';
import { sharedHostKey } from './alike.ts';
import { uncopied } from './cancelled.ts';
import { copied, reached } from './documents.ts';
import type { Copied, Reached } from './documents.ts';
import { ofThisMac } from './ends.ts';
import { copyInput, execInput, machineInput } from './inputs.ts';
import {
    badCommand,
    badName,
    badPath,
    elsewhere,
    exists,
    hostFailed,
    noMachine,
    unpinned,
} from './modes.ts';
import { carried, entered, ran } from './opened.ts';
import { idle } from './resting.ts';

export const copy: Plans<typeof copyInput, Copied> = {
    answers: copied,
    errors: [badPath, badName, noMachine, ...idle, exists, unpinned, ...uncopied, hostFailed],
    example: 'machines cp ./report.pdf build:~/Documents/',
    far: true,
    halts: true,
    here: (input) => ofThisMac(input.source) || ofThisMac(input.destination),
    inputs: copyInput,
    mark: 'plans',
    name: 'machines.cp',
    scope: carried,
    summary:
        'Copy a file or a folder between this Mac and a machine, or between two machines; what is there is replaced whole only when it is asked.',
};

export const ssh: Acts<typeof machineInput, Reached> = {
    answers: reached,
    errors: [badName, noMachine, elsewhere, ...idle, unpinned, sharedHostKey, hostFailed],
    example: 'machines ssh dev',
    inputs: machineInput,
    mark: 'acts',
    name: 'machines.ssh',
    scope: entered,
    summary:
        'Open a terminal session in a machine of this Mac, as its user, through your own ssh and the host key pinned for it.',
};

export const exec: Acts<typeof execInput, Reached> = {
    answers: reached,
    errors: [
        badName,
        badCommand,
        noMachine,
        elsewhere,
        ...idle,
        unpinned,
        sharedHostKey,
        hostFailed,
    ],
    example: 'machines exec dev -- uname -a',
    inputs: execInput,
    mark: 'acts',
    name: 'machines.exec',
    scope: ran,
    summary:
        "Run one command in a machine of this Mac and print its output; the exit code is the command's.",
};
