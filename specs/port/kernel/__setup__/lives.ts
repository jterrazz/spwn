// value: a signal a drawn step sends: none, to ask whether a process is there, or one that ends it.
export type Sent = 0 | 'SIGKILL' | 'SIGTERM';

// value: a process a drawn step names: a child by its rank among the programs that started, as itself or as the
// group it leads; this process; this process's group; the first process of the system.
export type Target =
    | { readonly child: number; readonly group: boolean }
    | { readonly of: 'first' | 'me' | 'mine' };

// value: what a drawn program is: `/bin/cat`, a shell that starts two sleeps in the group it leads and says so, a word
// read back at its start so that no signal races its forks, a script laid in the run's folder that says a word and
// ends, waited for as it starts, a program at a name nothing holds, or `/bin/cat` handed an environment with a name
// that is empty.
export type Program = 'cat' | 'laid' | 'missing' | 'pair' | 'unnamed';

// value: one step of a sequence of processes and sockets. A child and a listener are named by their rank among those
// the sequence started or listened on and the kernel answered, so a start or a listen refused names nothing after.
export type LifeStep =
    | { readonly verb: 'close' | 'end' | 'wait'; readonly child: number }
    | { readonly verb: 'dial'; readonly name: string }
    | { readonly verb: 'exit' }
    | { readonly verb: 'getpgid' | 'getsid'; readonly target: Target }
    | { readonly verb: 'kill'; readonly signal: Sent; readonly target: Target }
    | {
          readonly verb: 'listen';
          readonly handed: boolean;
          readonly mode: number;
          readonly name: string;
      }
    | { readonly verb: 'spawn'; readonly program: Program; readonly session: boolean }
    | { readonly verb: 'stop'; readonly listener: number }
    | { readonly verb: 'write'; readonly child: number; readonly text: string };

// value: where a child the draw started stands: its input open and its output read, its output let go, ended or sent
// a signal that ends it and so to be waited for, or waited for.
type Stage = 'closing' | 'gone' | 'hushed' | 'open';

interface Life {
    readonly kind: 'cat' | 'pair';
    readonly session: boolean;
    stage: Stage;
}

interface Bound {
    readonly handed: boolean;
    readonly name: string;
    stopped: boolean;
}

// value: what the draw knows of a sequence so far: its children and its listeners, as the kernel answers them.
interface Drawn {
    readonly children: Life[];
    readonly listeners: Bound[];
}

type Draw = <T>(among: readonly T[]) => T;

// invariant: the fuzz draws from a domain fixed before any run: the names of two sockets and one never listened on;
// three modes; texts of nothing, one byte, a line and words. A step is drawn only where its answer does not race on the
// real kernel: a child sent a signal that ends it, or whose input ended, is only waited for next, since its end and
// its reaping race what is asked of it; a signal that ends goes to a pair of sleeps by its group alone, since one sleep
// left would hold its output; the group of a pair waited for is asked nothing, since the sleep its leader started,
// ended with it but no child of this process, is reaped by the first process of the system when that gets to it, and
// until then the group answers to a signal by the host's timing; nothing that ends
// is sent to this process, its group or the first process of the system; the session of a child waited for is never
// asked, as no case proves it.
const names = ['s', 't'];
const dialled = ['s', 't', 'u'];
const modes = [0o600, 0o644, 0o777];
const texts = ['', 'x', 'hello\n', 'a b c'];
const ending: readonly Sent[] = ['SIGKILL', 'SIGTERM'];
const signals: readonly Sent[] = [0, 'SIGKILL', 'SIGTERM'];

// value: the gate's seeds of the process fuzz, the same on every run, and the length of the sequence each draws.
export const livesGate = { count: 400, first: 1 } as const;
export const livesLength = 24;

const modulus = 2_147_483_647;

// value: a seeded draw, the same numbers for the same seed on every host: the Lehmer generator of the file fuzz.
function prng(seed: number): () => number {
    let state = seed % modulus || 1;
    const next = (): number => {
        state = (state * 48_271) % modulus;
        return state;
    };
    for (let burned = 0; burned < 8; burned += 1) {
        next();
    }
    return () => next() / modulus;
}

function spawns(draw: Draw): readonly (() => LifeStep)[] {
    return [
        () => ({ program: 'cat', session: draw([false, true]), verb: 'spawn' }),
        () => ({ program: 'cat', session: draw([false, true]), verb: 'spawn' }),
        () => ({ program: 'pair', session: true, verb: 'spawn' }),
        () => ({ program: 'missing', session: draw([false, true]), verb: 'spawn' }),
        () => ({ program: 'unnamed', session: draw([false, true]), verb: 'spawn' }),
        () => ({ program: 'laid', session: draw([false, true]), verb: 'spawn' }),
    ];
}

function selves(draw: Draw): readonly (() => LifeStep)[] {
    return [
        () => ({ signal: draw(signals), target: { of: 'first' }, verb: 'kill' }),
        () => ({ signal: 0, target: { of: draw(['me', 'mine'] as const) }, verb: 'kill' }),
        () => ({ target: { of: 'me' }, verb: draw(['getpgid', 'getsid'] as const) }),
    ];
}

function sockets(draw: Draw, drawn: Drawn): readonly (() => LifeStep)[] {
    const listened = drawn.listeners.length;
    return [
        () => ({
            handed: draw([false, true]),
            mode: draw(modes),
            name: draw(names),
            verb: 'listen',
        }),
        () => ({ name: draw(dialled), verb: 'dial' }),
        ...(listened === 0
            ? []
            : [
                  () =>
                      ({
                          listener: draw(Array.from({ length: listened }, (_each, at) => at)),
                          verb: 'stop',
                      }) as const,
              ]),
        ...(drawn.listeners.some((each) => each.handed) ? [() => ({ verb: 'exit' }) as const] : []),
    ];
}

function asked(child: number, life: Life, draw: Draw): readonly (() => LifeStep)[] {
    const target = (group: boolean): Target => ({ child, group });
    return [
        () => ({ signal: 0, target: target(life.session && draw([false, true])), verb: 'kill' }),
        () => ({ target: target(false), verb: draw(['getpgid', 'getsid'] as const) }),
        ...(life.session
            ? []
            : [() => ({ signal: draw(signals), target: target(true), verb: 'kill' }) as const]),
    ];
}

function onLive(child: number, life: Life, draw: Draw): readonly (() => LifeStep)[] {
    const ended = (group: boolean): LifeStep => ({
        signal: draw(ending),
        target: { child, group },
        verb: 'kill',
    });
    const signalled =
        life.kind === 'pair'
            ? [() => ended(true)]
            : [() => ended(false), () => ended(life.session)];
    const fed =
        life.kind === 'cat'
            ? [
                  () => ({ child, verb: 'end' }) as const,
                  ...(life.stage === 'open'
                      ? [() => ({ child, text: draw(texts), verb: 'write' }) as const]
                      : []),
              ]
            : [];
    return [
        ...asked(child, life, draw),
        ...signalled,
        ...fed,
        ...(life.stage === 'open' ? [() => ({ child, verb: 'close' }) as const] : []),
    ];
}

function onGone(child: number, life: Life, draw: Draw): readonly (() => LifeStep)[] {
    const group = life.kind === 'cat' && draw([false, true]);
    return [
        () => ({ signal: draw(signals), target: { child, group }, verb: 'kill' }),
        () => ({ target: { child, group: false }, verb: 'getpgid' }),
    ];
}

function onChild(draw: Draw, drawn: Drawn): readonly (() => LifeStep)[] {
    if (drawn.children.length === 0) {
        return [];
    }
    const child = draw(Array.from({ length: drawn.children.length }, (_each, at) => at));
    const life = drawn.children[child];
    if (life === undefined) {
        return [];
    }
    if (life.stage === 'closing') {
        return [() => ({ child, verb: 'wait' })];
    }
    return life.stage === 'gone' ? onGone(child, life, draw) : onLive(child, life, draw);
}

function started(drawn: Drawn, step: Extract<LifeStep, { verb: 'spawn' }>): void {
    if (step.program === 'cat' || step.program === 'pair') {
        drawn.children.push({ kind: step.program, session: step.session, stage: 'open' });
    }
}

// value: whether a signal that ends a child is sent to it: by its number, or by the group it leads.
function ends(life: Life, step: Extract<LifeStep, { verb: 'kill' }>): boolean {
    return step.signal !== 0 && 'child' in step.target && (!step.target.group || life.session);
}

function bound(drawn: Drawn, step: Extract<LifeStep, { verb: 'listen' }>): void {
    if (!drawn.listeners.some((each) => each.name === step.name && !each.stopped)) {
        drawn.listeners.push({ handed: step.handed, name: step.name, stopped: false });
    }
}

// invariant: the draw follows what the kernel answers: a child starts only from a program there with a whole
// environment, a socket is listened on only at a name no live listener holds, and the end of the process lets go of
// every listener it was handed.
function lived(drawn: Drawn, step: LifeStep): void {
    switch (step.verb) {
        case 'spawn': {
            started(drawn, step);
            return;
        }
        case 'listen': {
            bound(drawn, step);
            return;
        }
        case 'stop': {
            const listener = drawn.listeners[step.listener];
            if (listener !== undefined) {
                listener.stopped = true;
            }
            return;
        }
        case 'exit': {
            for (const each of drawn.listeners.filter((listener) => listener.handed)) {
                each.stopped = true;
            }
            return;
        }
        default: {
            staged(drawn, step);
        }
    }
}

const stages = { close: 'hushed', end: 'closing', wait: 'gone' } as const;

function staged(drawn: Drawn, step: LifeStep): void {
    if (step.verb === 'close' || step.verb === 'end' || step.verb === 'wait') {
        const life = drawn.children[step.child];
        if (life !== undefined) {
            life.stage = stages[step.verb];
        }
    }
    if (step.verb === 'kill' && 'child' in step.target) {
        const life = drawn.children[step.target.child];
        if (life !== undefined && life.stage !== 'gone' && ends(life, step)) {
            life.stage = 'closing';
        }
    }
}

// value: the sequence a seed draws, of `length` steps, the same on every host.
export function livesOf(seed: number, length: number): readonly LifeStep[] {
    const random = prng(seed);
    const draw: Draw = (among) => {
        const picked = among[Math.floor(random() * among.length)];
        if (picked === undefined) {
            throw new Error('nothing to draw among');
        }
        return picked;
    };
    const drawn: Drawn = { children: [], listeners: [] };
    const steps: LifeStep[] = [];
    for (let at = 0; at < length; at += 1) {
        const step = draw([
            ...spawns(draw),
            ...selves(draw),
            ...sockets(draw, drawn),
            ...onChild(draw, drawn),
            ...onChild(draw, drawn),
            ...onChild(draw, drawn),
        ])();
        lived(drawn, step);
        steps.push(step);
    }
    return steps;
}
