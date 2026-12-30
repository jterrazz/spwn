import { wordsOf } from '../../../../../engine/__tests__/extensiontest/spoken.ts';
import type { Ran } from '../../../../../extension/machine.ts';
import { background } from '../../../../../kernel/confirmation/context.ts';
import { following, inWorld } from '../store.ts';

export const names = { apt: ['tool', 'tool-data'], brew: ['jq', 'oniguruma'] } as const;

export type By = keyof typeof names;

// value: the versions of each package: the one there, and the one its manager now holds.
const versions = { apt: ['1.0', '1.1'], brew: ['0.9', '1.0'] } as const;

export function manifestOf(by: By, asked: readonly string[]): string {
    const method = by === 'apt' ? `apt: [${asked.join(', ')}]` : `brew: ${asked.join(' ')}`;
    return `kind: plugin\nsummary: 'A tool.'\napp:\n    install:\n        ${method}\n`;
}

type Kept = Pick<Set<string>, 'add' | 'delete' | 'has'>;

// value: a package installed again: another copy, at the version the machine answers now.
function renewed(held: Kept, item: string): void {
    held.delete(item);
    held.add(item);
}

// value: a package a manager would move, then one it moved, in the words each prints.
function wouldMove(by: By, name: string): string {
    const [from, to] = versions[by];
    return by === 'apt' ? `   ${name} (${from} => ${to})\n` : `${name} ${from} -> ${to}\n`;
}

function moved(by: By, name: string): string {
    const [from, to] = versions[by];
    return by === 'apt'
        ? `Unpacking ${name} (${to}) over (${from}) ...\n`
        : `🍺  /opt/homebrew/Cellar/${name}/${to}: 1 file\n`;
}

// value: a removal, and what each manager says of one: the first package goes with the second it needs.
function removedBy(by: By, held: Kept, line: string): Ran | undefined {
    const [first, second] = names[by];
    const kind = by === 'apt' ? 'apt' : 'formula';
    const words = line.split(' ');
    const needed = words.includes(second) && held.has(`${kind}:${first}`);
    if (line.startsWith('brew uses --installed ')) {
        return { exit: 0, output: needed ? `${first}\n` : '' };
    }
    if (!/^apt-get (?:-s )?remove |brew uninstall /u.test(line)) {
        return undefined;
    }
    const gone = names[by].filter((name) => words.includes(name) || (needed && name === first));
    if (!line.startsWith('apt-get -s ')) {
        for (const name of gone) {
            held.delete(`${kind}:${name}`);
        }
    }
    return { exit: 0, output: gone.map((name) => `Remv ${name} [${versions[by][1]}]\n`).join('') };
}

// value: what the manager answers of a removal or an upgrade, dry or not; none for any other command.
function answering(by: By, held: Kept, behind: Set<string>) {
    const kind = by === 'apt' ? 'apt' : 'formula';
    return (line: string): Ran | undefined => {
        const removed = removedBy(by, held, line);
        if (removed !== undefined || !/apt-get .*--only-upgrade|brew upgrade/u.test(line)) {
            return removed;
        }
        const words = new Set(line.split(/[ =]/u));
        const moving = names[by].some((name) => behind.has(name) && words.has(name))
            ? [...behind]
            : [];
        if (/apt-get .*--print-uris install|--dry-run/u.test(line)) {
            const heading =
                by === 'apt' && moving.length > 0
                    ? 'The following packages will be upgraded:\n'
                    : '';
            return {
                exit: 0,
                output: `${heading}${moving.map((name) => wouldMove(by, name)).join('')}`,
            };
        }
        for (const name of moving) {
            behind.delete(name);
            renewed(held, `${kind}:${name}`);
        }
        return { exit: 0, output: moving.map((name) => moved(by, name)).join('') };
    };
}

// value: a machine whose manager moves two packages together, the first of which needs the second at its own version,
// as apt 2.8 and Homebrew 7.0.22 did on a bench: each says so in a dry run, and says each package it brought. The file it
// follows names every plugin, or those given.
export function paired(
    by: By,
    asked: ReadonlyMap<string, readonly string[]>,
    named: readonly string[] = [...asked.keys()],
) {
    const beside = new Map(
        [...asked].map(([plugin, packages]) => [plugin, manifestOf(by, packages)]),
    );
    const followed = following({ plugins: JSON.stringify(named) });
    const system = by === 'apt' ? 'linux' : 'bare macos';
    const dev = inWorld(system, { beside, store: false }, new Map(), followed);
    const [from, to] = versions[by];
    const behind = new Set<string>();
    const kind = by === 'apt' ? 'apt' : 'formula';
    const again = (name: string) => {
        renewed(dev.held, `${kind}:${name}`);
    };
    const answer = answering(by, dev.held, behind);
    const { run } = dev;
    Object.defineProperty(dev, 'run', {
        value: async (...args: Parameters<typeof run>) => {
            const ran = answer(wordsOf(args).join(' '));
            if (ran === undefined) {
                return await run(...args);
            }
            dev.ran.push(wordsOf(args).join(' '));
            return ran;
        },
    });
    if (by === 'brew') {
        dev.held.add('brew');
    }
    return {
        dev,
        // value: its manager now holds both packages at a newer version.
        released: async () => {
            for (const name of names[by]) {
                behind.add(name);
                dev.archive.set(name, to);
            }
            for (const [key, row] of await dev.shelf.rows(background())) {
                dev.shelf.lay(key, row.replaceAll(/"version":"[^"]*"/gu, `"version":"${from}"`));
            }
            dev.ran.splice(0);
        },
        withdraw: (name: string) => {
            behind.delete(name);
            dev.archive.set(name, from);
        },
        again,
        there: () => names[by].filter((name) => dev.held.has(`${kind}:${name}`)),
    };
}

export const one = '@fleet/one';
export const two = '@fleet/two';

// value: the two packages of a manager, as one plugin names them or as two do, in both orders.
export function plugins(
    by: By,
    turned: boolean,
    apart: boolean,
): ReadonlyMap<string, readonly string[]> {
    const asked = turned ? names[by].toReversed() : [...names[by]];
    return apart || by === 'brew'
        ? new Map([
              [one, asked.slice(0, 1)],
              [two, asked.slice(1)],
          ])
        : new Map([[one, asked]]);
}
