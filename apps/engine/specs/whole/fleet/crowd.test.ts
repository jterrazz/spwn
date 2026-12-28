import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { drawer } from '../../../__tests__/support/shapes.ts';
import type { Draw } from '../../../__tests__/support/shapes.ts';
import { homed, unmade } from '../__setup__/homes.ts';
import type { Place } from '../__setup__/homes.ts';
import { call, lingering } from '../__setup__/life.ts';
import {
    acts,
    done,
    ended,
    endOf,
    journaled,
    listed,
    listing,
    rows,
    tool,
    working,
} from './__setup__/acts.ts';
import type { Act, Fleet, State } from './__setup__/acts.ts';
import { openedOver, started } from './__setup__/fleet.ts';
import { followed, replaced } from './__setup__/repairs.ts';

// value: one call of a crowd: what it does, and the machine it names.
type Asked = { readonly act: Act; readonly name: string };

// value: a call of a crowd that ended, how, and the words it was answered.
type Heard = Asked & { readonly ends: string; readonly said: string };

// value: the calls asked at one moment.
const crowd = 6;

// value: the acts drawn on a machine being made: what makes it, and what a person tries on it meanwhile.
const creating = acts.filter(
    ({ call: name, from }) =>
        ['machines.create', 'machines.delete', 'machines.stop'].includes(name) &&
        'to' in from.stopped !== (name === 'machines.create'),
);

// value: the most a crowd may take to be answered whole: past it, a call is lost or two wait for each other.
const within = 20_000;

function drawn(draw: Draw, among: readonly Act[], names: readonly string[]): readonly Asked[] {
    return Array.from({ length: crowd }, () => {
        const act = among[draw(among.length)];
        const name = names[draw(names.length)];
        if (act === undefined || name === undefined) {
            throw new Error('the draw fell outside the acts');
        }
        return { act, name };
    });
}

// value: a machine as its calls leave it one after another: its state, and the creation still to be made, if one is.
type At = { readonly making?: string; readonly state: State };

// value: what a call does to a machine whose creation has taken the name and is not made yet: a deletion takes that
// creation back, another creation finds the name taken, a call never confirmed is refused as ever, and any other call
// finds the machine unmade.
function meanwhile({ act, name }: Asked): { readonly ends: string; readonly to: State } {
    const { ends, to } = endOf(act, name, 'stopped');
    if (act.call === 'machines.delete' || (!done(ends) && ends.startsWith('confirmation.'))) {
        return { ends, to };
    }
    return {
        ends: act.call === 'machines.create' ? 'machine.taken' : 'machine.unmade',
        to: 'absent',
    };
}

// value: every state the calls on one machine can leave when they run one after another, in some order that ends each as
// it was heard; none when no order does. A creation runs in two steps, the name it takes and the machine it makes.
function left(at: At, calls: readonly Heard[]): readonly State[] {
    const { making } = at;
    if (making !== undefined) {
        const made = done(making) ? left({ state: 'stopped' }, calls) : [];
        return made.concat(
            calls.flatMap((one, index) => {
                const { ends, to } = meanwhile(one);
                const rest = calls.toSpliced(index, 1);
                if (ends !== one.ends) {
                    return [];
                }
                if (!done(ends)) {
                    return left(at, rest);
                }
                return making === 'engine.cancelled' ? left({ state: to }, rest) : [];
            }),
        );
    }
    return calls.length === 0
        ? [at.state]
        : calls.flatMap((one, index) => {
              const { ends, to } = endOf(one.act, one.name, at.state);
              const rest = calls.toSpliced(index, 1);
              if (one.act.call === 'machines.create' && done(ends)) {
                  return one.ends === ends || one.ends === 'engine.cancelled'
                      ? left({ making: one.ends, state: at.state }, rest)
                      : [];
              }
              return ends === one.ends ? left({ state: to }, rest) : [];
          });
}

// value: the fleet listed after a crowd, when some order of its calls explains it; nothing when none does.
function explained(
    before: Fleet,
    heard: readonly Heard[],
    now: readonly string[],
): Fleet | undefined {
    const after: Record<string, State> = {};
    for (const [name, state] of Object.entries(before)) {
        const seen = now.filter((row) => row.startsWith(`${name} `)).join(', ');
        const calls = heard.filter((one) => one.name === name);
        const found = left({ state }, calls).find(
            (one) => listing({ [name]: one }).join(', ') === seen,
        );
        if (found === undefined) {
            return undefined;
        }
        after[name] = found;
    }
    return after;
}

async function late(): Promise<string> {
    await Bun.sleep(within);
    return 'no answer';
}

// value: how a call ended, or that no answer came in time.
async function answered(place: Place, { act, name }: Asked): Promise<Heard> {
    const said = await Promise.race([call(place, act.line(name)), late()]);
    return { act, ends: ended(said), name, said };
}

// value: what is drawn, and for how many moments, from the fleet as it stands.
type Drawn = {
    readonly among: readonly Act[];
    readonly draw: Draw;
    readonly fleet: Fleet;
    readonly moments: number;
};

// value: crowds of calls, each asked at one moment, the fleet listed once each has ended: the first crowd no order of
// its calls explains, if one is, and the lines the journal has to hold.
async function crowds(
    place: Place,
    { among, draw, moments, ...given }: Drawn,
): Promise<{ readonly kept: readonly string[]; readonly unexplained: readonly unknown[] }> {
    let { fleet } = given;
    const kept: string[] = [];
    for (let moment = 0; moment < moments; moment += 1) {
        const heard = await Promise.all(
            drawn(draw, among, Object.keys(fleet)).map(async (one) => await answered(place, one)),
        );
        const now = await listed(place);
        const found = explained(fleet, heard, now);
        if (found === undefined) {
            const calls = heard.map((one) => `${one.act.line(one.name)} ${one.said}`);
            return { kept, unexplained: [{ before: listing(fleet), calls, moment, now }] };
        }
        fleet = found;
        kept.push(...heard.flatMap((one) => journaled(one.act, one.ends)));
    }
    return { kept, unexplained: [] };
}

describe('crowd', () => {
    afterAll(async () => {
        await unmade();
    });

    // invariant: calls asked at one moment end as if they had been asked one after another, in some order: each is
    // answered by its own answer, none waits for ever, and a refused one leaves nothing.
    test.each([
        ['one machine', 103, { among: acts, moments: 6, names: ['one'] }],
        [
            'one machine made, stopped and deleted',
            103,
            { among: creating, moments: 8, names: ['one'] },
        ],
        ['several machines', 1, { among: acts, moments: 5, names: ['one', 'two', 'three'] }],
    ] as const)(
        'the calls asked at the same time on %s, drawn from the seed %i, are all answered and leave what some order of them leaves',
        async (_on, seed, { among, moments, names }) => {
            // Given - a whole engine over an emulated system
            const { engine, place } = await openedOver('linux');
            const fleet: Fleet = Object.fromEntries(names.map((name) => [name, 'absent']));

            // When - crowds of calls are asked, each at one moment
            const { kept, unexplained } = await crowds(place, {
                among,
                draw: drawer(seed),
                fleet,
                moments,
            });

            // Then - some order of the calls of each crowd ends each as it ended, and leaves the fleet listed
            expect(unexplained).toStrictEqual([]);

            // Then - the journal holds each act once
            const lines = await rows(place, 'journal.show', 'lines', [
                'call',
                'outcome',
                'failure',
            ]);
            expect(lines.toSorted()).toStrictEqual(kept.toSorted());
            await engine.stdin.end();
        },
        60_000,
    );

    // invariant: the emulated system never ends a machine by itself: a run of a guest that is slow to end leaves the
    // next one its place, as the real one does.
    test('a machine restarted stays up when its run before is slow to end', async () => {
        // Given - a machine that runs, over a system whose runs end only once the next one began
        const { engine, place } = await openedOver('linux', lingering);
        await expect(started(place, 'one')).resolves.toStrictEqual([true, true]);

        // When - it is restarted
        const line = '{"call":"machines.restart","input":{"machine":"one"},"confirmed":true}';
        const said = await call(place, line);

        // Then - it is answered running, and is listed so
        expect(said).toBe('{"answer":{"id":"one","name":"one","state":"running"}}');
        await expect(listed(place)).resolves.toStrictEqual(['one running']);
        await engine.stdin.end();
    }, 60_000);

    // invariant: a machine whose guest runs the steps of an install is held by its name to the end of that install: a
    // stop asked meanwhile waits and cuts it nowhere, and an install said failed ran no step.
    test.each([1])(
        'the installs, starts and stops asked at the same time on one machine, drawn from the seed %i, leave what some order of them leaves, no install cut between two steps',
        async (seed) => {
            // Given - a machine whose guest writes down each step of apt, and takes its time to run it
            const { engine, place } = await openedOver('linux');
            await started(place, 'one');
            const tools = ['tool-1', 'tool-2'];
            followed(place, Object.fromEntries(tools.map(tool)));
            const steps = join(homed(), 'steps');
            const sudo = readFileSync(join(place.machines, 'programs', 'sudo'), 'utf8');
            const noted = `case "$*" in *apt-get*) echo step >> '${steps}'; /bin/sleep 0.3;; esac\n`;
            replaced(place, 'sudo', `${noted}${sudo}`);

            // When - crowds of calls are asked, each at one moment, of the machine running, each for a tool of its own
            const draw = drawer(seed);
            const seen: unknown[] = [];
            const whole: unknown[] = [];
            for (const name of tools) {
                await call(place, '{"call":"machines.start","input":{"name":"one"}}');
                writeFileSync(steps, '');
                const { kept, unexplained } = await crowds(place, {
                    among: working(name),
                    draw,
                    fleet: { one: 'running' },
                    moments: 1,
                });
                const installed = kept.includes('plugins.install done');
                seen.push({ ran: readFileSync(steps, 'utf8'), unexplained });
                whole.push({ ran: installed ? 'step\nstep\n' : '', unexplained: [] });
            }

            // Then - some order of the calls explains each crowd, and apt ran its two steps for an install done, else none
            expect(seen).toStrictEqual(whole);
            await engine.stdin.end();
        },
        60_000,
    );
});
