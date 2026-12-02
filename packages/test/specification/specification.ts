import { refused } from '../service.ts';
import type { Handles, Service } from '../service.ts';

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
    return services;
}

function everyStarted<Declared extends Services>(
    handles: Readonly<Record<string, unknown>>,
    services: Declared,
): handles is Handles<Declared> {
    return Object.keys(services).every((name) => name in handles);
}

// invariant: a chain starts every service it declares, the emulated ones first, since a cell or a contract may read
// the machines started beside it; it then runs its act, and ends every service it started, in the reverse order,
// however the act ended. What a service's end throws fails the chain even when the act caught what it refused.
async function chained<Declared extends Services, Value>(
    services: Declared,
    act: (handles: Handles<Declared>) => Promise<Value> | Value,
): Promise<Value> {
    const ordered = Object.entries(services).toSorted(
        ([, one], [, other]) => Number(one.tier !== 'emulated') - Number(other.tier !== 'emulated'),
    );
    const resets: (() => void)[] = [];
    const handles: Record<string, unknown> = {};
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
            const { handle, reset } = service.start({ ...handles });
            resets.push(reset);
            handles[name] = handle;
        }
        if (!everyStarted(handles, services)) {
            throw refused('a chain acted before every service it declares had started');
        }
        value = await act(handles);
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

// value: the words of a line, as a shell splits a line with no quote in it.
const wordsOf = (line: string): readonly string[] => line.split(/\s+/u).filter(Boolean);

export const specification = {
    cli<Declared extends Services>(
        built: string,
        options: Options<Declared>,
    ): { readonly cleanup: () => Promise<void>; readonly cli: CliChain } {
        const services = checked(options.services);
        return {
            cleanup: cleanupOf(services),
            cli: {
                exec: async (line) =>
                    await chained(services, async () => {
                        const ran = Bun.spawn([built, ...wordsOf(line)], {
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
                    }),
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
                call: async (act) => ({ value: await chained(services, act) }),
            },
        };
    },
};
