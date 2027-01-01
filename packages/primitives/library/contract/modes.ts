import { failed, notFound, refused } from '@spwn/core/kernel/failure/failure';
import { Mode } from '@spwn/core/kernel/failure/mode';

export const badName = new Mode({
    code: 'library.bad-name',
    repair: 'use a name like `agent-ready` with lowercase letters, digits, dots and dashes',
    type: refused,
    when: 'the Library needs a file name or a reference like `@spwn/agent-ready`',
});

export const badKind = new Mode({
    code: 'library.bad-kind',
    repair: 'give one of the kinds',
    type: refused,
    when: "the kind is none of the Library's: image, plugin, pack, template, machinefile",
});

export const noFile = new Mode({
    code: 'library.no-file',
    repair: 'run `spwn library list` to read the names, each with its source',
    type: notFound,
    when: 'the source the name says holds no file of that name; no other source is looked in',
});

export const noSource = new Mode({
    code: 'library.no-source',
    repair: 'run `spwn sources list` to read the names, open a folder with `spwn sources open`, or follow a repository with `spwn sources add`',
    type: notFound,
    when: 'this Mac follows no shared source of that name',
});

export const exists = new Mode({
    code: 'library.exists',
    repair: 'give another name, or change the file you have by hand',
    type: refused,
    when: 'a file already holds that name there, and the Library never writes over a file of yours',
});

export const notYours = new Mode({
    code: 'library.not-yours',
    repair: 'copy it to yours with `spwn library copy`, then change the reference to it',
    type: refused,
    when: 'the file ships with Spwn or comes from an address, so it is not yours to change',
});

export const invalid = new Mode({
    code: 'library.invalid',
    repair: 'correct the listed files or references, then run `spwn library validate` again',
    type: refused,
    when: 'the Library found an unexpected file layout or a missing reference',
});

// value: a mode said in the words of one of its cases, with the repair of that case.
export class Worded extends Mode {
    override readonly repair: string;
    override readonly when: string;

    constructor(of: Mode, says: { readonly repair: string; readonly when: string }) {
        super(of);
        this.repair = says.repair;
        this.when = says.when;
    }
}

export const unwritable = new Worded(badName, {
    repair: 'rename the folder, or the one around it, without that character, then open it again',
    when: 'the path of a folder holds a tab, a new line or another character that is no letter, so it is never opened',
});

export const invalidFolder = new Worded(invalid, {
    repair: 'give a path like `--folder team/library` without .., or omit --folder for the repository root',
    when: '--folder must name a relative subdirectory inside the repository',
});

export const unreadable = new Mode({
    code: 'library.unreadable',
    repair: 'check that the path exists and that you have permission to access it',
    type: failed,
    when: 'the files of a source could not be read or written',
});

export const noGit = new Worded(unreadable, {
    repair: "install Apple's developer tools with `xcode-select --install`, then run it again; Homebrew's Git does as well",
    when: 'this Mac has no Git that Spwn can use, so nothing of the source was read',
});

export const reserved = new Mode({
    code: 'library.reserved',
    repair: 'give the shared source another name',
    type: refused,
    when: '`spwn` and `yours` are the names of the two sources the program has, and no shared source takes one',
});

export const badAddress = new Mode({
    code: 'library.bad-address',
    repair: 'copy the HTTPS or SSH clone URL from the repository',
    type: refused,
    when: 'the source address must be an HTTPS or SSH Git URL',
});

export const signedAddress = new Mode({
    code: 'library.signed-address',
    repair: 'remove the sign-in details from the URL and let Git handle authentication',
    type: refused,
    when: 'the repository URL includes sign-in details that Spwn would have to save',
});

export const taken = new Mode({
    code: 'library.taken',
    repair: 'give another name, or remove the source you have first with `spwn sources remove`',
    type: refused,
    when: 'that name, or that folder, already belongs to a source of this Mac, and a source is never written over',
});

export const unreachable = new Mode({
    code: 'library.unreachable',
    repair: 'check the local destination and verify repository access with `git ls-remote <address>` before retrying',
    type: failed,
    when: 'Git could not download the source, so Spwn kept any previous copy',
});

export const folderForeign = new Mode({
    code: 'library.folder-foreign',
    repair: 'make what the cause names yours alone, with `chmod -R go-w <path>` when others may write it, then run it again',
    type: refused,
    when: 'a folder is read only while it stands where you opened it, and it and its files are yours, written by you alone, and no link',
});

export const folderRefused = new Mode({
    code: 'library.folder-refused',
    repair: 'give a folder of your own inside your home, like `~/fleet`',
    type: refused,
    when: 'the root of the disk, your home itself and the data of Spwn are never opened as a source',
});

// value: what sets a folder that no longer stands where it was opened right: each of the three works as it is written.
const placedAgain =
    'put the folder back, open it where it is now with `spwn sources open <path> --name <name>`, or forget it with `spwn sources remove <name>`';

export const noFolder = new Worded(unreadable, {
    repair: placedAgain,
    when: 'the folder is not there, so nothing of it was read',
});

export const folderMoved = new Worded(folderForeign, {
    repair: placedAgain,
    when: 'the path leads somewhere else than the folder itself, so nothing was read',
});

export const folderLinked = new Worded(folderForeign, {
    repair: 'put the file or the folder itself in place of the link the cause names, then run it again',
    when: 'a link in a folder is never followed, so nothing of what it leads to was read',
});

export const readLive = new Mode({
    code: 'library.read-live',
    repair: 'edit its files: the next read shows them',
    type: refused,
    when: 'a folder is read as it is, so there is nothing to update',
});

export const notFollowed = new Mode({
    code: 'library.not-followed',
    repair: 'run `spwn sources list` to read the names',
    type: notFound,
    when: 'this Mac follows no shared source of that name',
});

export const unkept = new Mode({
    code: 'library.unkept',
    repair: 'read the cause above: when the disk is full, free some space and run it again; when a record is damaged, run `spwn memory reset --record <record> --plan`, <record> being the one the cause names, then the same with `--confirm reset`: that source alone is set aside, and no other changes',
    type: failed,
    when: 'the memory could not keep or read the sources this Mac follows',
});
