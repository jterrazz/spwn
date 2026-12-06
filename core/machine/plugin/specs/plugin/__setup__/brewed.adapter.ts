import { Machine } from '../../../../../engine/specs/extensiontest/__setup__/machine.adapter.ts';
import type { Context } from '../../../../../kernel/confirmation/context.ts';

const install = 'env HOMEBREW_NO_AUTO_UPDATE=1 brew install --formula ';
const uninstall = 'brew uninstall --formula ';
const kept = 'env HOMEBREW_NO_AUTOREMOVE=1 ';

// value: a Mac of the proofs whose Homebrew holds formulae as kegs, as Homebrew 7.0.19 does (read on the macOS VM,
// 2026-12-06): `brew list --formula` lists every keg, one a line; an install of a formula pours it and each dependency
// it lacks, those marked as poured for another; an uninstall removes the formula, then every keg poured for another
// that nothing holding it needs, unless `HOMEBREW_NO_AUTOREMOVE` is set (`cmd/uninstall.rb:168`). Every other command
// answers as it was told.
export class Brewed extends Machine {
    readonly kegs = new Set<string>();
    readonly #poured = new Set<string>();
    readonly #needs = new Map<string, readonly string[]>();
    readonly #told: Machine['run'] = this.run;

    // value: a formula Homebrew pours with the dependencies it names.
    pours(formula: string, ...dependencies: readonly string[]): this {
        this.#needs.set(formula, dependencies);
        return this;
    }

    override readonly run: Machine['run'] = async (context: Context, ...command) => {
        const line = command.join(' ');
        if (line === 'brew list --formula') {
            this.ran.push(line);
            const listed = [...this.kegs].toSorted().map((keg) => `${keg}\n`);
            return await Promise.resolve({ exit: 0, output: listed.join('') });
        }
        if (line.startsWith(install)) {
            this.ran.push(line);
            const formula = line.slice(install.length);
            for (const dependency of this.#needs.get(formula) ?? []) {
                if (!this.kegs.has(dependency)) {
                    this.kegs.add(dependency);
                    this.#poured.add(dependency);
                }
            }
            this.kegs.add(formula);
            return await Promise.resolve({ exit: 0, output: '' });
        }
        const at = line.indexOf(uninstall);
        if (at !== -1) {
            this.ran.push(line);
            this.kegs.delete(line.slice(at + uninstall.length));
            if (!line.startsWith(kept)) {
                for (const keg of this.#poured) {
                    this.kegs.delete(keg);
                }
            }
            return await Promise.resolve({ exit: 0, output: '' });
        }
        return await this.#told(context, ...command);
    };
}
