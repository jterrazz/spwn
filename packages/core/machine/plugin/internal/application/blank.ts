import { noMachine } from '../../../../engine/host/host.ts';
import { atHome, unmade } from '../../../../engine/host/told.ts';
import type { Machine, Ran, Traits } from '../../../../extension/machine.ts';
import { shownAddress, shownWords } from '../../../../kernel/secret/address.ts';
import type { Value } from '../../../../kernel/secret/value.ts';
import { addressIn } from '../domain/bounded.ts';
import { aptCache, aptGet, curl, dpkgQuery } from '../domain/pathed.ts';
import { providers } from '../domain/providers/registry.ts';
import { inC } from '../domain/spoken.ts';
import { unchosen } from '../domain/versioned.ts';
import { emptyHome } from './agentry.ts';
import { refreshing, refreshingAnew } from './archive.ts';
import { lookingFor, nowhere as unfound } from './finding.ts';
import { follows } from './following.ts';
import { probing } from './foreseeing.ts';
import { lookup } from './held.ts';
import { looking } from './terminal.ts';

// value: a read only the guest could answer: what a script holds, what a command says, or whether its home takes a file.
type Unanswered = { readonly kind: 'command' | 'home' | 'script'; readonly says: string };

// value: a guest that does not exist yet, and every read of it that only the guest itself could answer.
export type Blank = { readonly machine: Machine; readonly unanswered: () => readonly Unanswered[] };

const done: Ran = { exit: 0, output: '' };
const absent: Ran = { exit: 1, output: '' };
const missing: Ran = { exit: 127, output: '' };

const folder = '/tmp/spwn-preview';

// value: the probes a fresh guest answers alike, whatever its image: a program no image is taken to hold.
const spelt = (words: readonly string[]): string => words.join('\u0000');
const detected = new Set([...providers.values()].map((one) => spelt(one.detect)));

// value: the words of a read with no word of the language it is asked in (`inC`).
function bare(words: readonly string[]): readonly string[] {
    const language = inC([]);
    return language.every((word, at) => words[at] === word) ? words.slice(language.length) : words;
}

// value: the lists of what a manager holds, which a fresh guest answers with nothing in them.
const listings = new Set([
    ...[...providers.values()].flatMap((one) => (one.globals ? [spelt(one.globals.asks)] : [])),
    spelt(['brew', 'list', '--formula']),
    spelt(['brew', 'list', '--cask']),
    spelt(['mas', 'list']),
]);

// value: what is looked for in a home beside its files: the links of a manager's commands, and the folders the account's
// own shell finds. A blank guest has no link and no name taken. Its shell is its image's, so a preview says nothing of
// it: the plan of the machine does.
const looked = new Set([
    looking,
    ...[...providers.values()].flatMap((one) => one.links?.asks([], [])[2] ?? []),
    ...follows.flatMap((one) => one.asks[2] ?? []),
]);

function archive(command: readonly string[]): Ran | undefined {
    if (command[0] === '/bin/sh' && [refreshing, refreshingAnew].includes(command[2] ?? '')) {
        return { exit: 0, output: `${folder}\n` };
    }
    const [program, ...args] = command;
    const at = args.indexOf('--no-all-versions');
    if (program === aptCache && at !== -1) {
        const stanzas = args
            .slice(at + 1)
            .map((name) => `Package: ${name}\nVersion: ${unchosen}\n\n`);
        return { exit: 0, output: stanzas.join('') };
    }
    return program === dpkgQuery ? done : undefined;
}

// value: the words of each manager's dry run, but the names it is asked and the options that say which lists it reads. A
// blank guest holds nothing an install could replace.
const rehearsals = [...providers.values()].flatMap((one) =>
    one.dry === undefined ? [] : [one.dry.asks([], { options: [], update: false })],
);

function rehearsal(command: readonly string[]): Ran | undefined {
    return rehearsals.some(
        ([program, ...words]) =>
            command[0] === program && words.every((word) => command.includes(word)),
    )
        ? { exit: 0, output: 'nothing is replaced\n' }
        : undefined;
}

// value: the address of a script a guest is asked to fetch, as it is shown. What stands for its body is a comment, which
// is no body a maker serves, so a step that holds it says what it waits for and never matches the step of the guest that
// read the address.
function served(command: readonly string[], input: Value): string | undefined {
    return command[0] === curl && command.includes('--proto-redir')
        ? shownAddress(addressIn(input))
        : undefined;
}

// value: the single reads of whether a program or a path is there, on a guest that holds neither, but its apt. Another, the
// look-up of a program (`lookup`), says `absent` in words, so that a guest that answers nothing is never read as one
// that lacks it.
const probes = new Set(['command -v "$1"', 'test -e "$HOME/$1"', 'test -e "$1"']);

// value: what a grouped probe may look for that a blank guest is known to lack: a command, a path, a path of the home.
// Any other is unanswered, so a kind it was not taught leaves the preview uncoverable.
const looks = new Set(['command', 'home', 'path']);

// value: what macOS itself ships, of the paths a plugin of the store is seen by: a Mac that does not exist yet has it.
const shipped = new Set(['/System/Library/Fonts']);

function presence(command: readonly string[], mac: boolean): Ran | undefined {
    const [program, flag, line = ''] = command;
    const there = (name: string): Ran => (mac && shipped.has(name) ? done : absent);
    if (spelt(command) === spelt(lookup(command.at(-1) ?? ''))) {
        return command.at(-1) === aptGet ? done : { exit: 0, output: 'absent\n' };
    }
    const shell = program === '/bin/sh' && flag === '-c';
    if (shell && line === probing) {
        const asked = command.slice(4);
        const kinds = asked.filter((_, at) => at % 2 === 0);
        const names = asked.filter((_, at) => at % 2 === 1);
        const says = names.map((name) => `${String(there(name).exit)}\n`).join('');
        return kinds.every((kind) => looks.has(kind)) ? { exit: 0, output: says } : undefined;
    }
    return shell && probes.has(line) ? there(command.at(-1) ?? '') : undefined;
}

// value: what stands for the account of a Mac, and for the folder of a program its root finds: each is the machine's to
// say, so what stands for it is in the words of a step, never passes for a real one, and is always said as unanswered.
const unnamed = 'named-by-the-machine';
const rooted = new Map(
    [...providers.values()].flatMap((one) =>
        one.found === undefined ? [] : [[spelt(one.found), `/${unnamed}/${one.says}`] as const],
    ),
);

function standIn(command: readonly string[]): Ran | undefined {
    const words = spelt(command);
    const said = words === spelt(['/usr/bin/id', '-un']) ? unnamed : rooted.get(words);
    return said === undefined ? undefined : { exit: 0, output: `${said}\n` };
}

// value: the file of the home a setting would keep its lines in, by the words the engine reads one with: a home that
// holds none answers with the status of a file not there. Whether the real home takes it is the machine's to say.
const noSuchFile: Ran = { exit: 73, output: '' };

function homeFile(command: readonly string[]): string | undefined {
    const [program, flag, , word, path, ...more] = command;
    return program === '/bin/sh' && flag === '-c' && word === atHome && more.length === 0
        ? path
        : undefined;
}

// value: what a guest that has neither a program nor a manager says when it is asked where one is.
function nothingFound(command: readonly string[]): Ran | undefined {
    if (command[2] === lookingFor(command[4] ?? '')) {
        return { exit: 0, output: unfound };
    }
    return detected.has(spelt(command)) ? missing : undefined;
}

// value: what the closed table answers of a read, and nothing for one outside it.
function tabled(command: readonly string[], mac: boolean): Ran | undefined {
    return (
        archive(command) ??
        rehearsal(command) ??
        presence(command, mac) ??
        emptyHome(command) ??
        nothingFound(command) ??
        (listings.has(spelt(command)) || looked.has(command[2] ?? '') ? done : undefined)
    );
}

// value: one moment for every preview, so the same file read twice is the same preview.
const never = '1970-01-01T00:00:00.000Z';

function unmarked(): never {
    throw noMachine.of('a new guest');
}

async function nowhere(): Promise<never> {
    return await Promise.reject(noMachine.of('a new guest'));
}

// value: what a blank guest answers of a command handed an input: the script of the address it holds, read later.
function servedTo(unanswered: Map<string, Unanswered['kind']>): Machine['runGiven'] {
    return async (_context, input, ...words) => {
        const command = bare(words);
        const at = served(command, input);
        if (at === undefined) {
            const said = shownWords(command).join(' ').slice(0, 120);
            unanswered.set(`what the command ${said} answers`, 'command');
            return await Promise.resolve(missing);
        }
        unanswered.set(`the script ${at} serves`, 'script');
        return await Promise.resolve({
            exit: 0,
            output: `# the script ${at} serves, read once the machine exists`,
        });
    };
}

// invariant: a blank guest answers from this closed table alone, and touches nothing: no guest, no hypervisor and no
// network is asked. It answers what makes a plan say the most: nothing is installed but what a Mac ships (`shipped`), no file is in its home, and `git`
// and `jq` are there, since a plan that lacks them leaves steps out. A read outside the table is answered as a program
// the guest lacks and kept as unanswered, so what only the guest knows is named and never guessed.
export function blank(facts: Traits): Blank {
    const unanswered = new Map<string, Unanswered['kind']>();
    const machine: Machine = {
        address: async () => await Promise.resolve(''),
        configuration: () => new Map(),
        engine: () => 0,
        entries: async () => await Promise.resolve([]),
        facts: () => facts,
        guest: () => true,
        history: async () => await Promise.resolve([]),
        home: nowhere,
        installed: nowhere,
        installedEach: nowhere,
        mark: unmarked,
        name: () => unmade,
        now: () => {
            unanswered.set('the moment its plan is read', 'command');
            return never;
        },
        read: nowhere,
        readEach: nowhere,
        remember: nowhere,
        remove: nowhere,
        root: nowhere,
        run: async (_context, ...words) => {
            const command = bare(words);
            const kept = homeFile(command);
            if (kept !== undefined) {
                unanswered.set(
                    `whether the home of the machine takes a setting kept in ${kept}: shown as set, it may be refused there, and the plan then says it cannot be`,
                    'home',
                );
                return await Promise.resolve(noSuchFile);
            }
            const answered = tabled(command, facts.system === 'macos');
            if (answered === undefined) {
                unanswered.set(
                    `what the command ${shownWords(command).join(' ').slice(0, 120)} answers`,
                    'command',
                );
            }
            return await Promise.resolve(answered ?? standIn(command) ?? missing);
        },
        runGiven: servedTo(unanswered),
        turn: nowhere,
        fileNaming: async () => await Promise.resolve(''),
        turnedHere: async () => await Promise.resolve(false),
        upheld: nowhere,
        turnedOn: async () => await Promise.resolve(false),
    };
    return { machine, unanswered: () => [...unanswered].map(([says, kind]) => ({ kind, says })) };
}
