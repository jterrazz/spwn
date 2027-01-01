import { refused } from '@spwn/core/kernel/failure/failure';
import { Mode } from '@spwn/core/kernel/failure/mode';

export const inherited = new Mode({
    code: 'library.inherited',
    repair: 'change the file the cause names, or run it again with `--own`, which first copies here all it inherits',
    type: refused,
    when: "a list, or a size, written in a file replaces its parent's whole, and this file has none of its own",
});

export const throughPack = new Mode({
    code: 'library.through-pack',
    repair: 'drop the plugin from the pack the cause names, or drop the pack from this file',
    type: refused,
    when: 'the plugin comes from a pack, so the file has no line of it to drop',
});

export const unreachablePiece = new Mode({
    code: 'library.unreachable-piece',
    repair: 'copy the piece into the folder with `spwn library copy <name> @<folder>/<name>`, then name the copy',
    type: refused,
    when: 'a file of a shared folder cannot name a file of yours, which the others do not have',
});

export const byHand = new Mode({
    code: 'library.by-hand',
    repair: 'open the file the cause names and change that line yourself',
    type: refused,
    when: 'the file is written in a way Spwn cannot change without touching something else, so it was left as it is',
});

export const meanwhile = new Mode({
    code: 'library.meanwhile',
    repair: 'read the file again, then run the change again',
    type: refused,
    when: 'the file was changed by someone else meanwhile, and their text was kept',
});

export const valueRefused = new Mode({
    code: 'library.value-refused',
    repair: 'read the cause, and ask for a change the file can take',
    type: refused,
    when: 'the file would no longer be valid, or no longer have a plan, so nothing was written',
});
