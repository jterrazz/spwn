import { readFileSync } from 'node:fs';

const next = new URL('../../../../desktop/native/src/next.rs', import.meta.url);
const recording = new URL('../../../../desktop/specs/pages/engine.json', import.meta.url);

type Recorded = {
    readonly call?: string;
    readonly input?: { readonly page?: string };
    readonly told?: {
        readonly answer?: { readonly document?: { readonly actions?: readonly { readonly call?: string }[] } };
    };
};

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
        const life = Array.from(line?.groups?.names?.matchAll(/"([^"]+)"/gu) ?? [], ([, name]) => name ?? '');
        const recorded = JSON.parse(readFileSync(recording, 'utf8')) as readonly Recorded[];
        const places = recorded.filter(
            (asked) =>
                asked.call === 'pages.read' &&
                ['machine/dev', 'machine/lab'].includes(asked.input?.page ?? ''),
        );
        const offered = [
            ...new Set(
                places.flatMap((asked) =>
                    (asked.told?.answer?.document?.actions ?? []).map((action) => action.call ?? ''),
                ),
            ),
        ];

        // Then - next.rs names LIFE, the recording holds both places, and the two lists are one
        expect([
            line === null,
            places.map((asked) => asked.input?.page).toSorted(),
            life.toSorted(),
        ]).toStrictEqual([false, ['machine/dev', 'machine/lab'], offered.toSorted()]);
    });
});
