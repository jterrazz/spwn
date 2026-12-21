import { failed, notFound, refused } from '@spwn/core/kernel/failure/failure';
import { Mode } from '@spwn/core/kernel/failure/mode';

export const badName = new Mode({
    code: 'library.bad-name',
    repair: 'name a file of yours bare, `agent-ready`, and one that ships `@spwn/agent-ready`',
    type: refused,
    when: 'the name is neither a bare name of yours nor `@<source>/<name>`, each part lowercase letters, digits, dots and dashes',
});

export const badKind = new Mode({
    code: 'library.bad-kind',
    repair: 'give one of the kinds',
    type: refused,
    when: "the kind is none of the Library's: image, plugin, pack, template, machinefile",
});

export const noFile = new Mode({
    code: 'library.no-file',
    repair: 'run `library list` to read the names, each with its source',
    type: notFound,
    when: 'the source the name says holds no file of that name; no other source is looked in',
});

export const noSource = new Mode({
    code: 'library.no-source',
    repair: 'run `sources list` to read the names, or follow it with `sources add`',
    type: notFound,
    when: 'this Mac follows no shared source of that name',
});

export const exists = new Mode({
    code: 'library.exists',
    repair: 'give another name, or change the file you have by hand',
    type: refused,
    when: 'a file of yours already holds that name, and the Library never writes over a file of yours',
});

export const notYours = new Mode({
    code: 'library.not-yours',
    repair: 'copy it to yours with `library copy`, then change the reference to it',
    type: refused,
    when: 'the file ships with Spwn or comes from a shared source, so it is not yours to change',
});

export const invalid = new Mode({
    code: 'library.invalid',
    repair: 'change each file by hand as its line says: the Library never rewrites a file of yours',
    type: refused,
    when: 'a file breaks the layout of the Library or names a file no source holds, as each line above says',
});

class InvalidFolder extends Mode {
    override readonly repair =
        'give a path like `--folder team/library` without .., or omit --folder for the repository root';
    override readonly when = '--folder must name a relative subdirectory inside the repository';
}

export const invalidFolder = new InvalidFolder(invalid);

export const unreadable = new Mode({
    code: 'library.unreadable',
    repair: 'check the rights of the folder named above, then run it again',
    type: failed,
    when: 'the files of a source could not be read or written',
});

export const reserved = new Mode({
    code: 'library.reserved',
    repair: 'give the shared source another name',
    type: refused,
    when: '`spwn` and `yours` are the names of the two sources the program has, and no shared source takes one',
});

export const badAddress = new Mode({
    code: 'library.bad-address',
    repair: 'give the https or the ssh address of the repository',
    type: refused,
    when: 'the address is no git repository over https or ssh: a path, `file://`, `http://` and a transport git runs as a program are refused',
});

export const signedAddress = new Mode({
    code: 'library.signed-address',
    repair: 'give the address without the sign-in: git signs in with your own credentials',
    type: refused,
    when: 'the address carries a sign-in, which would be kept in the memory and printed; it is not repeated here',
});

export const taken = new Mode({
    code: 'library.taken',
    repair: 'give another name, or remove the one you follow first',
    type: refused,
    when: 'a source of that name is already followed at another address, and a source is never written over',
});

export const unreachable = new Mode({
    code: 'library.unreachable',
    repair: 'check the address and that git signs in to it alone, `git ls-remote <address>`, then run it again',
    type: failed,
    when: 'git could not reach the repository or sign in to it, and never asks for a password: what this Mac held of the source is kept as it was',
});

export const cloneMoved = new Mode({
    code: 'library.clone-moved',
    repair: 'run `sources update <name>` to read it at its new commit, and see what changed',
    type: refused,
    when: 'the HEAD of the clone is no longer the commit its record holds, so nothing of it is read until you take that commit',
});

export const cloneForeign = new Mode({
    code: 'library.clone-foreign',
    repair: 'give a clone of your own, whose folder and .git are yours, written by you alone, no link, that borrows no other store and keeps no configuration of its work tree',
    type: refused,
    when: 'the clone, its .git, or the objects, refs, refs/heads, HEAD, packed-refs, config or config.worktree in it, is a link, belongs to another user or may be written by others, or the clone borrows the store of another repository by alternates or commondir, or its configuration turns extensions.worktreeConfig on',
});

export const notFollowed = new Mode({
    code: 'library.not-followed',
    repair: 'run `sources list` to read the names',
    type: notFound,
    when: 'this Mac follows no shared source of that name',
});

export const unkept = new Mode({
    code: 'library.unkept',
    repair: 'open Spwn, then run it again',
    type: failed,
    when: 'the memory could not keep or read the sources this Mac follows',
});
