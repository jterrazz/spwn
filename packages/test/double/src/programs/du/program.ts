import { posix } from 'node:path';

import { defineModel } from '../../define.ts';
import { clean, reads, refused, said } from '../../program.ts';
import type { Condition, Respond } from '../../program.ts';

const block = 4096;

function blocks(content: string): number {
    return Math.trunc((Buffer.byteLength(content) + block - 1) / block) * (block / 1024);
}

// value: the folder and every folder under it the state holds, made, owned, given a mode, or holding a file, in order.
function folders(state: Condition, at: string): string[] {
    const found = new Set([at]);
    for (const named of [
        ...Object.keys(state.folders),
        ...Object.keys(state.owners),
        ...Object.keys(state.modes),
    ]) {
        if (!(named in state.files) && named.startsWith(`${at}/`)) {
            found.add(clean(named));
        }
    }
    for (const file of Object.keys(state.files)) {
        for (
            let folder = posix.dirname(file);
            folder.startsWith(`${at}/`);
            folder = posix.dirname(folder)
        ) {
            found.add(folder);
        }
    }
    return [...found].toSorted();
}

// invariant: the machine's user reads a folder its mode lets its owner read when it owns it, or lets everyone read.
function readable(state: Condition, folder: string): boolean {
    const [, other] = state.owner(folder).account();
    return reads(state.mode(folder), other);
}

function refusal(linux: boolean, named: string, gone: boolean): string {
    if (gone) {
        return linux
            ? `du: cannot access '${named}': No such file or directory\n`
            : `du: ${named}: No such file or directory\n`;
    }
    return linux
        ? `du: cannot read directory '${named}': Permission denied\n`
        : `du: ${named}: Permission denied\n`;
}

function folderSize(state: Condition, at: string, given: string): ReturnType<typeof said> {
    const linux = state.hardware.kernel === 'Linux';
    const every = folders(state, at);
    const closed = every.filter((folder) => !readable(state, folder));
    const seen = (path: string): boolean => !closed.some((folder) => path.startsWith(`${folder}/`));
    const within = every.filter(seen);
    const unreadable = closed.filter(seen);
    const files = Object.entries(state.files).filter(
        ([file]) => file.startsWith(`${at}/`) && seen(file),
    );
    // invariant: a Mac's `du` says no line for a folder it was given and can not read; Ubuntu's counts its own block.
    const silent = !linux && unreadable.includes(at);
    const kibibytes =
        (linux ? within.length * (block / 1024) : 0) +
        files.reduce((sum, [, held]) => sum + blocks(held), 0);
    const stderr = unreadable
        .map((folder) => refusal(linux, given + folder.slice(at.length), false))
        .join('');
    return said({
        exit: unreadable.length > 0 ? 1 : 0,
        stderr,
        stdout: silent ? '' : `${kibibytes}\t${given}\n`,
    });
}

const size: Respond = (state, words) => {
    const given = words.path ?? '';
    const at = clean(posix.isAbsolute(given) ? given : posix.join(state.workdir, given));
    const { kernel } = state.hardware;
    if (kernel !== 'Linux' && kernel !== 'Darwin') {
        return [refused, state];
    }
    if (!state.exists(at)) {
        return [said({ exit: 1, stderr: refusal(kernel === 'Linux', given, true) }), state];
    }
    const content = state.files[at];
    return [
        content === undefined
            ? folderSize(state, at, given)
            : said({ stdout: `${blocks(content)}\t${given}\n` }),
        state,
    ];
};

export const program = defineModel({
    scenarios: [{ respond: size, shape: '-skPx <path>' }],
    description:
        "`du -skPx <path>`, the kibibytes a file or a folder takes in blocks of 4 KiB, a Linux folder a block of its own, said before the path as given; a path not there and a folder the user cannot read are said in each du's words, and what such a folder holds is not counted; a Mac's says no size at all for the folder it was given when it can not read it.",
    program: 'du',
});
