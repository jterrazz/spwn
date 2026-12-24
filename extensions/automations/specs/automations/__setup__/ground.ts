import { newMachine } from '@spwn/core/engine/extensiontest';
import type { Machine, System } from '@spwn/core/engine/extensiontest';
import { systemOf } from '@spwn/core/engine/extensiontest/systems';
import type { Ask, Document, Extension } from '@spwn/core/extension';
import { defineSystem, macos } from '@spwn/test/double';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';

import { remove } from '../../../contract/automations.ts';
import { automations } from '../../../extension.ts';

// value: a job's file, which gives that label and runs that program.
export function plist(program: string, label = 'com.example.backup'): string {
    return `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict><key>Label</key><string>${label}</string><key>ProgramArguments</key><array><string>${program}</string><string>--now</string></array></dict></plist>
`;
}

// value: the program the user's backup runs, which is installed.
export const backup = '/usr/local/bin/backup';

export function lay(file: string, data: string): void {
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, data, { mode: 0o644 });
}

type Job = { readonly exit: number; readonly pid: number };

// value: a Mac whose job manager holds, for its user, a job that failed its last run, Spwn's own running, one of an
// app Spwn knows, one of the user's that waits, and one whose program is gone; the files of the last two laid in the
// user's `~/Library/LaunchAgents` of a real home, below root, beside the folder of every user's jobs.
export class Ground {
    readonly jobs: Record<string, Job> = {
        'com.example.backup': { exit: 0, pid: 0 },
        'com.example.gone': { exit: 0, pid: 0 },
        'com.example.sync': { exit: 78, pid: 0 },
        'com.google.keystone.agent': { exit: 0, pid: 0 },
        'sh.spwn.next': { exit: 0, pid: 812 },
    };
    readonly root: string;
    readonly home: string;

    constructor(root: string) {
        this.root = root;
        this.home = join(root, 'Users', 'owner');
        lay(join(this.agents(), 'com.example.backup.plist'), plist(backup));
        lay(
            join(this.agents(), 'com.example.gone.plist'),
            plist('/Applications/Gone.app/Contents/MacOS/gone', 'com.example.gone'),
        );
    }

    // value: the user's `~/Library/LaunchAgents`.
    agents(): string {
        return join(this.home, 'Library', 'LaunchAgents');
    }

    // value: the system of the Mac, its job manager holding the ground's jobs as they are when it is asked.
    system(): System {
        return systemOf(
            defineSystem({ ...macos, ground: { ...macos.ground, jobs: { ...this.jobs } } }),
        );
    }

    on(extension: Extension = automations()): Machine {
        return newMachine('mac', extension).on(this.system()).homed(this.home, backup);
    }
}

const folders: string[] = [];

export function mac(): Ground {
    const root = mkdtempSync(join(tmpdir(), 'automations-'));
    folders.push(root);
    return new Ground(root);
}

export function cleared(): void {
    for (const folder of folders.splice(0)) {
        rmSync(folder, { force: true, recursive: true });
    }
}

// value: what ran on the machine, the reads of the door aside.
export function runs(machine: Machine): readonly string[] {
    return machine.ran.filter((ran) => !/^(?:installed|read): /u.test(ran));
}

export function drawn(answer: string): Document {
    const blocks = automations().pages?.[0]?.blocks;
    if (blocks === undefined) {
        throw new Error('the extension draws no page of blocks');
    }
    return blocks(answer);
}

// value: the removals a document offers: the asks of every row's cell that makes `automations.remove`.
export function removals(document: Document): readonly Ask[] {
    return document.blocks
        .flatMap((block) => (block.kind === 'table' ? block.rows.flat() : []))
        .flatMap((cell) =>
            cell.kind === 'action' &&
            cell.action?.kind === 'call' &&
            cell.action.call === remove.name
                ? [cell.action]
                : [],
        );
}

// value: the command of a removal of that label, typed again.
export function removing(label: string): readonly string[] {
    return ['automations', 'remove', '--on', 'mac', label, '--confirm', label];
}
