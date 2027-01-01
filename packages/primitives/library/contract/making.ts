import { meanwhile, valueRefused } from './changing.ts';
import {
    badName,
    exists,
    folderForeign,
    folderRefused,
    invalid,
    noSource,
    unreadable,
    Worded,
} from './modes.ts';

const makeAgain = 'then ask for the plan again';

export const textInvalid = new Worded(invalid, {
    repair: `correct the line the cause names, ${makeAgain}`,
    when: 'the text is no valid file of that kind, so no file was made',
});

export const textUnplanned = new Worded(valueRefused, {
    repair: `correct what the cause names, ${makeAgain}`,
    when: 'no machine could be planned from this text, so no file was made',
});

export const planMoved = new Worded(meanwhile, {
    repair: 'ask for the plan again, and read it before you write',
    when: 'the text, the folder or what the text names is no longer what the plan said, so no file was made',
});

export const newDiskFull = new Worded(unreadable, {
    repair: 'free some space on that disk, then run it again',
    when: 'the disk is full, so no file was made',
});

export const newFolderLocked = new Worded(unreadable, {
    repair: 'let yourself write in that folder (Get Info in Finder, or `chmod u+w <path>`), or give another folder',
    when: 'the folder is locked or read only, so no file was made',
});

export const newFolderGone = new Worded(unreadable, {
    repair: 'put the folder back where it was, or give another one',
    when: 'the folder is not there any more, so no file was made',
});

/** Every way a new file made from a text is refused, by the name a program tells it by. */
export const unmade = {
    badName,
    exists,
    folderForeign,
    folderRefused,
    newDiskFull,
    newFolderGone,
    newFolderLocked,
    noSource,
    planMoved,
    textInvalid,
    textUnplanned,
};
