import { drawer } from '../../../__tests__/__setup__/shapes.ts';
import type { Draw } from '../../../__tests__/__setup__/shapes.ts';
import { unmade } from '../__setup__/homes.ts';
import { call } from '../__setup__/life.ts';
import { acts, ended, endOf, journaled, listed, listing, rows } from './__setup__/acts.ts';
import type { Fleet } from './__setup__/acts.ts';
import { openedOver } from './__setup__/fleet.ts';

// value: one call drawn: its line, how it must end, the fleet after it, and its line of the journal if it has one.
interface Step {
    readonly after: Fleet;
    readonly ends: string;
    readonly journaled: readonly string[];
    readonly line: string;
}

// value: as many calls as asked, each drawn on a machine of the fleet, with what each must answer and leave.
function ordered(draw: Draw, names: readonly string[], count: number): readonly Step[] {
    let fleet: Fleet = Object.fromEntries(names.map((name) => [name, 'absent']));
    return Array.from({ length: count }, () => {
        const act = acts[draw(acts.length)];
        const name = names[draw(names.length)] ?? '';
        if (act === undefined) {
            throw new Error('the draw fell outside the acts');
        }
        const { ends, to } = endOf(act, name, fleet[name] ?? 'absent');
        fleet = { ...fleet, [name]: to };
        return {
            after: fleet,
            ends,
            journaled: journaled(act, ends),
            line: act.line(name),
        };
    });
}

const names = ['one', 'two'];

describe('order', () => {
    afterAll(async () => {
        await unmade();
    });

    // invariant: a seed is its whole order, on any computer: a red names its seed and the calls that led to it.
    test.each([1, 2026, 48_271])(
        'the calls of a machine in the order seed %i draws each end as the state before them says, leave the fleet it says, and keep their lines in the journal',
        async (seed) => {
            // Given - a whole engine over an emulated system, and eighty calls on two machines
            const { engine, place } = await openedOver('linux');
            const steps = ordered(drawer(seed), names, 80);

            // When - each is asked in its turn, and the fleet is listed after it
            const [heard, meant, asked]: [string[], string[], string[]] = [[], [], []];
            for (const step of steps) {
                asked.push(step.line);
                const end = ended(await call(place, step.line));
                heard.push([end, ...(await listed(place))].join(', '));
                meant.push([step.ends, ...listing(step.after)].join(', '));
                if (heard.at(-1) !== meant.at(-1)) {
                    break;
                }
            }

            // Then - every call ended as it had to, up to the last, and the journal holds each act once, in order
            const last = heard.length;
            const path = asked.join('\n');
            expect({ last, path, said: heard.at(-1) }).toStrictEqual({
                last: steps.length,
                path,
                said: meant.at(-1),
            });
            const lines = await rows(place, 'journal.show', 'lines', [
                'call',
                'outcome',
                'failure',
            ]);
            expect(lines).toStrictEqual(steps.flatMap((step) => step.journaled));
            await engine.stdin.end();
        },
        60_000,
    );
});
