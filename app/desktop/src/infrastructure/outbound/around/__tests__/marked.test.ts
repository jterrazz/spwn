import type { PageRead } from '@spwn/core/extension/display';
import { describe, expect, test } from 'vitest';

import type { Engine, MarkedRead, Marking } from '../../../../application/gateway/engine.ts';
import { framed } from '../framed.ts';
import type { Marks } from '../marked.ts';
import { actions, apple, asking, detail, pressing, read, unknown } from './framed.fixtures.ts';

// value: the sentence of the marker as the engine refuses `machines.list` in a home that holds none.
const WHY =
    'the engine runs machines of its own, on its own tart, only in an account whose owner made the file ~/.config/spwn-next/own-machines, and this home holds none, so nothing of the hypervisor was composed';

const UNMARKED: Marking = { state: 'unmarked', why: WHY };

// value: a read of the marker that answers each ask with the next of `answers` at once, the last one again past them,
// and how many times it was asked.
function marking(...answers: readonly (Marking | undefined)[]): {
    readonly asked: () => number;
    readonly read: MarkedRead;
} {
    let count = 0;
    return {
        asked: () => count,
        read: (heard) => {
            const answer = answers[Math.min(count, answers.length - 1)];
            count += 1;
            heard(answer);
            return () => undefined;
        },
    };
}

// value: an engine that reads the marker by `marks` beside its pages.
function markedBy(engine: Engine, marks: MarkedRead): Engine & Marks {
    return { ...engine, marked: marks };
}

// value: the labels of the walk of the Guide, as a step draws it.
function walked(answer: PageRead): readonly string[] {
    const walk = answer.state === 'read' ? answer.document.blocks[0] : undefined;
    return walk?.kind === 'steps' ? walk.steps.map((one) => one.label) : [];
}

// value: the tone a step is left in behind Ready, as an engine framed draws it.
function behind(engine: Engine, label: string): unknown {
    const ready = read(engine, 'around/guide/ready');
    const walk = ready.state === 'read' ? ready.document.blocks[0] : undefined;
    return walk?.kind === 'steps' ? walk.steps.find((one) => one.label === label)?.tone : undefined;
}

// value: an engine whose pages are all refused as the tree refuses a fleet it could not list.
function unlisting(): Engine {
    return {
        ...asking().engine,
        read: (_page, _asked, heard) => {
            heard({
                marked: 'navigation.fleet-unread',
                state: 'unread',
                why: 'the machines could not be listed, so no page of a machine could be named',
            });
            return () => undefined;
        },
    };
}

const STEP = 'around/guide/machines';

describe('marked', () => {
    test('a home whose machines were refused machine.unmarked walks the Guide through the step that sets it up, before Ready', () => {
        // Given - the engine path, in a home whose machines the engine refused for want of the marker
        const engine = framed(markedBy(asking().engine, marking(UNMARKED).read), apple, unknown);

        // When - the step is read
        const answer = read(engine, STEP);
        const text = JSON.stringify(answer);

        // Then - the walk holds it before Ready; it sets this Mac up by the engine's own setup call, naming the file
        expect(walked(answer)).toStrictEqual([
            'Open at login',
            'Notifications',
            'Local Network',
            'This Mac',
            "This Mac's name",
            'Machines on This Mac',
            'Ready',
        ]);
        expect([
            text.includes(
                '"call":"setup.init","kind":"call","label":"Set up this Mac","weight":"primary"',
            ),
            text.includes('"field":{"argument":"name","label":"The name of this Mac","text":""}'),
            String(detail(answer)).includes('~/.config/spwn-next/own-machines'),
            text.includes('Step 6 of 7'),
        ]).toStrictEqual([true, true, true, true]);
    });

    test('once set up, the step says so and goes on, the marker read again, and the name it kept held', async () => {
        // Given - the step drawn in a home with no marker, an engine that keeps the name, and a marker made by it
        const marked = marking(UNMARKED, { state: 'marked' });
        const engine = framed(markedBy(asking().engine, marked.read), apple, unknown);
        let answer: PageRead = { state: 'loading' };
        engine.read(STEP, {}, (heard) => {
            answer = heard;
        });

        // When - Set up this Mac is pressed with a name typed
        const outcome = await engine.act({
            ...pressing(actions(answer)[0]),
            arguments: { name: 'qaf-mini' },
        });

        // Then - done; the marker read a second time; the step done, Next first, its field the name kept
        expect([outcome.state, marked.asked()]).toStrictEqual(['done', 2]);
        expect([
            String(detail(answer)).startsWith('Set up: Spwn runs machines of its own'),
            actions(answer)[0],
            JSON.stringify(answer).includes('"text":"qaf-mini"'),
        ]).toStrictEqual([true, expect.objectContaining({ kind: 'open', label: 'Next' }), true]);
        expect(behind(engine, 'Machines on This Mac')).toBe('ok');
    });

    test('a refused setup leaves the step as it was, and reads the marker no more', async () => {
        // Given - the step drawn in a home with no marker, an engine that refuses the name
        const marked = marking(UNMARKED);
        const engine = framed(
            {
                ...asking().engine,
                act: async () => await Promise.resolve({ state: 'refused', why: 'Not a name' }),
                marked: marked.read,
            },
            apple,
            unknown,
        );
        let answer: PageRead = { state: 'loading' };
        engine.read(STEP, {}, (heard) => {
            answer = heard;
        });

        // When - Set up this Mac is pressed
        await engine.act({ ...pressing(actions(answer)[0]), arguments: { name: 'Qaf Mini' } });

        // Then - still the step to press, the marker read once
        expect([actions(answer)[0]?.label, marked.asked()]).toStrictEqual(['Set up this Mac', 1]);
    });

    test.each([
        ['the marker held', { state: 'marked' } as const],
        ['nothing read', undefined],
    ])(
        'a home %s walks the Guide with no setup step: its page is none of the Guide',
        (_case, said) => {
            // Given - the engine path, the marker read as the case says
            const pages = asking();
            const engine = framed(markedBy(pages.engine, marking(said).read), apple, unknown);

            // When - the Guide and the step are read
            const walk = walked(read(engine, 'around/guide/ready'));
            read(engine, STEP);

            // Then - six steps, and the step's page goes to the engine, as any page the Guide has not
            expect([walk.length, walk.includes('Machines on This Mac'), pages.asked]).toStrictEqual(
                [6, false, [STEP]],
            );
        },
    );

    test('a page refused because the fleet could not be listed is said refused machine.unmarked, in its sentence, while the marker is not there', () => {
        // Given - an engine whose pages are refused as an unlisted fleet's, one with no marker and one with it
        const unmarked = framed(markedBy(unlisting(), marking(UNMARKED).read), apple, unknown);
        const marked = framed(
            markedBy(unlisting(), marking({ state: 'marked' }).read),
            apple,
            unknown,
        );

        // When - the Overview is read on each
        const said = [read(unmarked, 'machine/overview'), read(marked, 'machine/overview')];

        // Then - the code and sentence of the marker where it is missing; the engine's own refusal where it is there
        expect(said).toStrictEqual([
            { marked: 'machine.unmarked', state: 'unread', why: WHY },
            {
                marked: 'navigation.fleet-unread',
                state: 'unread',
                why: 'the machines could not be listed, so no page of a machine could be named',
            },
        ]);
    });
});
