import { guest, guestMarker } from '@spwn/test/bin';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { theirs } from './homes.ts';
import { ownPath } from './kept.ts';

// value: the way a proof of the engine on the real kernel is declared: it runs where the host says it is a marked
// throwaway guest ("Machines, revised"), and nowhere else.
export const onGuest = guest(guestMarker) ? describe : describe.skip;

// value: the files a program of the owner's writes of its own on its first run whoever runs it, the owner's own use
// included, by their whole path in the home: `gh`'s device id and its folder, and npm's empty `.npm` folder. Only
// these, never a folder's whole content: any other file of that program, or of another, is still a write.
export const programsOwn: readonly string[] = [
    '.local/state/gh',
    '.local/state/gh/device-id',
    '.npm',
];

// value: whether a new path of the home is the engine's own, or one of `programsOwn`.
export function ownOrProgramsOwn(name: string): boolean {
    return ownPath(name) || programsOwn.includes(name);
}

// value: the looking calls of the pages the desktop draws from the engine that the shipped engine composes: its
// status, what needs the owner, and the permissions of this Mac.
export const looking = [['status'], ['needs', 'list'], ['permissions', 'list']] as const;

// value: the one line the desktop asks to draw the Overview of every machine, on a connection of its own.
export const overviewOfEvery = '{"call":"pages.read","input":{"page":"machine/overview"}}';

// value: what the door says of a program it was handed by a name no folder of its PATH holds.
export const unfound = 'nor a name on the path';

// value: a home seeded with what another program and the owner keep in it: another program's state with its socket,
// a command of its own in `~/.local/bin`, its data and settings, the owner's ssh configuration and shell file.
export function seeded(home: string): void {
    theirs(join(home, '.local', 'state', 'other'));
    for (const [name, content, mode] of [
        ['.local/share/other/machines.json', '[]\n', 0o600],
        ['.local/bin/other', '#!/bin/sh\nexit 0\n', 0o755],
        ['.config/other/settings.yaml', 'theme: dark\n', 0o600],
        ['.ssh/config', 'Host dev\n  HostName 10.0.0.2\n', 0o600],
        ['.zshrc', 'export EDITOR=vi\n', 0o644],
    ] as const) {
        mkdirSync(join(home, name, '..'), { mode: 0o700, recursive: true });
        writeFileSync(join(home, name), content, { mode });
    }
}

// value: the script a sample of Activity runs in the shell of a Mac: each of its programs prints and changes nothing.
const sampled = [
    'exec 2>/dev/null',
    'export LC_ALL=C',
    String.raw`mark() { printf '\n== %s %s\n' "$1" "$2"; }`,
    'system=$(uname -s); ended=$?',
    'echo "$system"; mark kernel "$ended"',
    'case $system in',
    'Linux)',
    'nproc; mark processors $?',
    'cat /proc/loadavg; mark load $?',
    'cat /proc/meminfo; mark memory $?',
    'df -Pk /; mark disk $?',
    'cat /proc/diskstats; mark written $?',
    'cat /proc/net/dev; mark received $?',
    ';;',
    'Darwin)',
    'sysctl -n hw.ncpu; mark processors $?',
    'sysctl -n vm.loadavg; mark load $?',
    'sysctl -n hw.memsize hw.pagesize vm.page_free_count vm.page_speculative_count vm.page_pageable_external_count vm.page_purgeable_count; mark memory $?',
    'df -Pk /System/Volumes/Data; mark disk $?',
    'ioreg -r -c IOBlockStorageDriver -k Statistics; mark written $?',
    'netstat -ib; mark received $?',
    ';;',
    'esac',
    'exit 0',
].join('\n');

// value: every read the pages of This Mac ask of it while it is only looked at, by its words, each a read that changes
// nothing: the signed-in accounts, the disk, the power, the clock, the home, the jobs, the kernel, the architecture,
// the version of macOS, the listeners, and the one script of a sample; the facts of This
// Mac are three of them. The engine reaches its own machines through Spwn's ssh files alone.
export const readsOnAMac: readonly (readonly string[])[] = [
    ['gh', 'api', 'user', '--jq', '.login'],
    ['npm', 'whoami', '--logs-max=0'],
    ['df', '-Pk', '/'],
    ['df', '-Pk', '/System/Volumes/Data'],
    ['pmset', '-g', 'batt'],
    ['date', '-u', '+%Y-%m-%dT%H:%M:%SZ'],
    ['printenv', 'HOME'],
    ['launchctl', 'list'],
    ['uname', '-s'],
    ['uname', '-m'],
    ['sw_vers', '-productVersion'],
    ['lsof', '-nP', '-iTCP', '-sTCP:LISTEN', '-Fnc'],
    ['/bin/sh', '-c', sampled],
];

// value: the reads whose last word is a folder, any of them: the size of a folder Storage measures.
export const readsOfAFolder: readonly (readonly string[])[] = [
    ['/usr/bin/env', 'LC_ALL=C', '/usr/bin/du', '-skPx'],
];

// value: a run as a recorder writes it down, on one line: the name of its program, then each word in brackets.
export function recorded(argv: readonly string[]): string {
    return [
        argv[0] ?? '',
        ...argv.slice(1).map((word) => `[${word.replaceAll('\n', String.raw`\n`)}]`),
    ].join(' ');
}

// value: whether a recorded line is the read its words begin with, given exactly one folder more.
export function ofOneFolder(line: string, read: readonly string[]): boolean {
    const begun = `${recorded(read)} [`;
    if (!line.startsWith(begun)) {
        return false;
    }
    const folder = line.slice(begun.length);
    return folder.endsWith(']') && !folder.includes('] [');
}

// value: the list that pins the reads of a Mac: one line for each, its words as a recorder writes them, a tab, and
// why it changes nothing.
export const readsPinned = join(import.meta.dirname, '..', 'footprint', 'reads-on-a-mac.txt');

// value: the looking calls of the pages a Mac draws of itself, asked of the engine as the window asks them: its
// Overview, Storage, Sign-ins, Activity, Automations, Awake, Ports and Servers, and the beat of its clock the window
// gives it, then the beat of a machine.
export const lookingAtAMac = [
    '{"call":"overview.read","input":{"machine":"This Mac"}}',
    '{"call":"storage.show","input":{"machine":"This Mac"}}',
    '{"call":"accounts.list","input":{"machine":"This Mac"}}',
    '{"call":"activity.show","input":{"machine":"This Mac"}}',
    '{"call":"automations.list","input":{"machine":"This Mac","all":"true"}}',
    '{"call":"awake.show","input":{"machine":"This Mac"}}',
    '{"call":"ports.list","input":{"machine":"This Mac"}}',
    '{"call":"servers.list","input":{"machine":"This Mac"}}',
    '{"call":"engine.beat","input":{"machine":"This Mac"}}',
    '{"call":"engine.beat","input":{"machine":"dev"}}',
];

// value: what a line the engine answered is: an answer, or the code of the failure it was refused with.
export function outcome(said: string): string {
    const [line = ''] = said.split('\n');
    if (line.startsWith('{"answer"')) {
        return 'answer';
    }
    return /"code":"(?<code>[^"]+)"/u.exec(line)?.groups?.code ?? line;
}
