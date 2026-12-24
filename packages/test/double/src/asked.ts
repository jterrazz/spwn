import { guestMarker, guestNamed } from './bin.ts';
import { caseFiles, programOf, read, treeOf } from './case.ts';
import type { Case, Tree } from './case.ts';
import type { Folder } from './data.ts';
import { all } from './systems.ts';

// value: what a real run finds where it stands, read before any program starts: whether its caller is the
// administrator, whether a commit holds the package's bytes, the programs there, the words of the marker, the files an
// earlier run left, the request, the system, and what it can start for a case: listeners, at any address or at the
// loopback alone, and a process that holds the lock of a machine. `made` is the
// container the run made for itself, which nothing of its host is in reach of: it needs no marker. What is not there is
// undefined.

export interface Standing {
    readonly administrator: boolean;
    readonly committed: boolean;
    readonly has: (program: string) => boolean;
    readonly left: readonly string[];
    readonly listens: 'anywhere' | 'loopback' | 'nowhere';
    readonly locks: boolean;
    readonly made: string | undefined;
    readonly marker: string | undefined;
    readonly request: string | undefined;
    readonly system: string | undefined;
}

// value: the system of each throwaway guest a marker may name.
const systemOfGuest: Readonly<Record<string, string>> = {
    'tmp-bench3': 'ubuntu-24.04',
    'tmp-desktop1-build': 'macos',
    'tour-mac': 'macos',
};

// value: the cases a request names, one a line.
export function requested(request: string | undefined): readonly string[] {
    return (request ?? '')
        .split('\n')
        .map((line) => line.trim())
        .filter((line) => line !== '');
}

function unmarked({ made, marker, system }: Standing): string {
    if (made !== undefined) {
        return '';
    }
    if (marker === undefined) {
        return `marker: ${guestMarker} is not there: a real run is made on a throwaway guest alone`;
    }
    const name = guestNamed(marker);
    if (name === undefined) {
        return `marker: ${guestMarker} does not name a throwaway guest`;
    }
    return system === undefined || systemOfGuest[name] === system
        ? ''
        : `marker: it names ${name}, a guest of ${systemOfGuest[name] ?? 'no system'}, and this is ${system}`;
}

function misplaced(standing: Standing): readonly string[] {
    return [
        standing.system === undefined ? 'system: this is neither macOS nor Ubuntu 24.04' : '',
        unmarked(standing),
        standing.administrator ? 'caller: a real run is never made as the administrator' : '',
        standing.committed ? '' : 'runner: no commit holds packages/test as it is here',
        ...standing.left.map((file) => `output: ${file} is left from an earlier run, remove it`),
    ];
}

const privileged = /(?:^|\s)sudo(?:\s|$)/u;

// value: the programs that run any other one, or as another user: no real run starts them, whatever their case says.
const starters = new Set(
    'bash csh dash doas env fish ksh nohup pkexec runuser setsid sh su tcsh timeout xargs zsh'.split(
        ' ',
    ),
);

function needsAdministrator(path: string, found: Case): boolean {
    return programOf(path) === 'sudo' || found.runs.some(({ command }) => privileged.test(command));
}

// invariant: a listener on a guest answers at its loopback alone, so nothing the guest is reached by finds it; a
// container with no network takes any address.
function supplied(entry: Case['serve'][number], { listens, locks }: Standing): boolean {
    if ('held' in entry) {
        return locks;
    }
    const at = entry.listening?.ADDRESS;
    return listens === 'anywhere'
        ? at !== undefined
        : listens === 'loopback' && (at === '127.0.0.1' || at === '::1');
}

// value: why a case can not be run here, nothing when it can.
function unfit(path: string, found: Case, standing: Standing): string {
    const { has, system } = standing;
    const program = programOf(path);
    if (needsAdministrator(path, found)) {
        return 'needs the administrator, whom a real run never asks for';
    }
    if (starters.has(program)) {
        return `asks ${program}, which starts any other program`;
    }
    if (!all().some((each) => each.name === system && each.runs(program, found.kernel))) {
        return `is no case of ${system ?? 'an unknown system'}`;
    }
    if (!found.serve.every((entry) => supplied(entry, standing))) {
        return 'starts from a service or a state this runner does not supply';
    }
    return has(program) ? '' : `needs the program ${program}, which is not installed`;
}

function unfitCases(tree: Tree, standing: Standing): readonly string[] {
    const lines = requested(standing.request);
    const known = new Set(caseFiles(tree));
    const found = read(tree);
    return lines.map((path, at) => {
        const one = found[path];
        if (one === undefined || !known.has(path)) {
            return `case: ${path} is no case of the emulator`;
        }
        if (lines.indexOf(path) !== at) {
            return `case: ${path} is asked twice`;
        }
        const why = unfit(path, one, standing);
        return why === '' ? '' : `case: ${path} ${why}`;
    });
}

function unasked({ request }: Standing): string {
    if (request === undefined) {
        return 'request: .artifacts/attest/ask.txt is not there, write a case a line in it';
    }
    return requested(request).length === 0 ? 'request: it names no case' : '';
}

// invariant: a real run that was asked for starts no program while anything it needs is missing, and names all of it at
// once: the system, its marker, an ordinary caller, a committed runner, no earlier output, and one case at least, each
// fit to run here.
export function missing(folder: Folder, standing: Standing): readonly string[] {
    return [
        ...misplaced(standing),
        unasked(standing),
        ...unfitCases(treeOf(folder), standing),
    ].filter((line) => line !== '');
}
