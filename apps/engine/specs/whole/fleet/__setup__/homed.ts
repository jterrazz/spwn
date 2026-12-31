import { chmodSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { homed } from '../../__setup__/homes.ts';
import type { Place } from '../../__setup__/homes.ts';
import { digestOf, folderAt, said } from './fleet.ts';
import type { Said } from './fleet.ts';

function size(count: number): Buffer {
    return Buffer.from([0, 0, 0, count]);
}

// value: a public key as `ssh-keygen` writes it, its body made of the byte given.
export function publicKey(byte: number): string {
    const kind = 'ssh-ed25519';
    const body = [size(kind.length), Buffer.from(kind), size(32), Buffer.alloc(32, byte)];
    return `${kind} ${Buffer.concat(body).toString('base64')} owner@mac`;
}

// value: the emulated guest given a home of its own on this computer, whose shell is the real one: what a setting runs
// there runs whole, with that home as its HOME and nothing else of this computer named. It says it is a Linux, as the
// guest it stands for, on a Mac too. The refresh of apt's lists stays the emulated shell's: apt here is this computer's.
export function realHome(place: Place): string {
    const home = homed();
    chmodSync(home, 0o755);
    const programs = join(place.machines, 'programs');
    for (const name of ['mkdir', 'git']) {
        rmSync(join(programs, name));
    }
    const own = join(homed(), 'own');
    mkdirSync(own);
    writeFileSync(
        join(own, 'uname'),
        '#!/bin/sh\n[ "$*" != -s ] || { echo Linux; exit; }\nexec /usr/bin/uname "$@"\n',
        { mode: 0o755 },
    );
    const shell = join(programs, 'sh');
    const real = `exec /usr/bin/env -i HOME='${home}' PATH='${own}:/usr/bin:/bin' /bin/sh "$@"`;
    const refreshes = `case "$2" in *'/.cache/spwn-next/apt"'*) ;; *) ${real} ;; esac`;
    writeFileSync(shell, `${refreshes}\n${readFileSync(shell, 'utf8')}`);
    return home;
}

// value: the emulated guest whose shell runs for real, in the home given, a script that holds the text given, as a word
// or on its input; every other run is the emulated shell's, its input as it came.
export function runsForReal(
    place: Place,
    text: string,
    on: { readonly home: string; readonly path: string },
): void {
    const shell = join(place.machines, 'programs/sh');
    const fed = join(homed(), 'fed');
    const real = `HOME='${on.home}' PATH='${on.path}' exec /bin/sh "$@" < '${fed}'`;
    writeFileSync(
        shell,
        [
            `/bin/cat > '${fed}'`,
            `case "$2 $(/bin/cat '${fed}')" in *'${text}'*) ${real} ;; esac`,
            `exec < '${fed}'`,
            readFileSync(shell, 'utf8'),
        ].join('\n'),
    );
}

// value: a shared source `own` that holds a Machinefile for each name given, of the settings given.
export function sharing(
    place: Place,
    files: Readonly<Record<string, Readonly<Record<string, string>>>>,
): void {
    const from = join(homed(), 'from');
    mkdirSync(join(from, 'machinefiles'), { recursive: true });
    for (const [name, settings] of Object.entries(files)) {
        writeFileSync(
            join(from, 'machinefiles', `${name}.yaml`),
            `kind: machinefile\nsummary: A machine of the proof.\nsettings: ${JSON.stringify(settings)}\n`,
        );
    }
    const added = said(place, ['sources', 'open', folderAt(homed(), from), '--name', 'own']);
    if (added.exit !== 0) {
        throw new Error(added.stderr);
    }
}

// value: a Machinefile of `own` planned, then applied under the digest of that plan.
export const applied = (
    place: Place,
    name: string,
    ...more: readonly string[]
): readonly [Said, Said] => {
    const on = ['--on', 'dev', `@own/${name}`];
    const planned = said(place, ['machinefile', 'plan', ...on, '--json']);
    const seen = ['--seen', digestOf(planned.stdout), '--yes'];
    return [planned, said(place, ['machinefile', 'apply', ...on, ...seen, ...more])];
};
