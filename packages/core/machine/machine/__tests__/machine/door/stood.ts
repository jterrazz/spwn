import { background, withCancel } from '../../../../../kernel/confirmation/context.ts';
import type { Context } from '../../../../../kernel/confirmation/context.ts';
import { Doors } from '../../../internal/application/doors.ts';
import type {
    Caller,
    DoorPorts,
    Doorway,
    Inward,
    Running,
} from '../../../internal/application/doors.ts';
import { prepare, ways } from '../../../internal/domain/door.ts';
import type { Way } from '../../../internal/domain/door.ts';

export const dev: Running = {
    creation: 'dev@20270101T000000Z',
    disk: 'kept',
    id: 'dev',
    system: 'linux',
};
export const at = `/home/admin/${prepare()[4]}/${prepare()[5]}`;
const right = `admin 700 directory\n${'admin 600 socket\n'.repeat(3)}`;
const encoder = new TextEncoder();

export type Asked = {
    readonly back?: string;
    // value: what the keep of the program throws, as a connection cut while it is read.
    readonly cut?: string;
    // value: the step the guest never answers.
    readonly hangs?: 'allows' | 'dial' | 'inward' | 'run';
    readonly lacking?: string;
    readonly proved?: 'unread' | boolean;
    // value: called as the socket is read back.
    readonly reading?: () => void;
    readonly refuses?: string;
    readonly sshd?: string;
};

export type Opened = {
    readonly call: (way?: Way) => Inward & { ended: boolean };
    readonly cut: () => void;
};

// value: one connection of a program of the guest, which says whether it was let go.
function connected(): Inward & { ended: boolean } {
    const sent: Uint8Array[] = [];
    const connection: Inward & { ended: boolean } = {
        close: () => {
            connection.ended = true;
        },
        drained: async () => {
            await Promise.resolve();
        },
        ended: false,
        read: async () => await Promise.resolve(sent.shift()),
        write: () => {
            connection.ended ||= false;
        },
    };
    return connection;
}

// value: a step that ends only as it is cut.
async function cutBy({ signal }: Context): Promise<never> {
    const { promise, reject } = Promise.withResolvers<never>();
    signal.addEventListener('abort', () => {
        reject(new Error('the step was cut'));
    });
    return await promise;
}

// value: a guest dialed: what its steps answer, and its socket, noted as they are asked.
export function dialed(asked: Asked, did: string[], openings: Opened[]): Doorway {
    const { promise, resolve } = Promise.withResolvers<Error | undefined>();
    const cut = (): void => {
        resolve(undefined);
    };
    const takes = new Map<string, (connection: Inward) => void>();
    return {
        allows: async (context) => {
            did.push('sshd');
            await (asked.hangs === 'allows' ? cutBy(context) : Promise.resolve());
            return await Promise.resolve(asked.sshd ?? '');
        },
        close: async () => {
            did.push('close');
            cut();
            await Promise.resolve();
        },
        gone: promise,
        inward: async (context, path, take) => {
            did.push(`socket ${path}`);
            takes.set(path, take);
            await (asked.hangs === 'inward' ? cutBy(context) : Promise.resolve());
            const call = (way: Way = 'engine') => {
                const connection = connected();
                takes.get(ways(at).find(([one]) => one === way)?.[1] ?? '')?.(connection);
                return connection;
            };
            if (path === at) {
                openings.push({ call, cut });
            }
            await (asked.refuses === undefined
                ? Promise.resolve()
                : Promise.reject(new Error(asked.refuses)));
        },
        run: async (context, words) => {
            did.push(words.includes('stat') ? 'stat' : (words[0] ?? ''));
            if (did.at(-1) === 'stat') {
                asked.reading?.();
                await (asked.hangs === 'run' ? cutBy(context) : Promise.resolve());
            }
            const answers = { sh: at, stat: asked.back ?? right };
            const said = Object.entries(answers).find(([one]) => one === did.at(-1))?.[1];
            return await Promise.resolve({ errors: '', exit: 0, output: encoder.encode(said) });
        },
    };
}

// value: a wait the proof ends, each noted.
function resting(waits: number[]): { next: () => void; wait: DoorPorts['wait'] } {
    const rest = {
        next: (): void => {
            waits.length = 0;
        },
        wait: async (signal: AbortSignal, milliseconds: number): Promise<void> => {
            waits.push(milliseconds);
            const { promise, resolve } = Promise.withResolvers<true>();
            rest.next = () => {
                resolve(true);
            };
            signal.addEventListener('abort', rest.next);
            await promise;
        },
    };
    return rest;
}

// value: the doors of a fleet the proof plays: what each opening did in order, the connections it holds, the waits
// asked between two, and who called with what.
export function stood(asked: Asked = {}, step?: number) {
    const did: string[] = [];
    const waits: number[] = [];
    const calls: { readonly caller: Caller; readonly context: Context; readonly way: Way }[] = [];
    const openings: Opened[] = [];
    const fleet = {
        kept: [dev] as readonly Running[],
        running: [dev] as Promise<readonly Running[]> | readonly Running[],
    };
    const clock = { now: 0 };
    const rest = resting(waits);
    const doors = new Doors(
        {
            dial: async (context) => {
                did.push('dial');
                await (asked.hangs === 'dial' ? cutBy(context) : Promise.resolve());
                return await Promise.resolve(dialed(asked, did, openings));
            },
            keep: async () => {
                did.push('keep');
                return await (asked.cut === undefined
                    ? Promise.resolve(asked.lacking)
                    : Promise.reject(new Error(asked.cut)));
            },
            kept: async () => await Promise.resolve(fleet.kept),
            now: () => clock.now,
            proved: async () => {
                did.push('proved');
                const { proved = true } = asked;
                return await Promise.resolve(proved === 'unread' ? undefined : proved);
            },
            running: async () => await fleet.running,
            wait: rest.wait,
        },
        step,
    );
    const [context, end] = withCancel(background());
    const begin = async (): Promise<void> => {
        await doors.begin(context, (each, _connection, caller, way) => {
            calls.push({ caller, context: each, way });
        });
        await settled();
    };
    const next = async (): Promise<void> => {
        rest.next();
        await settled();
    };
    return { begin, calls, clock, did, doors, end, fleet, next, openings, waits };
}

// value: every step already asked has ended.
export async function settled(): Promise<void> {
    await new Promise<void>((resolve) => {
        setTimeout(resolve, 5);
    });
}
