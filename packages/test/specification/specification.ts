import { inCell, refused } from '../service.ts';
import type { Handles, Service, Tier } from '../service.ts';

type Services = Readonly<Record<string, Service<unknown>>>;

// value: what a chain answers: the value its act returned, read once every service it started has ended.
export interface Result<Value> {
    readonly value: Value;
}

// value: the whole answer of one run of the built program.
export interface Output {
    readonly exitCode: number;
    readonly stderr: string;
    readonly stdout: string;
}

export interface Executed {
    readonly output: Output;
}

export interface IntegrationChain<Declared extends Services> {
    readonly call: <Value>(
        act: (handles: Handles<Declared>) => Promise<Value> | Value,
    ) => Promise<Result<Value>>;
}

export interface CliChain {
    readonly exec: (line: string) => Promise<Executed>;
}

export interface Options<Declared extends Services> {
    readonly services: Declared;
}

// invariant: a specification is of one tier: a cell and a contract are never declared together, since no host holds
// both, and the router could send the suite to neither.
function checked<Declared extends Services>(services: Declared): Declared {
    const tiers = new Set(Object.values(services).map((service) => service.tier));
    if (tiers.has('cell') && tiers.has('contract')) {
        throw refused(
            'a specification declares a cell() and a contract(): no host holds both, so declare each in a specification of its own',
        );
    }
    declared.push(tiers.has('cell') ? 'cell' : tiers.has('contract') ? 'contract' : 'emulated');
    return services;
}

// invariant: every specification this process declared leaves the tier its services hold, in the order it was
// declared, so the router that imports one reads its tier from the services' own `.tier`.
const declared: Tier[] = [];
export function declaredTiers(): readonly Tier[] {
    return [...declared];
}

function everyStarted<Declared extends Services>(
    handles: Readonly<Record<string, unknown>>,
    services: Declared,
): handles is Handles<Declared> {
    return Object.keys(services).every((name) => name in handles);
}

// value: where a program a chain runs is started: the environment a service holding it handed, and the folders the
// services handed to put first on its PATH.
interface Where {
    readonly env: Readonly<Record<string, string>>;
    readonly path: readonly string[];
}

// invariant: a chain starts every service it declares, the emulated ones first, since a cell or a contract may read
// the machines started beside it; it then runs its act, and ends every service it started, in the reverse order,
// however the act ended. What a service's end throws fails the chain even when the act caught what it refused.
async function chained<Declared extends Services, Value>(
    services: Declared,
    act: (handles: Handles<Declared>, where: Where) => Promise<Value> | Value,
): Promise<Value> {
    const ordered = Object.entries(services).toSorted(
        ([, one], [, other]) => Number(one.tier !== 'emulated') - Number(other.tier !== 'emulated'),
    );
    const resets: (() => void)[] = [];
    const handles: Record<string, unknown> = {};
    const env: Record<string, string> = {};
    const path: string[] = [];
    const ended = (): Error[] =>
        resets.toReversed().flatMap((reset) => {
            try {
                reset();
                return [];
            } catch (error) {
                return [error instanceof Error ? error : new Error(JSON.stringify(error))];
            }
        });
    let value: Value;
    try {
        for (const [name, service] of ordered) {
            const started = await service.start({ ...handles });
            resets.push(started.reset);
            handles[name] = started.handle;
            Object.assign(env, started.env);
            path.push(...(started.path ?? []));
        }
        if (!everyStarted(handles, services)) {
            throw refused('a chain acted before every service it declares had started');
        }
        value = await act(handles, { env, path });
    } catch (error) {
        ended();
        throw error;
    }
    const [failed] = ended();
    if (failed !== undefined) {
        throw failed;
    }
    return value;
}

function cleanupOf(services: Services): () => Promise<void> {
    return async () => {
        await Promise.resolve();
        for (const service of Object.values(services)) {
            service.end();
        }
    };
}

// value: the words of a line, as a shell splits a line with no quote in it; a line that holds one is refused, since a
// shell would keep its quoted words together and this split would not.
function wordsOf(line: string): readonly string[] {
    if (/["'`]/u.test(line)) {
        throw refused(
            `the line ${JSON.stringify(line)} holds a quote, and cli.exec splits a line at its spaces alone: write words without quotes`,
        );
    }
    return line.split(/\s+/u).filter(Boolean);
}

// invariant: the built program runs inside a cell alone, never on the host that runs the suite: a program of the
// product run there would reach the host's own programs, its HOME and its keychain. So `exec` refuses, before any
// service starts, a specification that declares no cell(); inside one, the program is started with the cell's
// environment alone, the folders the services hand (a machine's bin of doubles) first on its PATH.
function where(given: Where): Readonly<Record<string, string>> {
    return {
        ...given.env,
        PATH: [...given.path, ...(given.env.PATH === undefined ? [] : [given.env.PATH])].join(':'),
    };
}

export const specification = {
    cli<Declared extends Services>(
        built: string,
        options: Options<Declared>,
    ): { readonly cleanup: () => Promise<void>; readonly cli: CliChain } {
        const services = checked(options.services);
        const celled = Object.values(services).some((service) => service.tier === 'cell');
        return {
            cleanup: cleanupOf(services),
            cli: {
                exec: async (line) => {
                    const words = wordsOf(line);
                    if (!celled) {
                        throw refused(
                            `cli.exec runs the built program inside a cell alone, and this specification declares no cell(): declare one beside its machines, and run it by \`make real\` on a marked Linux guest (${built} ${line})`,
                        );
                    }
                    if (!inCell()) {
                        throw refused(
                            `cli.exec runs the built program inside a cell alone, and this process stands in none, whatever its services say: run it by \`make real\` on a marked Linux guest (${built} ${line})`,
                        );
                    }
                    return await chained(services, async (_, given) => {
                        const ran = Bun.spawn([built, ...words], {
                            env: where(given),
                            stderr: 'pipe',
                            stdin: 'ignore',
                            stdout: 'pipe',
                        });
                        const [stdout, stderr, exitCode] = await Promise.all([
                            new Response(ran.stdout).text(),
                            new Response(ran.stderr).text(),
                            ran.exited,
                        ]);
                        return { output: { exitCode, stderr, stdout } };
                    });
                },
            },
        };
    },
    integration<Declared extends Services>(
        options: Options<Declared>,
    ): {
        readonly cleanup: () => Promise<void>;
        readonly integration: IntegrationChain<Declared>;
    } {
        const services = checked(options.services);
        return {
            cleanup: cleanupOf(services),
            integration: {
                call: async (act) => ({
                    value: await chained(services, async (handles) => await act(handles)),
                }),
            },
        };
    },
};
