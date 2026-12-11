import type { Outcome, PageRead } from '@spwn/core/extension/display';
import { describe, expect, test } from 'vitest';

import type { Reached } from '../../../../application/gateway/shell.ts';
import { framed } from '../framed.ts';
import { guided } from '../guide.ts';
import {
    actions,
    apple,
    askedOf,
    asking,
    badge,
    detail,
    NONE,
    permitting,
    pressing,
    read,
    readSettled,
    TRY,
    unknown,
} from './framed.fixtures.ts';
import type { Permitting } from './framed.fixtures.ts';

const NETWORK = 'around/guide/local-network';

// value: a page not read, for a drawing a proof did not hear.
const NONE_READ: PageRead = { state: 'loading' };

// value: what the field of a step holds, none on a page that draws no step.
function field(answer: PageRead | undefined): unknown {
    const walk = answer?.state === 'read' ? answer.document.blocks[0] : undefined;
    return walk?.kind === 'steps' ? walk.on.field?.text : undefined;
}

// value: the tone the walk of Ready draws the name step behind in, as an engine framed draws it.
function behind(engine: ReturnType<typeof framed>): unknown {
    const ready = read(engine, 'around/guide/ready');
    const walk = ready.state === 'read' ? ready.document.blocks[0] : undefined;
    return walk?.kind === 'steps'
        ? walk.steps.find((one) => one.label === "This Mac's name")?.tone
        : undefined;
}

// value: the step Local Network, open while its Ask is pressed and the try answers `tried`; the outcome of the press.
async function triedOnce(tried: Reached): Promise<{
    readonly answer: PageRead;
    readonly outcome: Outcome;
    readonly shell: Permitting;
}> {
    const shell = permitting(NONE, [tried]);
    const engine = framed(asking().engine, { app: 'Spwn', mac: apple }, unknown, shell.permitted);
    let answer: PageRead = { state: 'loading' };
    engine.read(NETWORK, {}, (heard) => {
        answer = heard;
    });
    await Promise.resolve();
    const outcome = await engine.act(TRY);
    await Promise.resolve();
    return { answer, outcome, shell };
}

describe('guide', () => {
    // invariant: the Guide of the engine path names the app the window is drawn in, by the name its channel's build gives
    // it, in its title, its steps, its last button and what its own presses answer: the release's Spwn says each sentence
    // as written, next's Spwn Next names itself and never the product's word alone (plan amendment 191).
    test.each(['Spwn', 'Spwn Next'])(
        '%s: the Guide and the answers of its own presses name the app the window is drawn in',
        async (app) => {
            // Given - the engine path of the channel's app, where Local Network's try reached a machine
            const shell = permitting(NONE, ['allowed']);
            const engine = framed(asking().engine, { app, mac: apple }, unknown, shell.permitted);

            // When - its first step and Ready are read, and Local Network's Ask is pressed
            const login = JSON.stringify(read(engine, 'around/guide'));
            const ready = JSON.stringify(read(engine, 'around/guide/ready'));
            const outcome = await engine.act(TRY);

            // Then - each names the app, and no sentence of the Guide names the product's word apart from it
            const alone = /\bSpwn\b(?! Next)/v;
            expect({
                login: [
                    login.includes(`"title":"Welcome to ${app}"`),
                    login.includes(`${app} opens when you log in, in the menu bar.`),
                    login.includes(`Nothing here is forced: skip any step and ${app} still runs.`),
                ],
                ready: ready.includes(`"label":"Open ${app}"`),
                tried: outcome,
                unnamed: app === 'Spwn' ? false : alone.test(login) || alone.test(ready),
            }).toStrictEqual({
                login: [true, true, true],
                ready: true,
                tried: {
                    says: `Local Network is allowed: ${app} reached a machine that runs on this Mac.`,
                    state: 'done',
                },
                unnamed: false,
            });
        },
    );

    // invariant: the saved line of the name step names the app in the window's words and the Mac as the owner typed it:
    // invariant: a Mac named Spwn on Spwn Next stays Spwn (NEXT-NAMES read finding 4).
    test.each(['Spwn', 'Spwn Next'])(
        '%s: the name step says the name the owner typed as typed, beside the name of the app',
        (app) => {
            // Given - the name step of the channel's app, once this Mac was named with the product's word
            const step = guided('around/guide/name', {
                app,
                mac: undefined,
                named: 'Spwn',
                permissions: 'unread',
            });

            // Then - the app is named by its name, and the Mac by the owner's
            const walk = step?.blocks[0];
            expect(walk?.kind === 'steps' ? walk.on.detail : undefined).toBe(
                `Saved: ${app} calls this Mac Spwn.`,
            );
        },
    );

    test('the engine path says why each Ask of the Guide is closed, and leaves the name it cannot save in no tone', () => {
        // Given - the engine path's steps that ask macOS, its name step, and Ready, behind which the name lies
        const engine = framed(asking().engine, { app: 'Spwn' }, unknown);
        const asks = ['notifications', 'local-network'].map((step) =>
            detail(read(engine, `around/guide/${step}`)),
        );
        const name = read(engine, 'around/guide/name');
        const ready = read(engine, 'around/guide/ready');
        const walk = ready.state === 'read' ? ready.document.blocks[0] : undefined;
        const named =
            walk?.kind === 'steps'
                ? walk.steps.find((step) => step.label === "This Mac's name")
                : undefined;

        // Then - each Ask's step says what it waits for, the name promises no Settings, and it is behind in no tone
        expect(asks).toStrictEqual([
            'A macOS permission. Its prompt shows once you press Ask. Asking waits until this window reads the permissions.',
            'A macOS privacy permission. Without it a machine is created and never answers. Checking waits until this window reads the permissions.',
        ]);
        expect(detail(name)).toBe('');
        expect(named).toBeDefined();
        expect(named?.tone).toBeUndefined();
    });

    test('the name step saves on the engine path: Save the name calls setup.init, open, its field empty (R9)', () => {
        // Given - the engine path
        const engine = framed(asking().engine, { app: 'Spwn' }, unknown);

        // When - the step This Mac's name is read
        const text = JSON.stringify(read(engine, 'around/guide/name'));

        // Then - Save the name calls setup.init and waits for nothing, and the field starts empty
        expect([
            text.includes('"call":"setup.init","kind":"call","label":"Save the name"'),
            text.includes('waits'),
            text.includes('"field":{"argument":"name","label":"The name of this Mac","text":""}'),
        ]).toStrictEqual([true, false, true]);
    });

    test('the name step proposes the name macOS says of this Mac, as the owner wrote it, until a name is kept (plan amendment 193 (3))', async () => {
        // Given - the engine path on a Mac macOS calls "Mac Mini", an engine that keeps the name typed
        const engine = framed(
            asking().engine,
            { app: 'Spwn', mac: { ...apple, name: 'Mac Mini' } },
            unknown,
        );
        let answer: PageRead = { state: 'loading' };
        engine.read('around/guide/name', {}, (heard) => {
            answer = heard;
        });
        const proposed = field(answer);

        // When - the owner saves another name
        await engine.act({ ...pressing(actions(answer)[0]), arguments: { name: 'Macbook' } });

        // Then - the field first holds the Mac's own name, then the name kept
        expect([proposed, field(answer)]).toStrictEqual(['Mac Mini', 'Macbook']);
    });

    // invariant: a name the engine kept is drawn on its step: done, its field holding it, Next to go on; a name the
    // engine refused draws nothing saved (QA-FINAL's R9).
    test('the name step, once the engine kept the name, says it is saved, holds it and goes on; a refused name saves nothing', async () => {
        // Given - the engine path open on the name step, an engine that keeps a name and one that refuses it
        const keeping = framed(asking().engine, { app: 'Spwn', mac: apple }, unknown);
        const refusing = framed(
            {
                ...asking().engine,
                act: async () =>
                    await Promise.resolve({ state: 'refused', why: 'Not a name: Qaf Mini' }),
            },
            { app: 'Spwn', mac: apple },
            unknown,
        );
        const drawn = [keeping, refusing].map((engine) => {
            let answer: PageRead = { state: 'loading' };
            engine.read('around/guide/name', {}, (heard) => {
                answer = heard;
            });
            return () => answer;
        });

        // When - Save the name is pressed on each, with a name typed
        const press = {
            ...pressing(actions(drawn[0]?.() ?? NONE_READ)[0]),
            arguments: { name: 'qaf-mini' },
        };
        await keeping.act(press);
        await refusing.act({ ...press, arguments: { name: 'Qaf Mini' } });
        const [kept, refused] = drawn.map((answer) => answer());

        // Then - kept: saved, in its field, Next first, and behind in the tone of a step done; refused: nothing saved
        expect([
            detail(kept ?? NONE_READ),
            field(kept),
            actions(kept ?? NONE_READ)[0],
        ]).toStrictEqual([
            'Saved: Spwn calls this Mac qaf-mini.',
            'qaf-mini',
            expect.objectContaining({ kind: 'open', label: 'Next' }),
        ]);
        expect([behind(keeping), behind(refusing)]).toStrictEqual(['ok', undefined]);
        expect([detail(refused ?? NONE_READ), field(refused)]).toStrictEqual(['', '']);
    });

    test('the step Local Network before any press offers no Ask, which could not make macOS ask, but Next and a Check (plan amendment 195 (a))', async () => {
        // Given - the permissions read, Local Network never tried
        const answer = await readSettled(
            framed(
                asking().engine,
                { app: 'Spwn', mac: apple },
                unknown,
                permitting(NONE).permitted,
            ),
            NETWORK,
        );

        // Then - not tried, the honest line, no Ask: Next first, then the check of one connection
        expect(badge(answer)).toStrictEqual({ text: 'Not tried', tone: 'plain' });
        expect(detail(answer)).toContain(
            'macOS gives Spwn no read of it. Check tries one connection and says what macOS let through.',
        );
        expect(detail(answer)).not.toContain('no button of Spwn makes it ask');
        expect([askedOf(answer), actions(answer).map((action) => action.label)]).toStrictEqual([
            'none',
            ['Next', 'Check', 'Skip'],
        ]);
        expect(JSON.stringify(answer)).not.toMatch(/Granted|Allowed/u);
    });

    test('ask on Local Network tries once through the shell, never the engine, and the step says what the try found', async () => {
        // Given - a try the process answers allowed
        const { answer, outcome, shell } = await triedOnce('allowed');

        // Then - one try; the step is done, with Next and no Ask; the press says so
        expect(shell.tried()).toBe(1);
        expect(badge(answer)).toStrictEqual({ text: 'Allowed', tone: 'ok' });
        expect(actions(answer)[0]).toMatchObject({ kind: 'open', label: 'Next' });
        expect(outcome).toStrictEqual({
            says: 'Local Network is allowed: Spwn reached a machine that runs on this Mac.',
            state: 'done',
        });
    });

    test('a try macOS dropped says Not allowed, with a button to the pane of System Settings and one to try again', async () => {
        // Given - a try the process answers dropped
        const { answer, outcome } = await triedOnce('dropped');

        // Then - not allowed, the way to grant it, the pane's button first; the press is refused in the same words
        expect(badge(answer)).toStrictEqual({ text: 'Not allowed', tone: 'bad' });
        expect(detail(answer)).toContain(
            'Not allowed: open System Settings → Privacy & Security → Local Network',
        );
        expect(actions(answer).map((action) => action.label)).toStrictEqual([
            'Open System Settings',
            'Try again',
            'Skip',
        ]);
        expect(outcome).toStrictEqual({
            state: 'refused',
            why: 'Not allowed: open System Settings → Privacy & Security → Local Network.',
        });
    });

    test('the button of a dropped Local Network opens its pane through the shell, and tries nothing again', async () => {
        // Given - the step after a try macOS dropped
        const { answer, shell } = await triedOnce('dropped');
        const engine = framed(
            asking().engine,
            { app: 'Spwn', mac: apple },
            unknown,
            shell.permitted,
        );

        // When - its first button is pressed
        const opened = await engine.act(pressing(actions(answer)[0]));

        // Then - the shell opened the pane once, and the one try stays the only one
        expect([shell.opened(), shell.tried()]).toStrictEqual([1, 1]);
        expect(opened).toStrictEqual({
            says: 'System Settings opens on Privacy & Security → Local Network',
            state: 'done',
        });
    });

    test('with no machine running the step claims no time macOS asks, offers Next and Check again, and raises no refusal (plan amendment 195 (a))', async () => {
        // Given - a try the process answers with no machine running, so with no connection made
        const { answer, outcome } = await triedOnce('no-machine');

        // Then - not tried yet, never allowed, no Ask, and the press said as it is, never refused
        expect(badge(answer)).toStrictEqual({ text: 'Not tried yet', tone: 'plain' });
        expect(detail(answer)).toContain(
            'Not checked: no machine runs on this Mac to try a connection to.',
        );
        expect([
            /Granted|Allowed|first time a machine starts/u.test(JSON.stringify(answer)),
            askedOf(answer),
            actions(answer).map((action) => action.label),
            outcome,
        ]).toStrictEqual([
            false,
            'none',
            ['Next', 'Check again', 'Skip'],
            {
                says: 'Not checked: no machine runs on this Mac to try a connection to.',
                state: 'done',
            },
        ]);
    });

    test('a check that answered unread claims nothing, says why, and offers Check again, never an Ask', async () => {
        // Given - a try the process answers in no word it knows
        const { answer, outcome } = await triedOnce('unread');

        // Then - neither allowed nor not, why, Check again, the press refused
        expect(badge(answer)).toStrictEqual({ text: 'Not read', tone: 'plain' });
        expect(detail(answer)).toContain('The check answered nothing Spwn can read');
        expect([askedOf(answer), actions(answer).map((action) => action.label)]).toStrictEqual([
            'none',
            ['Check again', 'Skip'],
        ]);
        expect(outcome).toMatchObject({ state: 'refused' });
    });
});
