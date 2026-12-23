import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { endedWithin, homed, unmade } from '../../__setup__/homes.ts';
import type { Place } from '../../__setup__/homes.ts';
import { cloned, doesOf, openedOver, said, started } from './fleet.ts';
import type { Said } from './fleet.ts';
import { repeats } from './restated.ts';
import { committed, folders, namesIn, privateFleet, probesOf, served, targets } from './targets.ts';
import type { Target } from './targets.ts';

// value: what a refused run said, on one line per line it printed, its streams together.
function refusal(ran: Said): string {
    return `${ran.stderr}${ran.stdout}`.trim().replaceAll('\n', '\n        ');
}

let refused = 0;

// invariant: a run that ended other than 0 is printed with what it said, and counted unless asked not to; one that
// passed is printed with `ok`, so the list read is every run asked.
function told(system: string, words: readonly string[], ran: Said, counted = true): void {
    const line = `${system}\t${words.join(' ')}`;
    if (ran.exit === 0) {
        process.stdout.write(`${line}\tok\n`);
        return;
    }
    if (counted) {
        refused += 1;
    }
    process.stdout.write(`${line}\texit ${String(ran.exit)}\n        ${refusal(ran)}\n`);
}

// value: what the build refuses and the target keeps: a top-level key of a Machinefile, a word under one, a plugin a
// pack or a Machinefile names that no source holds, or the pins of the entries of `plugins`.
type Peel =
    | { readonly kind: 'key'; readonly key: string; readonly under: string }
    | { readonly kind: 'names'; readonly names: readonly string[] }
    | { readonly kind: 'pins' };

// value: the readers of a refusal, each the peel one kind of refusal names, tried in their order: a top-level key
// nothing owns, a word of `vm` the build does not read, a plugin no source holds or with no way for the system, an entry of
// `plugins` written with its pin, a plugin that does not fit the plugin API under `packs` or `plugins`, and last the
// key whose owner refused what it declares.
const readers: readonly ((text: string) => Peel | undefined)[] = [
    (text) => {
        const key = /nothing in this build owns that key[^\n]*: (?<key>[\w-]+)\n/u.exec(text)
            ?.groups?.key;
        return key === undefined ? undefined : { key, kind: 'key', under: '' };
    },
    (text) => {
        const key = /under it: vm: json: unknown field "(?<key>[\w-]+)"/u.exec(text)?.groups?.key;
        return key === undefined ? undefined : { key, kind: 'key', under: 'vm' };
    },
    (text) => {
        const name =
            /is held by no source of the Library: (?<name>@[\w/-]+)/u.exec(text)?.groups?.name ??
            /has no method for the system of the machine: (?<name>@[\w/-]+) on /u.exec(text)?.groups
                ?.name;
        return name === undefined ? undefined : { kind: 'names', names: [name] };
    },
    (text) =>
        /under it: plugins: json: the document holds a document, not a text/u.test(text)
            ? { kind: 'pins' }
            : undefined,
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

// value: the text of a file with a key and its value taken out, at the top level or under the top-level key named.
function withoutKey(text: string, peel: Extract<Peel, { kind: 'key' }>): string {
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

// value: the text of a file with a peel taken out: the lines that name a plugin peeled, an entry's pin with its name
// kept, or a key and its value.
function without(text: string, peel: Peel): string {
    if (peel.kind === 'pins') {
        return text.replaceAll(
            /^(?<lead> {4}- )\{ name: (?<name>'[^']+')[^}\n]*\}$/gmu,
            '$<lead>$<name>',
        );
    }
    if (peel.kind === 'names') {
        return text
            .split('\n')
            .filter((line) => !peel.names.some((name) => line.trim() === `- '${name}'`))
            .join('\n');
    }
    return withoutKey(text, peel);
}

// value: a target as one engine judges it: on which fake system, through which home, from which clone.
type Judging = {
    readonly clone: string;
    readonly place: Place;
    readonly system: string;
    readonly target: Target;
};

// invariant: what the build refuses is taken out of every Machinefile and pack of the clone, by a commit of its
// owner, and the source updated to it, so the next refusal behind it shows; each peel is printed, a line of the
// backlog, never a repair of the target, whose fixture keeps every word.
function peeled({ clone, place, system, target }: Judging, given: Peel): void {
    const emptied: string[] = [];
    const packs = join(clone, 'packs');
    if (given.kind === 'names' && existsSync(packs)) {
        for (const file of readdirSync(packs).filter((one) => one.endsWith('.yaml'))) {
            const path = join(packs, file);
            const text = without(readFileSync(path, 'utf8'), given);
            if (text.includes("    - '")) {
                writeFileSync(path, text);
            } else {
                emptied.push(`@${target.source}/${file.slice(0, -'.yaml'.length)}`);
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
    committed(clone, 'peel');
    const what =
        peel.kind === 'names'
            ? `${String(peel.names.length)} plugins taken out of every pack and Machinefile: ${peel.names.join(' ')}`
            : peel.kind === 'pins'
              ? 'the pins of the entries of plugins, their names kept'
              : peel.under === ''
                ? peel.key
                : `${peel.under}.${peel.key}`;
    process.stdout.write(`${system}\tpeeled, to read what it hid: ${what}\n`);
    const update = ['sources', 'update', target.source];
    told(system, update, said(place, update));
}

// invariant: validate plans the file it reads, so a file it refuses is refused again by the first follow or plan of
// it, and that refusal is counted once, by the follow or the plan; a validate refusal the first follow and plan do not
// restate is counted on its own.
function restated(system: string, file: string, checked: Said, ran: Said): void {
    if (!repeats(file, checked, ran)) {
        refused += 1;
        process.stdout.write(
            `${system}\tvalidate refused ${file}, no matching follow or plan diagnostic: counted\n`,
        );
        return;
    }
    process.stdout.write(
        `${system}\tvalidate refused ${file} as its follow or plan does: counted once\n`,
    );
}

async function judged(target: Target, system: 'linux' | 'macos'): Promise<void> {
    const { engine, place } = await openedOver(system);
    const made = await started(place);
    process.stdout.write(`${system}\tmachine dev made and started: ${String(made)}\n`);
    const clone = cloned(homed(), target.folder);
    served(target, clone);
    const ask = (words: readonly string[]): Said => {
        const ran = said(place, words);
        told(system, words, ran);
        return ran;
    };
    ask(['sources', 'add', target.source, '--clone', clone]);
    const validated = folders
        .flatMap((folder) => namesIn(target, folder))
        .map((name) => ask(['library', 'validate', name]));
    const missing = missingIn(validated);
    if (missing.length > 0) {
        peeled({ clone, place, system, target }, { kind: 'names', names: missing });
    }
    for (const probe of probesOf(target)) {
        const file = `@${target.source}/${probe}`;
        if (ask(['machinefile', 'follow', file, '--on', 'dev']).exit === 0) {
            ask(['machinefile', 'plan', '--on', 'dev']);
            ask(['machinefile', 'unfollow', '--on', 'dev', '--yes']);
        }
    }
    for (const name of target.planned[system]) {
        const file = `@${target.source}/${name}`;
        const validating = ['machinefile', 'validate', file, '--on', 'dev'];
        const checked = said(place, validating);
        told(system, validating, checked, false);
        for (let round = 0; round < 40; round += 1) {
            const followed = ask(['machinefile', 'follow', file, '--on', 'dev']);
            const ran =
                followed.exit === 0 ? ask(['machinefile', 'plan', '--on', 'dev']) : followed;
            if (round === 0 && checked.exit !== 0) {
                restated(system, file, checked, ran);
            }
            const peel = ran.exit === 0 ? undefined : refusedWord(ran);
            if (peel === undefined) {
                break;
            }
            peeled({ clone, place, system, target }, peel);
        }
        const steps = doesOf(said(place, ['machinefile', 'plan', '--on', 'dev', '--json']).stdout);
        process.stdout.write(
            `${system}\t${file} plans ${String(steps.length)} steps once peeled\n`,
        );
        ask(['machinefile', 'plan', '--on', 'dev', '--phase', 'image']);
        ask(['machinefile', 'unfollow', '--on', 'dev', '--yes']);
    }
    await engine.stdin.end();
    process.stdout.write(`${system}\tengine ended: ${String(await endedWithin(engine))}\n`);
}

// value: the target the first argument names: the invented fleet bare, the Library's jobs by `library`, and by `private`
// the fleet whose folder `SPWN_PROOF_FLEET` holds; none when that variable is not given.
function asked(word: string | undefined): Target | undefined {
    if (word !== 'private') {
        return word === 'library' ? targets.library : targets.fleet;
    }
    const folder = process.env.SPWN_PROOF_FLEET ?? '';
    return folder === '' ? undefined : privateFleet(folder);
}

// invariant: a target is judged on the fake Ubuntu then the fake macOS, each in an engine and a home of its own,
// removed after; the run ends 1 while anything refuses it. A private fleet with no folder given is skipped, and says so.
const target = asked(process.argv[2]);
if (target === undefined) {
    process.stdout.write('private\tskipped: SPWN_PROOF_FLEET names no folder of a fleet\n');
} else {
    await judged(target, 'linux');
    await judged(target, 'macos');
    await unmade();
    process.stdout.write(`refused: ${String(refused)}\n`);
    process.exitCode = refused === 0 ? 0 : 1;
}
