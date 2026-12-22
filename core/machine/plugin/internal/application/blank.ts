import { noMachine } from '../../../../engine/host/host.ts';
import { atHome, unmade } from '../../../../engine/host/told.ts';
import type { Machine, Ran, Traits } from '../../../../extension/machine.ts';
import { providers } from '../domain/providers/registry.ts';
import { inC } from '../domain/spoken.ts';
import { emptyHome } from './agentry.ts';
import { probing } from './foreseeing.ts';

// value: the version a blank guest's manager answers of every name: a version as a manager prints one, which stands in
// the words of a step for the one the real guest's manager answers.
export const unchosen = 'chosen-at-install';

// value: a guest that does not exist yet, and every read of it that only the guest itself could answer.
export type Blank = { readonly machine: Machine; readonly unanswered: () => readonly string[] };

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

function archive(command: readonly string[]): Ran | undefined {
    const [program, ...args] = command;
    if (command.join(' ') === 'mktemp -d') {
        return { exit: 0, output: `${folder}\n` };
    }
    const own = args.some((word) => word.includes(folder));
    if (own && (program === 'mkdir' || program === 'rm')) {
        return done;
    }
    if (own && program === 'apt-get' && args.at(-1) === 'update') {
        return done;
    }
    const at = args.indexOf('--no-all-versions');
    if (program === 'apt-cache' && at !== -1) {
        const stanzas = args
            .slice(at + 1)
            .map((name) => `Package: ${name}\nVersion: ${unchosen}\n\n`);
        return { exit: 0, output: stanzas.join('') };
    }
    return program === 'dpkg-query' ? done : undefined;
}

// value: what stands for the body of a script fetched from its address: a comment, which is no body a maker serves, so a
// step that holds it says what it waits for and never matches the step of the guest that read the address.
function served(command: readonly string[]): Ran | undefined {
    const at = command.at(-1) ?? '';
    return command[0] === 'curl' && command.includes('--proto-redir')
        ? { exit: 0, output: `# the script ${at} serves, read once the machine exists` }
        : undefined;
}

// value: the two reads of whether a program or a path is there, on a guest that holds neither.
const probes = new Set(['command -v "$1"', 'test -e "$HOME/$1"']);

function presence(command: readonly string[]): Ran | undefined {
    const [program, flag, line = ''] = command;
    const shell = program === '/bin/sh' && flag === '-c';
    if (shell && line === probing) {
        const looked = (command.length - 4) / 2;
        return { exit: 0, output: `${String(absent.exit)}\n`.repeat(looked) };
    }
    return (program === 'test' && flag === '-e') || (shell && probes.has(line))
        ? absent
        : undefined;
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

async function nowhere(): Promise<never> {
    return await Promise.reject(noMachine.of('a new guest'));
}

// invariant: a blank guest answers from this closed table alone, and touches nothing: no guest, no hypervisor and no
// network is asked. It answers what makes a plan say the most: nothing is installed, no file is in its home, and `git`
// and `jq` are there, since a plan that lacks them leaves steps out. A read outside the table is answered as a program
// the guest lacks and kept as unanswered, so what only the guest knows is named and never guessed.
export function blank(facts: Traits): Blank {
    const unanswered = new Set<string>();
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
        name: () => unmade,
        read: nowhere,
        remember: nowhere,
        remove: nowhere,
        root: nowhere,
        run: async (_context, ...words) => {
            const command = bare(words);
            const body = served(command);
            if (body !== undefined) {
                unanswered.add(`the script ${command.at(-1) ?? ''} serves`);
                return await Promise.resolve(body);
            }
            const kept = homeFile(command);
            if (kept !== undefined) {
                unanswered.add(
                    `whether the home of the machine takes a setting kept in ${kept}: shown as set, it may be refused there, and the plan then says it cannot be`,
                );
                return await Promise.resolve(noSuchFile);
            }
            const answered =
                archive(command) ??
                presence(command) ??
                emptyHome(command) ??
                (detected.has(spelt(command)) ? missing : undefined) ??
                (listings.has(spelt(command)) ? done : undefined);
            if (answered === undefined) {
                unanswered.add(`what the command ${command.join(' ').slice(0, 120)} answers`);
            }
            return await Promise.resolve(answered ?? missing);
        },
        turn: nowhere,
        turnedOn: async () => await Promise.resolve(false),
    };
    return { machine, unanswered: () => [...unanswered] };
}
