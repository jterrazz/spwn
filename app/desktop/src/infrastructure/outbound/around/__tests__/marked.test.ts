import type { Action, Navigation, PageRead } from '@spwn/core/extension/display';
import { describe, expect, test } from 'vitest';

import type { Engine, Space } from '../../../../application/gateway/engine.ts';
import { framed } from '../framed.ts';
import { actions, apple, asking, detail, read, unknown } from './framed.fixtures.ts';

// value: the button the engine hands where the machines could not be listed for want of the owner's marker.
const REMEDY: Action = {
    asks: { kind: 'yes' },
    call: 'setup.own',
    kind: 'call',
    label: 'Set up this Mac',
    weight: 'primary',
};

// value: the tree as the engine answers it: its group of the machines unread with the remedy given, read with none,
// or listing the machines.
function tree(remedy?: Action): Navigation<Space> {
    return {
        agent: [],
        machine: [
            {
                entries: [],
                title: 'Machines',
                unread: { ...(remedy === undefined ? {} : { remedy }), why: 'not listed' },
            },
        ],
        os: [],
    };
}

const LISTED: Navigation<Space> = {
    agent: [],
    machine: [
        {
            entries: [{ label: 'dev', mark: 'blue', nested: true, page: 'machine/dev' }],
            title: 'Machines',
        },
    ],
    os: [],
};

// value: an engine whose tree is told by the proof, and the way it tells the next one.
function treed(): { readonly engine: Engine; readonly tell: (said: Navigation<Space>) => void } {
    const heard: ((said: Navigation<Space>) => void)[] = [];
    return {
        engine: {
            ...asking().engine,
            navigate: (told) => {
                heard.push(told);
                return () => undefined;
            },
        },
        tell: (said) => {
            for (const one of heard) {
                one(said);
            }
        },
    };
}

// value: the labels of the walk of the Guide, as a step draws it.
function walked(answer: PageRead): readonly string[] {
    const walk = answer.state === 'read' ? answer.document.blocks[0] : undefined;
    return walk?.kind === 'steps' ? walk.steps.map((one) => one.label) : [];
}

// value: the tone a step is left in behind Ready.
function behind(engine: Engine, label: string): unknown {
    const ready = read(engine, 'around/guide/ready');
    const walk = ready.state === 'read' ? ready.document.blocks[0] : undefined;
    return walk?.kind === 'steps' ? walk.steps.find((one) => one.label === label)?.tone : undefined;
}

const STEP = 'around/guide/machines';

// value: the window framed over an engine whose tree the proof tells, its tree watched as the window watches it.
function framing(): { readonly engine: Engine; readonly tell: (said: Navigation<Space>) => void } {
    const told = treed();
    const engine = framed(told.engine, { app: 'Spwn', mac: apple }, unknown);
    engine.navigate(() => undefined);
    return { engine, tell: told.tell };
}

describe('marked', () => {
    test('a tree whose machines group carries the remedy setup.own walks the Guide through its step, its button the one handed (QA-FIX-8 ruling)', () => {
        // Given - the window over an engine whose tree carries the remedy
        const { engine, tell } = framing();
        tell(tree(REMEDY));

        // When - the step is read
        const answer = read(engine, STEP);

        // Then - the step before Ready, its first button the engine's as handed, and its sentences the call's effect
        expect(walked(answer)).toStrictEqual([
            'Open at login',
            'Notifications',
            'Local Network',
            'This Mac',
            "This Mac's name",
            'Machines on This Mac',
            'Ready',
        ]);
        expect(actions(answer)[0]).toStrictEqual(REMEDY);
        expect([
            String(detail(answer)).includes('own-machines in the folder of its settings'),
            String(detail(answer)).includes('spwn init'),
            String(detail(answer)).includes('names this Mac'),
            JSON.stringify(answer).includes('"field"'),
            JSON.stringify(answer).includes('Step 6 of 7'),
        ]).toStrictEqual([true, false, false, false, true]);
    });

    test('once the tree is read with no remedy after having carried one, the step says it is made and goes on (QA-FIX-8 ruling)', () => {
        // Given - the window over an engine whose tree carried the remedy, and the step drawn
        const { engine, tell } = framing();
        tell(tree(REMEDY));
        let answer: PageRead = { state: 'loading' };
        engine.read(STEP, {}, (heard) => {
            answer = heard;
        });

        // When - the tree is read listing the machines
        tell(LISTED);

        // Then - the open step drawn again as made, Next first; Ready says it done
        expect([
            String(detail(answer)).startsWith('Set up: Spwn runs machines of its own'),
            actions(answer)[0],
        ]).toStrictEqual([true, expect.objectContaining({ kind: 'open', label: 'Next' })]);
        expect(behind(engine, 'Machines on This Mac')).toBe('ok');
    });

    test.each([
        ['marked from the first', LISTED],
        ['refused with no remedy', tree()],
        [
            'refused with a remedy of another call',
            tree({ ...REMEDY, call: 'machines.list', label: 'List' }),
        ],
    ])('a home %s walks the Guide with no setup step (QA-FIX-8 ruling)', (_case, said) => {
        // Given - the window over an engine whose tree says the case
        const { engine, tell } = framing();
        tell(said);

        // When - the Guide is read
        const walk = walked(read(engine, 'around/guide/ready'));

        // Then - six steps, none of them the setup step
        expect([walk.length, walk.includes('Machines on This Mac')]).toStrictEqual([6, false]);
    });

    test('a page the engine refused with a remedy is handed to the face as the engine said it (QA-FIX-8 ruling)', () => {
        // Given - an engine whose pages are refused with the remedy
        const refused: PageRead = {
            marked: 'navigation.fleet-unread',
            remedy: REMEDY,
            state: 'unread',
            why: 'the machines could not be listed, so no page of a machine could be named',
        };
        const engine = framed(
            {
                ...asking().engine,
                read: (_page, _asked, heard) => {
                    heard(refused);
                    return () => undefined;
                },
            },
            { app: 'Spwn', mac: apple },
            unknown,
        );

        // When - the Overview is read
        const said = read(engine, 'machine/overview');

        // Then - the engine's read, its remedy kept
        expect(said).toStrictEqual(refused);
    });
});
