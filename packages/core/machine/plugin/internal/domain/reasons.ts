// value: why a copy is left, as a sentence of one copy, then of several.
const whys = {
    apart: [
        'the global packages of its manager and the files it keeps of them do not agree, so an update could touch the others',
        'the global packages of their manager and the files it keeps of them do not agree, so an update could touch the others',
    ],
    asked: [
        'its manager kept it: another of its files asks for it, or a program still runs from it',
        'their manager kept them: another of its files asks for them, or a program still runs from them',
    ],
    changed: ['the installed copy changed', 'the installed copies changed'],
    confirmed: ['it was confirmed for updates only', 'they were confirmed for updates only'],
    closed: [
        'its manager cannot write its folder of commands',
        'their manager cannot write its folder of commands',
    ],
    crowded: [
        'a command of the new version is already there as something else',
        'commands of the new versions are already there as something else',
    ],
    first: [
        'it was there when this plugin was installed, and Spwn does not know who installed it',
        'they were there before their plugins, and Spwn does not know who installed them',
    ],
    needed: ['another plugin needs it', 'other plugins need them'],
    seen: [
        'it is on the machine, and Spwn does not know who installed it',
        'they are on the machine, and Spwn does not know who installed them',
    ],
    unclear: [
        'its manager does not say which commands the new version brings',
        'their manager does not say which commands the new versions bring',
    ],
    unfinished: ['an unfinished move left it', 'an unfinished move left them'],
    unknown: [
        'no receipt, so Spwn does not know who installed it',
        'no receipt, so Spwn does not know who installed them',
    ],
    unlinked: [
        'the new version brings a command, and nothing can be written in ~/.local/bin, where a shell finds it',
        'the new versions bring commands, and nothing can be written in ~/.local/bin, where a shell finds them',
    ],
    unreadable: [
        'the installed copy is missing or its receipt is unreadable',
        'the installed copies are missing or their receipts are unreadable',
    ],
} as const;

export type Why = 'unsure' | keyof typeof whys;

export function reasonOf(why: Why, several = false): string {
    return whys[why === 'unsure' ? 'unknown' : why][several ? 1 : 0];
}
