import { drawer } from '../../../__tests__/__setup__/shapes.ts';
import type { Draw } from '../../../__tests__/__setup__/shapes.ts';
import { unmade } from '../__setup__/homes.ts';
import type { Place } from '../__setup__/homes.ts';
import { call } from '../__setup__/life.ts';
import { acts, ended, endOf, journaled, listed, listing, rows } from './__setup__/acts.ts';
import type { Act, Fleet, State } from './__setup__/acts.ts';
import { openedOver } from './__setup__/fleet.ts';

// value: one call of a crowd: what it does, and the machine it names.
type Asked = { readonly act: Act; readonly name: string };

// value: a call of a crowd that ended, and how.
type Heard = Asked & { readonly ends: string };

// value: the calls asked at one moment, and how many moments a run holds.
const crowd = 6;
const moments = 10;

// value: the most a crowd may take to be answered whole: past it, a call is lost or two wait for each other.
const within = 20_000;

function drawn(draw: Draw, names: readonly string[]): readonly Asked[] {
    return Array.from({ length: crowd }, () => {
        const act = acts[draw(acts.length)];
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
// creation back, another creation finds the name taken, and any other call finds the machine unmade.
function meanwhile(act: Act): { readonly ends: string; readonly to: State } {
    if (act.call === 'machines.delete') {
        return endOf(act, 'stopped');
    }
    return {
        ends: act.call === 'machines.create' ? 'machine.taken' : 'machine.unmade',
        to: 'absent',
    };
}

// value: every state the calls on one machine can leave when they run one after another, in some order that ends each as
// it was heard; none when no order does. A creation runs in two steps, the name it takes and the machine it makes.
function left(at: At, calls: readonly Heard[]): readonly State[] {
    if (at.making !== undefined) {
        const made = at.making === 'answer' ? left({ state: 'stopped' }, calls) : [];
        return made.concat(
            calls.flatMap((one, index) => {
                const { ends, to } = meanwhile(one.act);
                const rest = calls.toSpliced(index, 1);
                if (ends !== one.ends) {
                    return [];
                }
                if (ends !== 'answer') {
                    return left(at, rest);
                }
                return at.making === 'engine.cancelled' ? left({ state: to }, rest) : [];
            }),
        );
    }
    return calls.length === 0
        ? [at.state]
        : calls.flatMap((one, index) => {
              const { ends, to } = endOf(one.act, at.state);
              const rest = calls.toSpliced(index, 1);
              if (one.act.call === 'machines.create' && ends === 'answer') {
                  return left({ making: one.ends, state: at.state }, rest);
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
    const answer = async (): Promise<string> => ended(await call(place, act.line(name)));
    return { act, ends: await Promise.race([answer(), late()]), name };
}

describe('crowd', () => {
    afterAll(async () => {
        await unmade();
    });

    // invariant: calls asked at one moment end as if they had been asked one after another, in some order: each is
    // answered, none waits for ever, and a refused one leaves nothing.
    test.each([
        ['one machine', 7, ['one']],
        ['one machine', 90_210, ['one']],
        ['several machines', 1, ['one', 'two', 'three']],
        ['several machines', 2026, ['one', 'two', 'three']],
    ] as const)(
        'the calls asked at the same time on %s, drawn from the seed %i, are all answered and leave what some order of them leaves',
        async (_on, seed, names) => {
            // Given - a whole engine over an emulated system
            const { engine, place } = await openedOver('linux');
            const draw = drawer(seed);
            let fleet: Fleet = Object.fromEntries(names.map((name) => [name, 'absent']));
            const kept: string[] = [];

            // When - crowds of calls are asked, each at one moment, and the fleet is listed once each has ended
            const unexplained: unknown[] = [];
            for (let moment = 0; moment < moments && unexplained.length === 0; moment += 1) {
                const heard = await Promise.all(
                    drawn(draw, names).map(async (one) => await answered(place, one)),
                );
                const now = await listed(place);
                const found = explained(fleet, heard, now);
                if (found === undefined) {
                    const calls = heard.map((one) => `${one.act.line(one.name)} ${one.ends}`);
                    unexplained.push({ before: listing(fleet), calls, moment, now });
                }
                fleet = found ?? fleet;
                kept.push(...heard.flatMap((one) => journaled(one.act, one.ends)));
            }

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
});
