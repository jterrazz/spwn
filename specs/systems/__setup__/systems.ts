import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

import type { Program, SystemDefinition } from './define.ts';
import { macosSystem, ubuntuSystem } from './definitions.ts';
import { declaredList, declaredNames, hostNames } from './hosts.ts';
import { Fake } from './machine.ts';
import type { Found, Ledger } from './machine.ts';
import { modelled } from './modelled.ts';
import { State } from './program.ts';
import type { Model } from './program.ts';
import { RefusedError } from './refused.ts';
import type { Held } from './refused.ts';
import type { Slice } from './slice.ts';
import { packageSlices } from './slices.ts';

// value: one system a machine runs, as a proof sees it: its name, its programs, the state a fresh machine of it starts
// from, the programs a proof made up for it and the slices they declare, and the attestation its answers are held to.

export class System {
    attestation: Held | undefined;
    capabilities: string[];
    ground: State;
    ledgers: ReadonlyMap<string, Ledger> = new Map();
    readonly name: string;
    own: Model[] = [];
    slices: readonly Slice<unknown>[] = packageSlices;

    constructor(named: string, capabilities: string[], ground: State) {
        this.name = named;
        this.capabilities = capabilities;
        this.ground = ground;
    }

    // invariant: a program a proof makes up is a model it declares in its own folder, listed in `declared.txt`; the
    // system has it beside its own, it never stands for a program modelled here, and never for a program the host keeps.

    with(...own: Model[]): System {
        const kept = hostNames();
        const listed = declaredNames();
        for (const { program } of own.filter(
            (made) => !modelled.some((kit) => kit.program === made.program),
        )) {
            if (kept.has(program)) {
                throw new RefusedError(
                    `\`${program}\` is a program this host keeps: a proof declares only a program no system has`,
                );
            }
            if (!listed.includes(program)) {
                throw new RefusedError(
                    `\`${program}\` is no line of ${declaredList}: a stand-in a proof declares is listed there`,
                );
            }
        }
        const next = this.copy();
        next.own = [...this.own, ...own];
        next.capabilities = [...this.capabilities, ...own.map((made) => made.program)];
        return next;
    }

    attestedBy(attestation: Held): System {
        const next = this.copy();
        next.attestation = attestation;
        return next;
    }

    // invariant: an extension's program is the system's beside its own, on the systems its definition names alone: it
    // is held to the ledgers of its own folder, or declared and listed in `declared.txt`, the list T0-RATCHET caps; it
    // never stands for a program the package models, nor for a program the host keeps when it is declared.

    extended(
        programs: readonly Program[],
        on: readonly string[],
        ledgers: ReadonlyMap<string, Ledger>,
    ): System {
        const kept = hostNames();
        const listed = declaredNames();
        for (const { program } of programs) {
            if (modelled.some((kit) => kit.program === program)) {
                throw new RefusedError(
                    `\`${program}\` is a program the emulator models: an extension defines only a program of its own`,
                );
            }
            if (ledgers.has(program)) {
                continue;
            }
            if (kept.has(program)) {
                throw new RefusedError(
                    `\`${program}\` is a program this host keeps: a proof declares only a program no system has`,
                );
            }
            if (!listed.includes(program)) {
                throw new RefusedError(
                    `\`${program}\` is no line of ${declaredList}: a stand-in a proof declares is listed there`,
                );
            }
        }
        const next = this.copy();
        next.own = [...this.own, ...programs];
        next.capabilities = [...this.capabilities, ...on];
        next.ledgers = new Map([...this.ledgers, ...ledgers]);
        next.slices = [...this.slices, ...programs.flatMap((each) => each.slices)];
        return next;
    }

    model(program: string): Found | undefined {
        const kit = modelled.find((found) => found.program === program);
        const made = this.own.find((found) => found.program === program);
        if (made !== undefined && kit !== undefined) {
            throw new RefusedError(
                `\`${program}\` is modelled by specs/systems: a proof models only a program it makes up`,
            );
        }
        const ledger = this.ledgers.get(program);
        if (made !== undefined) {
            return ledger === undefined
                ? { made: true, model: made }
                : { ledger, made: false, model: made };
        }
        return kit === undefined ? undefined : { made: false, model: kit };
    }

    models(): readonly Model[] {
        return [...modelled, ...this.own];
    }

    has(needs: readonly string[]): boolean {
        return needs.every((need) => this.capabilities.includes(need));
    }

    runs(program: string, kernel: string): boolean {
        return (
            this.has([program]) &&
            (kernel === '' || kernel.toLowerCase() === this.ground.hardware.kernel.toLowerCase())
        );
    }

    boot(ground: Readonly<Record<string, string>> = {}): Fake {
        return new Fake(this, this.laid(ground), true);
    }

    laid(ground: Readonly<Record<string, string>>): State {
        const state = this.ground.clone();
        for (const [file, content] of Object.entries(ground)) {
            state.files[`${this.ground.home}/${file}`] = content;
        }
        return state;
    }

    private copy(): System {
        const next = new System(this.name, [...this.capabilities], this.ground.clone());
        next.own = [...this.own];
        next.ledgers = this.ledgers;
        next.slices = this.slices;
        next.attestation = this.attestation;
        return next;
    }
}

// value: a system as a proof boots it, from its definition: the programs it has, `sudo` among them when its user runs
// as root by it, and its ground.

export function systemOf(definition: SystemDefinition): System {
    return new System(
        definition.name,
        [...definition.programs, ...(definition.sudo ? ['sudo'] : [])],
        new State(definition.ground),
    );
}

export function ubuntu(): System {
    return systemOf(ubuntuSystem);
}

export function macOS(): System {
    return systemOf(macosSystem);
}

export function all(): System[] {
    return [ubuntu(), macOS()];
}

export function models(): Model[] {
    return [...modelled];
}

export const kitFolder = join(import.meta.dir, '..');

function folder(at: string): boolean {
    try {
        return statSync(at).isDirectory();
    } catch {
        return false;
    }
}

function filesUnder(at: string, prefix: string): Record<string, string> {
    const files: Record<string, string> = {};
    for (const entry of readdirSync(at, { withFileTypes: true })) {
        const path = join(at, entry.name);
        Object.assign(
            files,
            entry.isDirectory()
                ? filesUnder(path, `${prefix}${entry.name}/`)
                : { [`${prefix}${entry.name}`]: readFileSync(path, 'utf8') },
        );
    }
    return files;
}

// value: every ground a case lays, named by its program and its folder under the `__fixtures__/` of the cases, as
// `git/signed`, each file by its path under the home.

export function grounds(): Record<string, Record<string, string>> {
    const found: Record<string, Record<string, string>> = {};
    const programs = join(kitFolder, 'programs');
    for (const program of readdirSync(programs).toSorted()) {
        const fixtures = join(programs, program, 'cases', '__fixtures__');
        for (const ground of folder(fixtures) ? readdirSync(fixtures).toSorted() : []) {
            found[`${program}/${ground}`] = filesUnder(join(fixtures, ground), '');
        }
    }
    return found;
}
