import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { endedWithin, homed, inTree, unmade } from '../../__setup__/homes.ts';
import type { Place } from '../../__setup__/homes.ts';
import { cloned, doesOf, openedOver, said, started } from './fleet.ts';
import type { Said } from './fleet.ts';

// value: the owner's target fleet, the setup college's part 4 written whole, which no test of the green suite reads:
// what refuses it is the backlog of the setup lots, red on purpose until they land.
const target = join(import.meta.dir, '../target/studio-fleet');

// value: the Library name of every file of the target fleet, by its folder.
function namesIn(folder: string): readonly string[] {
    return readdirSync(join(target, folder))
        .filter((file) => file.endsWith('.yaml'))
        .map((file) => `@fleet/${file.slice(0, -'.yaml'.length)}`);
}

// value: the Machinefiles of the target each fake system plans: the Macs and the macOS VMs on the fake macOS, the
// Linux VMs on the fake Ubuntu; `base` on both.
const planned: Readonly<Record<'linux' | 'macos', readonly string[]>> = {
    linux: ['base', 'linux-dev', 'agent', 'bench', 'development-linux', 'development-linux-mini'],
    macos: [
        'base',
        'host',
        'workstation',
        'jterrazz-macbook-pro',
        'jterrazz-mac-mini',
        'macos-build',
        'macos-bench',
        'development-macos',
    ],
};

// value: what a refused run said, on one line per line it printed, its streams together.
function refusal(ran: Said): string {
    return `${ran.stderr}${ran.stdout}`.trim().replaceAll('\n', '\n        ');
}

let refused = 0;

// invariant: a run that ended other than 0 is printed with what it said, and counted; one that passed is printed
// with `ok`, so the list read is every run asked.
function told(system: string, words: readonly string[], ran: Said): void {
    const line = `${system}\t${words.join(' ')}`;
    if (ran.exit === 0) {
        process.stdout.write(`${line}\tok\n`);
        return;
    }
    refused += 1;
    process.stdout.write(`${line}\texit ${String(ran.exit)}\n        ${refusal(ran)}\n`);
}

// value: what the build refuses and the target keeps: a top-level key of a Machinefile, a word under one, or a
// plugin a pack or a Machinefile names that no source holds.
type Peel =
    | { readonly kind: 'key'; readonly key: string; readonly under: string }
    | { readonly kind: 'names'; readonly names: readonly string[] };

// value: the readers of a refusal, each the peel one kind of refusal names, tried in their order: a top-level key
// nothing owns, a word of `vm` the build retired, a plugin no source holds or with no way for the system, a plugin
// that does not fit the plugin API under `packs` or `plugins`, and last the key whose owner refused what it declares.
const readers: readonly ((text: string) => Peel | undefined)[] = [
    (text) => {
        const key = /nothing in this build owns that key[^\n]*: (?<key>[\w-]+)\n/u.exec(text)
            ?.groups?.key;
        return key === undefined ? undefined : { key, kind: 'key', under: '' };
    },
    (text) => {
        const key = /vm\.(?<key>[\w-]+) is no word of a Machinefile/u.exec(text)?.groups?.key;
        return key === undefined ? undefined : { key, kind: 'key', under: 'vm' };
    },
    (text) => {
        const name =
            /is held by no source of the Library: (?<name>@[\w/-]+)/u.exec(text)?.groups?.name ??
            /has no method for the system of the machine: (?<name>@[\w/-]+) on /u.exec(text)?.groups
                ?.name;
        return name === undefined ? undefined : { kind: 'names', names: [name] };
    },
    (text) => {
        const name =
            /under it: (?:packs|plugins): [^\n]*does not fit the plugin API[^@]*: (?<name>@[\w/-]+):/u.exec(
                text,
            )?.groups?.name;
        return name === undefined ? undefined : { kind: 'names', names: [name] };
    },
    (text) => {
        const key = /did not accept what the file declares under it: (?<key>[\w-]+):/u.exec(text)
            ?.groups?.key;
        return key === undefined ? undefined : { key, kind: 'key', under: '' };
    },
];

// value: what a refusal names that the next round may peel; none when it names nothing this script knows to peel.
function refusedWord(ran: Said): Peel | undefined {
    const text = `${ran.stderr}${ran.stdout}`;
    for (const read of readers) {
        const peel = read(text);
        if (peel !== undefined) {
            return peel;
        }
    }
    return undefined;
}

// value: every plugin the Library's validation said no source holds, once each.
function missingIn(validated: readonly Said[]): readonly string[] {
    const names = validated.flatMap((ran) =>
        [
            ...`${ran.stderr}${ran.stdout}`.matchAll(
                /names `(?<name>@[\w/-]+)`, which spwn does not hold/gu,
            ),
        ].map((found) => found.groups?.name ?? ''),
    );
    return [...new Set(names)].toSorted();
}

// value: the text of a file with a peel taken out: the lines that name a plugin peeled, or a key and its value, at the
// top level or under the top-level key named.
function without(text: string, peel: Peel): string {
    if (peel.kind === 'names') {
        return text
            .split('\n')
            .filter((line) => !peel.names.some((name) => line.trim() === `- '${name}'`))
            .join('\n');
    }
    const indent = peel.under === '' ? '' : '    ';
    const kept: string[] = [];
    let inside = false;
    let skipping = false;
    for (const line of text.split('\n')) {
        const top = /^[\w-]+:/u.test(line);
        if (top) {
            inside = peel.under !== '' && line.startsWith(`${peel.under}:`);
        }
        if ((peel.under === '' || inside) && line.startsWith(`${indent}${peel.key}:`)) {
            skipping = true;
            continue;
        }
        if (skipping && line.startsWith(`${indent} `) && !top) {
            continue;
        }
        skipping = false;
        kept.push(line);
    }
    return kept.join('\n');
}

// invariant: what the build refuses is taken out of every Machinefile and pack of the clone, by a commit of its
// owner, and the source updated to it, so the next refusal behind it shows; each peel is printed, a line of the
// backlog, never a repair of the target, whose fixture keeps every word.
function peeled(system: string, place: Place, clone: string, given: Peel): void {
    const emptied: string[] = [];
    if (given.kind === 'names') {
        const packs = join(clone, 'packs');
        for (const file of readdirSync(packs).filter((one) => one.endsWith('.yaml'))) {
            const path = join(packs, file);
            const text = without(readFileSync(path, 'utf8'), given);
            if (text.includes("    - '")) {
                writeFileSync(path, text);
            } else {
                emptied.push(`@fleet/${file.slice(0, -'.yaml'.length)}`);
            }
        }
    }
    const peel: Peel =
        given.kind === 'names' ? { kind: 'names', names: [...given.names, ...emptied] } : given;
    const machinefiles = join(clone, 'machinefiles');
    for (const file of readdirSync(machinefiles).filter((one) => one.endsWith('.yaml'))) {
        const path = join(machinefiles, file);
        writeFileSync(path, without(readFileSync(path, 'utf8'), peel));
    }
    for (const args of [
        ['add', '-A'],
        [
            '-c',
            'user.name=a',
            '-c',
            'user.email=a@a',
            'commit',
            '-q',
            '--allow-empty',
            '-m',
            'peel',
        ],
    ]) {
        inTree(
            ['/bin/sh', '-c', 'umask 022 && exec /usr/bin/git "$@"', 'git', '-C', clone, ...args],
            {
                HOME: join(clone, '..', '..'),
                PATH: '/usr/bin:/bin',
            },
        );
    }
    const what =
        peel.kind === 'names'
            ? `${String(peel.names.length)} plugins taken out of every pack and Machinefile: ${peel.names.join(' ')}`
            : peel.under === ''
              ? peel.key
              : `${peel.under}.${peel.key}`;
    process.stdout.write(`${system}\tpeeled, to read what it hid: ${what}\n`);
    told(system, ['sources', 'update', 'fleet'], said(place, ['sources', 'update', 'fleet']));
}

async function judged(system: 'linux' | 'macos'): Promise<void> {
    const { engine, place } = await openedOver(system);
    const made = await started(place);
    process.stdout.write(`${system}\tmachine dev made and started: ${String(made)}\n`);
    const clone = cloned(homed(), target);
    const ask = (words: readonly string[]): Said => {
        const ran = said(place, words);
        told(system, words, ran);
        return ran;
    };
    ask(['sources', 'add', 'fleet', '--clone', clone]);
    const validated = [...namesIn('machinefiles'), ...namesIn('packs'), ...namesIn('plugins')].map(
        (name) => ask(['library', 'validate', name]),
    );
    const missing = missingIn(validated);
    if (missing.length > 0) {
        peeled(system, place, clone, { kind: 'names', names: missing });
    }
    for (const name of planned[system]) {
        ask(['machinefile', 'validate', `@fleet/${name}`, '--on', 'dev']);
        for (let round = 0; round < 40; round += 1) {
            const followed = ask(['machinefile', 'follow', `@fleet/${name}`, '--on', 'dev']);
            const ran =
                followed.exit === 0 ? ask(['machinefile', 'plan', '--on', 'dev']) : followed;
            const peel = ran.exit === 0 ? undefined : refusedWord(ran);
            if (peel === undefined) {
                break;
            }
            peeled(system, place, clone, peel);
        }
        const steps = doesOf(said(place, ['machinefile', 'plan', '--on', 'dev', '--json']).stdout);
        process.stdout.write(
            `${system}\t@fleet/${name} plans ${String(steps.length)} steps once peeled\n`,
        );
        ask(['machinefile', 'plan', '--on', 'dev', '--phase', 'image']);
        ask(['machinefile', 'unfollow', '--on', 'dev', '--yes']);
    }
    await engine.stdin.end();
    process.stdout.write(`${system}\tengine ended: ${String(await endedWithin(engine))}\n`);
}

// invariant: the target is judged on the fake Ubuntu then the fake macOS, each in an engine and a home of its own,
// removed after; the run ends 1 while anything refuses it.
await judged('linux');
await judged('macos');
await unmade();
process.stdout.write(`refused: ${String(refused)}\n`);
process.exitCode = refused === 0 ? 0 : 1;
