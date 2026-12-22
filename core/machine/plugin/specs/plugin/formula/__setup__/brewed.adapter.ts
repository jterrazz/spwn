import { Machine } from '../../../../../../engine/specs/extensiontest/__setup__/machine.adapter.ts';
import { wordsOf } from '../../../../../../engine/specs/extensiontest/__setup__/spoken.ts';
import type { Extension } from '../../../../../../extension/extension.ts';
import type { Ran } from '../../../../../../extension/machine.ts';
import { Copies, poured } from '../../__setup__/copies.adapter.ts';
import { homeAnswers } from '../../__setup__/home.adapter.ts';

const done: Ran = { exit: 0, output: '' };

// value: a step of Homebrew as the double reads it: the variables it runs with, its verb, a cask or a formula, a name.
const stepped =
    /^(?:env (?<env>(?:HOMEBREW_\w+=1 )+))?brew (?<verb>install|upgrade|uninstall) --(?<kind>cask|formula) (?<name>\S+)$/u;

// value: what `brew list` prints of what it holds, one name a line.
function listed(held: Iterable<string>): Ran {
    return {
        exit: 0,
        output: [...held]
            .toSorted()
            .map((one) => `${one}\n`)
            .join(''),
    };
}

// value: a Mac of the proofs whose Homebrew holds formulae as kegs and casks, as Homebrew 7.0.19 does (read on the
// macOS VM, 2026-12-06 and 2026-12-07): `brew list --formula` and `brew list --cask` list them, one a line; an install
// of a formula it holds pours nothing, and of one it lacks pours it and each dependency it lacks, those marked as
// poured for another; `brew uses --installed` lists the kegs that need one; an uninstall of a formula another keg needs
// is refused (`uninstall.rb`, `DependentsMessage`); and every install, upgrade or uninstall ends by removing each keg
// poured for another that no keg needs any more, unless `HOMEBREW_NO_AUTOREMOVE` is set: the uninstall's own autoremove
// (`cmd/uninstall.rb:168`), or the periodic `brew cleanup` an install or an upgrade runs once it is due
// (`install.rb:351`, `cleanup.rb:466`), due on this Mac. Every other command answers as it was told.
export class Brewed extends Machine {
    readonly #copies = new Copies();
    readonly kegs = new Set<string>();
    readonly casks = new Set<string>();
    readonly #poured = new Set<string>();
    readonly #needs = new Map<string, readonly string[]>();

    constructor(name: string, of: Extension) {
        super(name, of);
        const told = this.run;
        Object.defineProperty(this, 'run', {
            value: async (...given: Parameters<Machine['run']>): Promise<Ran> => {
                const command = wordsOf(given);
                const line = command.join(' ');
                const answered =
                    this.#copies.receipt(command) ??
                    this.#listing(line) ??
                    this.#step(line) ??
                    (command[2]?.includes('==spwn-home==') === true
                        ? homeAnswers(new Map(), new Set(), command)
                        : undefined);
                if (answered === undefined) {
                    return await told(...given);
                }
                this.ran.push(line);
                return await Promise.resolve(answered);
            },
        });
    }

    // value: a formula Homebrew pours with the dependencies it names.
    pours(keg: string, ...dependencies: readonly string[]): this {
        this.#needs.set(keg, dependencies);
        return this;
    }

    // value: a keg Homebrew poured for a formula since removed, which no keg needs any more.
    orphan(keg: string): this {
        this.kegs.add(keg);
        this.#poured.add(keg);
        return this;
    }

    #listing(line: string): Ran | undefined {
        if (line === 'brew list --formula') {
            return listed(this.kegs);
        }
        if (line === 'brew list --cask') {
            return listed(this.casks);
        }
        const used = /^brew uses --installed (?<keg>\S+)$/u.exec(line)?.groups?.keg;
        return used === undefined ? undefined : listed(this.#users(used));
    }

    #step(line: string): Ran | undefined {
        const step = stepped.exec(line)?.groups;
        if (step === undefined) {
            return undefined;
        }
        const { env = '', kind = '', name = '', verb = '' } = step;
        const users = this.#users(name);
        if (kind === 'formula' && verb === 'uninstall' && users.length > 0) {
            return {
                exit: 1,
                output: `Error: Refusing to uninstall /opt/homebrew/Cellar/${name}/1.8.2\nbecause it is required by ${users.join(' and ')}, which is currently installed.\n`,
            };
        }
        const had = (kind === 'cask' ? this.casks : this.kegs).has(name);
        this.#stepped(kind, verb, name);
        if (!env.includes('HOMEBREW_NO_AUTOREMOVE=1')) {
            this.#autoremove();
        }
        return this.#result(kind, name, verb, had);
    }

    #result(kind: string, name: string, verb: string, had: boolean): Ran {
        const key = `${kind}:${name}`;
        if (verb === 'uninstall') {
            this.#copies.delete(key);
        } else if (!had || verb === 'upgrade') {
            this.#copies.add(key);
            return poured(kind, name, verb);
        }
        return done;
    }

    #stepped(kind: string, verb: string, name: string): void {
        const held = kind === 'cask' ? this.casks : this.kegs;
        if (verb === 'uninstall') {
            held.delete(name);
            return;
        }
        if (kind === 'cask') {
            this.casks.add(name);
            return;
        }
        this.#pour(name);
    }

    #users(keg: string): readonly string[] {
        return [...this.kegs]
            .filter((one) => (this.#needs.get(one) ?? []).includes(keg))
            .toSorted();
    }

    #autoremove(): void {
        for (const keg of this.#poured) {
            if (this.#users(keg).length === 0) {
                this.kegs.delete(keg);
            }
        }
    }

    #pour(keg: string): void {
        if (this.kegs.has(keg)) {
            return;
        }
        for (const dependency of this.#needs.get(keg) ?? []) {
            if (!this.kegs.has(dependency)) {
                this.kegs.add(dependency);
                this.#poured.add(dependency);
            }
        }
        this.kegs.add(keg);
    }
}
