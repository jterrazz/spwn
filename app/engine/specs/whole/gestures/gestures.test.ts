import { readFileSync } from 'node:fs';

const next = new URL('../../../../desktop/native/src/next.rs', import.meta.url);
const recording = new URL('../../../../desktop/specs/pages/engine.json', import.meta.url);

// value: a value's field at a path of names, or undefined where a step of it is no object.
function at(value: unknown, ...path: readonly string[]): unknown {
    let held = value;
    for (const name of path) {
        if (typeof held !== 'object' || held === null) {
            return undefined;
        }
        held = Reflect.get(held, name);
    }
    return held;
}

// value: names in the order of their letters.
function sorted(names: readonly unknown[]): unknown[] {
    return names.toSorted((one, other) => String(one).localeCompare(String(other)));
}

// value: the calls the actions of one recorded answer make.
function actionsOf(asked: unknown): unknown[] {
    const actions = at(asked, 'told', 'answer', 'document', 'actions');
    return Array.isArray(actions) ? actions.map((action) => at(action, 'call')) : [];
}

describe('gestures', () => {
    // invariant: the process lets through, by hand, exactly the gestures a machine's place offers in any state, since
    // invariant: the place is no page of a part and declares no act: a gesture added to the place and not to `LIFE`
    // invariant: would be refused by the process, and one in `LIFE` that no place offers would let a call through that
    // invariant: no button makes. The places are read from the recording, which the engine answers word for word: `dev`
    // invariant: running, `lab` stopped.
    test('testTheProcessLetsThroughTheGesturesOfAMachinesPlace: LIFE lets through exactly what the place of a machine offers', () => {
        // Given - the line of next.rs that names the gestures, and the places of dev and lab as the recording holds them
        const line = /^pub const LIFE: \[&str; \d+\] = \[(?<names>.*)\];$/mu.exec(
            readFileSync(next, 'utf8'),
        );
        const life = Array.from(
            line?.groups?.names?.matchAll(/"(?<name>[^"]+)"/gu) ?? [],
            (found) => found.groups?.name ?? '',
        );
        const recorded: unknown = JSON.parse(readFileSync(recording, 'utf8'));
        const places = (Array.isArray(recorded) ? recorded : []).filter(
            (asked: unknown) =>
                at(asked, 'call') === 'pages.read' &&
                ['machine/dev', 'machine/lab'].includes(String(at(asked, 'input', 'page'))),
        );
        const offered = [...new Set(places.flatMap((asked: unknown) => actionsOf(asked)))];

        // Then - next.rs names LIFE, the recording holds both places, and the two lists are one
        expect([
            line === null,
            sorted(places.map((asked: unknown) => at(asked, 'input', 'page'))),
            sorted(life),
        ]).toStrictEqual([false, ['machine/dev', 'machine/lab'], sorted(offered)]);
    });
});
