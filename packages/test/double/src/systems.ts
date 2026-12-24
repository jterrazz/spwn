import type { Holding } from './attested.ts';
import type { Folder } from './data.ts';
import type { Program, SystemDefinition } from './define.ts';
import { macosSystem, ubuntuSystem } from './definitions.ts';
import { doubled } from './doubled.ts';
import { hostNames, undeclaring } from './hosts.ts';
import type { Declaring } from './hosts.ts';
import { Computer } from './machine.ts';
import type { Found, Ledger } from './machine.ts';
import { Condition } from './program.ts';
import type { Double } from './program.ts';
import { RefusedError } from './refused.ts';
import type { State } from './state.ts';
import { packageStates } from './states.ts';

// invariant: a stand-in a proof declares is a line of the package's `declared.txt`, and never a program the host keeps.

function standIn(program: string, declared: Declaring): void {
    if (hostNames().has(program)) {
        throw new RefusedError(
            `\`${program}\` is a program this host keeps: a proof declares only a program no system has`,
        );
    }
    if (!declared.names.includes(program)) {
        throw new RefusedError(
            `\`${program}\` is no line of ${declared.list}: a stand-in a proof declares is listed there`,
        );
    }
}

// value: one system a machine runs, as a proof sees it: its name, its programs, the state a fresh machine of it starts
// from, the programs a proof made up for it and the states they declare, the attestation its answers are held to, and
// the stand-ins a proof may declare on it.

export class System {
    attestation: Ledger | undefined;
    capabilities: string[];
    declared: Declaring = undeclaring;
    ground: Condition;
    ledgers: ReadonlyMap<string, Ledger> = new Map();
    readonly name: string;
    own: Double[] = [];
    states: readonly State<unknown>[] = packageStates;

    constructor(named: string, capabilities: string[], ground: Condition) {
        this.name = named;
        this.capabilities = capabilities;
        this.ground = ground;
    }

    // invariant: a program a proof makes up is a double it declares in its own folder, listed in `declared.txt`; the
    // system has it beside its own, it never stands for a program doubled here, and never for a program the host keeps.

    with(...own: Double[]): System {
        for (const { program } of own.filter(
            (made) => !doubled.some((system) => system.program === made.program),
        )) {
            standIn(program, this.declared);
        }
        const next = this.copy();
        next.own = [...this.own, ...own];
        next.capabilities = [...this.capabilities, ...own.map((made) => made.program)];
        return next;
    }

    heldTo(system: Holding): System {
        const next = this.copy();
        next.attestation = system.ledger;
        next.declared = system.declared;
        return next;
    }

    // invariant: an extension's program is the system's beside its own, on the systems its definition names alone: it
    // is held to the ledgers of its own folder, or declared and listed in `declared.txt`, the list whose ceiling only
    // falls; it never stands for a program the package doubles, nor for a program the host keeps when it is declared.

    extended(
        programs: readonly Program[],
        on: readonly string[],
        ledgers: ReadonlyMap<string, Ledger>,
    ): System {
        for (const { program } of programs) {
            if (doubled.some((system) => system.program === program)) {
                throw new RefusedError(
                    `\`${program}\` is a program the emulator doubles: an extension defines only a program of its own`,
                );
            }
            if (!ledgers.has(program)) {
                standIn(program, this.declared);
            }
        }
        const next = this.copy();
        next.own = [...this.own, ...programs];
        next.capabilities = [...this.capabilities, ...on];
        next.ledgers = new Map([...this.ledgers, ...ledgers]);
        next.states = [...this.states, ...programs.flatMap((each) => each.states)];
        return next;
    }

    double(program: string): Found | undefined {
        const system = doubled.find((found) => found.program === program);
        const made = this.own.find((found) => found.program === program);
        if (made !== undefined && system !== undefined) {
            throw new RefusedError(
                `\`${program}\` is doubled by packages/test/systems: a proof doubles only a program it makes up`,
            );
        }
        const ledger = this.ledgers.get(program);
        if (made !== undefined) {
            return ledger === undefined
                ? { made: true, double: made }
                : { ledger, made: false, double: made };
        }
        return system === undefined ? undefined : { made: false, double: system };
    }

    doubles(): readonly Double[] {
        return [...doubled, ...this.own];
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

    boot(ground: Readonly<Record<string, string>> = {}): Computer {
        return new Computer(this, this.laid(ground), true);
    }

    laid(ground: Readonly<Record<string, string>>): Condition {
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
        next.states = this.states;
        next.attestation = this.attestation;
        next.declared = this.declared;
        return next;
    }
}

// value: a system as a proof boots it, from its definition: the programs it has, `sudo` among them when its user runs
// as root by it, and its ground.

export function systemOf(definition: SystemDefinition): System {
    return new System(
        definition.name,
        [...definition.programs, ...(definition.sudo ? ['sudo'] : [])],
        new Condition(definition.ground),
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

export function doubles(): Double[] {
    return [...doubled];
}

const laidGround =
    /^programs\/(?<program>[^/]+)\/cases\/__fixtures__\/(?<ground>[^/]+)\/(?<file>.+)$/u;

// value: every ground a case of the package's data lays, named by its program and its folder under the `__fixtures__/`
// of the cases, as `git/signed`, in the order of their names, each file by its path under the home.

export function grounds(data: Folder): Record<string, Record<string, string>> {
    const laid = Object.entries(data.files).flatMap(([path, content]) => {
        const groups = laidGround.exec(path)?.groups;
        return groups === undefined
            ? []
            : [
                  {
                      content,
                      file: groups.file ?? '',
                      ground: groups.ground ?? '',
                      program: groups.program ?? '',
                  },
              ];
    });
    const found: Record<string, Record<string, string>> = {};
    for (const program of [...new Set(laid.map((each) => each.program))].toSorted()) {
        const own = laid.filter((each) => each.program === program);
        for (const ground of [...new Set(own.map((each) => each.ground))].toSorted()) {
            found[`${program}/${ground}`] = Object.fromEntries(
                own
                    .filter((each) => each.ground === ground)
                    .map((each) => [each.file, each.content]),
            );
        }
    }
    return found;
}
