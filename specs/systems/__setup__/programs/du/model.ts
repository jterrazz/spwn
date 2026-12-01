import { posix } from 'node:path';

import { clean, said, unproven } from '../../program.ts';
import type { Model, Respond, State } from '../../program.ts';

const block = 4096;

function blocks(content: string): number {
    return Math.trunc((Buffer.byteLength(content) + block - 1) / block) * (block / 1024);
}

// value: the folder and every folder under it the state holds, made, owned, given a mode, or holding a file, in order.
function folders(state: State, at: string): string[] {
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

// invariant: a folder is read by the machine's user when its mode lets its owner read it and that owner is the user,
// or lets everyone read it.
function readable(state: State, folder: string): boolean {
    const mode = state.mode(folder);
    const [, other] = state.owner(folder).account();
    return other ? (mode & 0o004) !== 0 : (mode & 0o400) !== 0;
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

const size: Respond = (state, words) => {
    const given = words.path ?? '';
    const at = clean(posix.isAbsolute(given) ? given : posix.join(state.workdir, given));
    const linux = state.hardware.kernel === 'Linux';
    if (!linux && state.hardware.kernel !== 'Darwin') {
        return [unproven, state];
    }
    if (!state.exists(at)) {
        return [said({ exit: 1, stderr: refusal(linux, given, true) }), state];
    }
    const content = state.files[at];
    if (content !== undefined) {
        return [said({ stdout: `${blocks(content)}\t${given}\n` }), state];
    }
    let kibibytes = 0;
    const refused: string[] = [];
    for (const folder of folders(state, at)) {
        kibibytes += linux ? block / 1024 : 0;
        if (!readable(state, folder)) {
            refused.push(folder);
        }
    }
    for (const [file, held] of Object.entries(state.files)) {
        if (file.startsWith(`${at}/`) && !refused.some((folder) => file.startsWith(`${folder}/`))) {
            kibibytes += blocks(held);
        }
    }
    const stderr = refused
        .map((folder) => refusal(linux, given + folder.slice(at.length), false))
        .join('');
    return [
        said({ exit: refused.length > 0 ? 1 : 0, stderr, stdout: `${kibibytes}\t${given}\n` }),
        state,
    ];
};

// value: `du -skPx <path>`, the kibibytes a file or a folder takes on its disk, said before the path as it was given,
// a relative one from the folder the run starts in. A file takes its bytes in whole blocks of 4 KiB; on Linux a folder
// takes one block of its own, on a Mac none. A path that is not there says so and exits 1; a folder under it the user
// cannot read is said by its path, its files are not counted, and the run exits 1 after the total. A state whose
// kernel is neither is unproven. It reads nothing of a machine it writes.
export function model(): Model {
    return { claims: [{ answer: size, shape: '-skPx <path>' }], program: 'du' };
}
