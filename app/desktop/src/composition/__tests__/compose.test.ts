import { describe, expect, test } from 'vitest';

import type { Engine, EngineLine } from '../../application/gateway/engine.ts';
import type { Shell } from '../../application/gateway/shell.ts';
import { working } from '../../application/gateway/work.ts';
import { compose, failed, questionsOf } from '../compose.ts';
import { chosen, launched, unplacedIn } from '../launch.ts';
import { questions } from '../questions.generated.ts';

const work = working(failed);

type Followed = {
    readonly drawn: () => number;
    readonly said: () => string[];
};

function saying(...lines: EngineLine[]): Engine {
    return {
        act: async () => {
            await Promise.resolve();
            throw new Error('no call is made');
        },
        follow: (heard) => {
            for (const line of lines) {
                heard(line);
            }
            return () => undefined;
        },
        list: () => () => undefined,
        navigate: () => () => undefined,
        plan: async () => await Promise.resolve({ state: 'refused', why: 'no plan is read' }),
        read: () => () => undefined,
    };
}

function followed(engine: Engine, app?: string): Followed {
    let drawn = 0;
    const said: string[] = [];
    const shell: Shell = {
        ...(app === undefined ? {} : { app }),
        allow: () => undefined,
        drawn: () => {
            drawn += 1;
        },
        keep: () => undefined,
        kept: () => undefined,
        system: 'macos',
    };
    compose(shell, work, engine).follow((sentence) => {
        said.push(sentence);
    })();
    return { drawn: () => drawn, said: () => said };
}

describe('compose', () => {
    test('says the engine runs, with the version the engine gave, and tells the shell at each sentence', () => {
        // Given - an engine that connects, then runs
        const engine = saying({ state: 'connecting' }, { state: 'running', version: 'dev' });

        // When - the desktop follows it
        const desktop = followed(engine);

        // Then - its line ends on the engine's state and version, and the shell was told of each sentence
        expect(desktop.said().at(-1)).toBe('Engine running · dev');
        expect(desktop.drawn()).toBe(desktop.said().length);
    });

    test('says the engine is stopped when the engine says so', () => {
        // Given - an engine that says it is stopped, in the window of the app the process names Spwn Next
        const desktop = followed(saying({ state: 'stopped' }), 'Spwn Next');

        // Then - it says stopped, and that reopening the app the process names starts it again, naming no other app
        expect(desktop.said().at(-1)).toBe(
            'Engine stopped. Quit and reopen Spwn Next to start it.',
        );
    });

    test("says the app by the name its process gives, and the product's where no process names it", () => {
        // Given - one engine that answers and judges nothing yet, then one with no engine installed, in each window
        const lines: EngineLine[] = [{ state: 'judging' }, { at: undefined, state: 'absent' }];

        // When - the window of each channel's app, and one no process names, follow them
        const said = [
            followed(saying(...lines), 'Spwn Next'),
            followed(saying(...lines), 'Spwn'),
            followed(saying(...lines)),
        ].map((desktop) => desktop.said());

        // Then - each says the name it was given, and the product's word when none was
        expect(said).toStrictEqual([
            [
                'The engine answers. Spwn Next shows nothing until the engine says whether it can be read.',
                'No engine is installed on this Mac. Open Spwn Next to install it.',
            ],
            [
                'The engine answers. Spwn shows nothing until the engine says whether it can be read.',
                'No engine is installed on this Mac. Open Spwn to install it.',
            ],
            [
                'The engine answers. Spwn shows nothing until the engine says whether it can be read.',
                'No engine is installed on this Mac. Open Spwn to install it.',
            ],
        ]);
    });

    // invariant: the question a call asks before it runs reaches the window in the name of the app the window is drawn
    // invariant: in: the release's Spwn says each as its declaration writes it, next's Spwn Next names itself (plan
    // invariant: amendment 191).
    test.each(['Spwn', 'Spwn Next'])(
        '%s: the questions the calls ask name the app the window is drawn in',
        (app) => {
            // Given - the questions as the window of the channel's app is handed them
            const asked = questionsOf(app);

            // When - every question the declarations write is asked
            const said = JSON.stringify(Object.keys(questions).map(asked));

            // Then - quitting and uninstalling name the app, and no question names the product's word apart from it
            expect({
                quit: asked('engine.quit')?.title,
                uninstall: asked('engine.uninstall')?.title,
                unnamed: app === 'Spwn' ? false : /\bSpwn\b(?! Next)/v.test(said),
                unknown: asked('no.such-call'),
            }).toStrictEqual({
                quit: `Quit ${app}?`,
                uninstall: `Uninstall ${app}?`,
                unnamed: false,
                unknown: undefined,
            });
        },
    );

    // invariant: a release says what the engine it starts did in the name of the app its shell names (plan amendment
    // invariant: 191).
    test.each(['Spwn', 'Spwn Next'])(
        '%s: a release says the name its engine kept in the name of the app its shell names',
        async (app) => {
            // Given - the shell of the channel's app, and a release whose engine keeps the name it is asked to save
            const shell: Shell = {
                allow: () => undefined,
                app,
                drawn: () => undefined,
                keep: () => undefined,
                kept: () => undefined,
                system: 'macos',
            };
            const engine = chosen(launched('release', []), undefined, {
                shell,
                transport: (_call, _input, heard) => {
                    queueMicrotask(() => {
                        heard({
                            kind: 'line',
                            line: JSON.stringify({ answer: { name: 'qaf-mini' } }),
                        });
                    });
                    return () => undefined;
                },
                work,
            });

            // When - the Guide saves the name of this Mac
            const saved = await engine.act({
                arguments: { name: 'qaf-mini' },
                call: 'setup.init',
                confirmed: { kind: 'none' },
            });

            // Then - the window says the name kept, in the app's name
            expect(saved).toStrictEqual({
                says: `This Mac is named qaf-mini in ${app}.`,
                state: 'done',
            });
        },
    );

    // invariant: a release says what the engine it starts did in the name of the app its shell names, through the
    // invariant: engine's act and never beside it: setting this Mac up names Spwn Next on next (NEXT-NAMES read
    // invariant: finding 2).
    test.each(['Spwn', 'Spwn Next'])(
        '%s: a release says the setup its engine made in the name of the app its shell names',
        async (app) => {
            // Given - the shell of the channel's app, and a release whose engine answers the setup
            const shell: Shell = {
                allow: () => undefined,
                app,
                drawn: () => undefined,
                keep: () => undefined,
                kept: () => undefined,
                system: 'macos',
            };
            const engine = chosen(launched('release', []), undefined, {
                shell,
                transport: (_call, _input, heard) => {
                    queueMicrotask(() => {
                        heard({ kind: 'line', line: JSON.stringify({ answer: {} }) });
                    });
                    return () => undefined;
                },
                work,
            });

            // When - Set up this Mac is pressed
            const setUp = await engine.act({
                arguments: {},
                call: 'setup.own',
                confirmed: { kind: 'yes' },
            });

            // Then - the window says the setup in the app's name
            expect(setUp).toStrictEqual({
                says: `Set up: ${app} runs machines of its own in this account.`,
                state: 'done',
            });
        },
    );

    test('says no engine answers, and where, when none is there', () => {
        // Given - no engine answering at the place the desktop asks
        const desktop = followed(saying({ at: '/Users/you/engine.sock', state: 'absent' }));

        // Then - it says where nobody answered
        expect(desktop.said().at(-1)).toBe(
            'No engine answers at /Users/you/engine.sock. Quit and reopen Spwn to start it.',
        );
    });

    test('says why the app started no engine, when its process says so, in place of reopening it', () => {
        // Given - an app whose bundle lies under a folder others can write, followed through the launch's engine
        const unplaced =
            'Spwn Next starts its engine only from a folder others cannot write: move it to /Applications.';
        const engine = unplacedIn(
            saying({ at: '/Users/you/engine.sock', state: 'absent' }, { state: 'running' }),
            unplaced,
        );

        // When - the desktop follows it
        const desktop = followed(engine);

        // Then - nobody answers, and the line says what to do, never to reopen the app; a line that runs is left as it is
        expect(desktop.said()).toStrictEqual([
            `No engine answers at /Users/you/engine.sock. ${unplaced}`,
            'Engine running',
        ]);
        expect(unplacedIn(engine, undefined)).toBe(engine);
    });

    test('says the verdict of an engine that judges the desktop does not fit, in the engine words', () => {
        // Given - an engine that answers and judges it cannot be read
        const said =
            'The engine answers, and speaks an older revision of its state than revision 2: update Spwn.';
        const desktop = followed(saying({ state: 'judging' }, { said, state: 'incompatible' }));

        // Then - the verdict is the engine's, and the running line was never said
        expect(desktop.said().at(-1)).toBe(said);
        expect(desktop.said()).not.toContain('Engine running · dev');
    });

    test('says the engine answers and shows nothing while the engine gives no verdict', () => {
        // Given - an engine that answers and gives no verdict
        const desktop = followed(saying({ state: 'judging' }));

        // Then - it says the engine answers, never that it is looked for
        expect(desktop.said().at(-1)).toBe(
            'The engine answers. Spwn shows nothing until the engine says whether it can be read.',
        );
        expect(desktop.said()).not.toContain('Looking for the engine.');
    });

    test('says the refusal of an engine that refuses the hello', () => {
        // Given - an engine that answers and refuses the hello in its own words
        const desktop = followed(
            saying({ said: 'this engine speaks another api', state: 'unread' }),
        );

        // Then - the refusal is said as the engine gave it
        expect(desktop.said().at(-1)).toBe(
            'The engine answers, and its state could not be read: this engine speaks another api',
        );
    });

    test('opens nothing where there is no page', () => {
        // Given - the desktop composed outside a page, as a proof loads it
        let drawn = 0;
        const shell: Shell = {
            allow: () => undefined,
            drawn: () => {
                drawn += 1;
            },
            keep: () => undefined,
            kept: () => undefined,
            system: 'macos',
        };

        // When - it is opened with no page, then closed
        const close = compose(shell, work).open(undefined);
        close();

        // Then - no engine was reached, so nothing was ever drawn
        expect(drawn).toBe(0);
    });
});
