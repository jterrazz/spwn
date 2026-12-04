import { component } from '@jterrazz/test';
import type { Asked, Navigation, PageRead } from '@spwn/core/extension/display';
import { createElement } from 'react';
import type { ReactElement } from 'react';
import { describe, expect, test } from 'vitest';

import type { Call, Engine, EngineLine, Space } from '../../../../application/gateway/engine.ts';
import type { Shell } from '../../../../application/gateway/shell.ts';
import { working } from '../../../../application/gateway/work.ts';
import {
    AROUND,
    opened,
    restored,
    START,
    switched,
} from '../../../../application/navigation/state.ts';
import { desk } from '../desk.ts';
import { Desktop } from '../desktop.tsx';
import { keyed } from '../moves.ts';

// value: the work the proofs begin in: a work that fails fails the proof that began it.
const work = working((error) => {
    throw error;
});

// value: a work of one proof alone, so what another proof left pending is never awaited by it.
function fresh(): typeof work {
    return working((error) => {
        throw error;
    });
}

const NAVIGATION: Navigation<Space> = {
    agent: [
        {
            entries: [{ label: 'Overview', mark: 'grid', nested: false, page: 'agent/overview' }],
        },
    ],
    machine: [
        {
            entries: [{ label: 'Overview', mark: 'grid', nested: false, page: 'machine/overview' }],
        },
    ],
    os: [],
};

type Spoken = {
    readonly answer: () => Promise<void>;
    readonly asks: Asked[];
    readonly calls: Call[];
    readonly engine: Engine;
    readonly following: () => number;
    readonly line: (line: EngineLine) => void;
    readonly navigation: (navigation: Navigation<Space>) => void;
    readonly page: (page: string, read: PageRead) => void;
    readonly reading: () => string[];
};

const DOCUMENT: PageRead = {
    document: { blocks: [{ kind: 'tiles', tiles: [] }], says: 'Everything is fine.' },
    kept: false,
    state: 'read',
};

function spoken(): Spoken {
    const lines = new Set<(line: EngineLine) => void>();
    const navigations = new Set<(navigation: Navigation<Space>) => void>();
    const pages = new Map<string, (read: PageRead) => void>();
    const asks: Asked[] = [];
    const calls: Call[] = [];
    const { promise: answer, resolve: answered } = Promise.withResolvers<undefined>();
    return {
        answer: async () => {
            answered(undefined);
            await new Promise<void>((resolve) => {
                setTimeout(resolve, 0);
            });
        },
        asks,
        calls,
        page: (page, read) => {
            pages.get(page)?.(read);
        },
        reading: () => [...pages.keys()],
        engine: {
            list: (heard) => {
                heard([]);
                return () => undefined;
            },
            read: (page, asked, heard) => {
                heard({ state: page === 'machine/overview' ? 'loading' : 'absent' });
                asks.push(asked);
                pages.set(page, heard);
                return () => {
                    pages.delete(page);
                };
            },
            follow: (heard) => {
                lines.add(heard);
                return () => {
                    lines.delete(heard);
                };
            },
            act: async (call) => {
                calls.push(call);
                await answer;
                return call.call === 'machines.delete'
                    ? { state: 'refused', why: `refused ${call.target ?? ''}` }
                    : { says: `made ${call.call}`, state: 'done' };
            },
            navigate: (heard) => {
                navigations.add(heard);
                return () => {
                    navigations.delete(heard);
                };
            },
        },
        following: () => lines.size + navigations.size + pages.size,
        line: (line) => {
            for (const heard of lines) {
                heard(line);
            }
        },
        navigation: (navigation) => {
            for (const heard of navigations) {
                heard(navigation);
            }
        },
    };
}

function shelled(): { readonly kept: string[]; readonly shell: Shell } {
    const kept: string[] = [];
    return {
        kept,
        shell: {
            allow: () => undefined,
            drawn: () => undefined,
            keep: (next) => {
                kept.push(next);
            },
            kept: () => kept.at(-1),
            system: 'macos',
        },
    };
}

async function rendered(drawn: ReactElement): Promise<string> {
    const result = await component.render(drawn);
    return result.html.text;
}

describe('desktop', () => {
    test('starts where the shell kept it, and hands the shell what to keep at each move', async () => {
        // Given - a desk over a shell that kept nothing
        const { kept, shell } = shelled();
        const held = desk(spoken().engine, shell, work);

        // When - Agent is switched to, then a move goes nowhere
        held.act((state) => switched(state, 'agent'));
        held.act((state) => state);

        // Then - the desk is on Agent, the shell kept one text, and that text restores the same place
        expect(held.held().state.space).toBe('agent');
        expect(kept).toHaveLength(1);
        expect(restored(kept[0]).page).toBe('agent/overview');
    });

    test('tells who watches at each line and each move, and nobody for a move that goes nowhere', async () => {
        // Given - a watched desk
        const said = spoken();
        const held = desk(said.engine, shelled().shell, work);
        let told = 0;
        held.watch(() => {
            told += 1;
        });

        // When - the engine says a line and its navigation, a page is opened, then nothing moves
        said.line({ state: 'stopped' });
        said.navigation(NAVIGATION);
        held.act((state) => opened(state, 'agent/overview'));
        held.act((state) => state);

        // Then - it was told three times, and holds the line and the tree of Machine it heard
        expect(told).toBe(3);
        expect(held.held().line).toStrictEqual({ state: 'stopped' });
        expect(held.held().navigation.machine).toBe(NAVIGATION.machine);
    });

    test('stops following the engine when it is closed', async () => {
        // Given - a desk that follows the line and the navigation of its engine, and reads its open page
        const said = spoken();
        const held = desk(said.engine, shelled().shell, work);
        const before = said.following();

        // When - it is closed
        held.close();

        // Then - the engine is followed and read by nobody
        expect(before).toBe(3);
        expect(said.following()).toBe(0);
    });

    test('reads the open page and no other, and holds what the engine answers for it', async () => {
        // Given - a watched desk on the first page, which the engine has not read yet
        const said = spoken();
        const held = desk(said.engine, shelled().shell, work);
        let told = 0;
        held.watch(() => {
            told += 1;
        });
        const first = held.held().read;

        // When - the engine answers the page
        said.page('machine/overview', DOCUMENT);

        // Then - the page was loading, its document is held, and who watches was told once
        expect(first).toStrictEqual({ state: 'loading' });
        expect(said.reading()).toStrictEqual(['machine/overview']);
        expect(held.held().read).toBe(DOCUMENT);
        expect(told).toBe(1);
    });

    test('a page that is left is read no more, and the next one is held as the engine first answers it', async () => {
        // Given - a desk whose first page was read
        const said = spoken();
        const held = desk(said.engine, shelled().shell, work);
        said.page('machine/overview', DOCUMENT);

        // When - a page the engine gives no document for is opened
        held.act((state) => opened(state, 'machine/activity'));

        // Then - that page alone is read, and it is held absent in the same move
        expect(said.reading()).toStrictEqual(['machine/activity']);
        expect(held.held().read).toStrictEqual({ state: 'absent' });
    });

    test('a page drawn over another keeps that one read beneath it, and leaving it reads the one beneath no more', async () => {
        // Given - a desk whose first page was read
        const said = spoken();
        const held = desk(said.engine, shelled().shell, work);
        said.page('machine/overview', DOCUMENT);

        // When - the Guide is opened over it, the engine answers again for the page beneath, and the Guide is left
        held.act((state) => opened(state, AROUND.guide));
        const read = said.reading();
        said.page('machine/overview', DOCUMENT);
        const { beneath } = held.held();
        held.act((state) => opened(state, 'machine/activity'));

        // Then - both were read while the Guide was open, the one beneath held as answered, and neither after
        expect(read).toStrictEqual([AROUND.guide, 'machine/overview']);
        expect(beneath).toBe(DOCUMENT);
        expect(said.reading()).toStrictEqual(['machine/activity']);
        expect(held.held().beneath).toBeUndefined();
    });

    test('a call is pending from its press to the answer of the engine, then holds what it became', async () => {
        // Given - a desk, and a call pressed that the engine has not answered yet
        const said = spoken();
        const held = desk(said.engine, shelled().shell, work);
        held.make({
            asks: { kind: 'none' },
            call: 'machines.stop',
            kind: 'call',
            label: 'Stop',
            target: 'linux-dev',
            weight: 'plain',
        });
        const before = held.held();

        // When - the engine answers
        await said.answer();

        // Then - it was pending under its call and its target, and is now done in the engine's sentence
        expect(before.pending).toStrictEqual(['machines.stop:linux-dev']);
        expect(before.told.state).toBe('none');
        expect(held.held().pending).toStrictEqual([]);
        expect(held.held().told).toStrictEqual({ says: 'made machines.stop', state: 'done' });
    });

    test('a call the engine refuses holds its sentence, and one that asks is held as a question until it is answered', async () => {
        // Given - a desk, a call the engine refuses, then the same call asking for the name of its target
        const said = spoken();
        const held = desk(said.engine, shelled().shell, work);
        const refused = {
            asks: { kind: 'none' },
            call: 'machines.delete',
            kind: 'call',
            label: 'Delete',
            target: 'demo',
            weight: 'plain',
        } as const;
        const asking = {
            ...refused,
            asks: { input: 'name', kind: 'name' },
        } as const;

        // When - the first is answered, the second is pressed, its sheet is left, then pressed again and answered
        held.make(refused);
        await said.answer();
        const first = held.held().told;
        held.make(asking);
        const question = held.held();
        held.answer(undefined);
        const left = held.held();
        held.make(asking);
        held.answer({ kind: 'name', name: 'demo' });
        const made = held.held();

        // Then - the refusal is in the engine's words; the question made nothing until the name was given
        expect(first).toStrictEqual({ says: 'refused demo', state: 'refused' });
        expect([question.asking, question.pending]).toStrictEqual([asking, []]);
        expect([left.asking, left.pending]).toStrictEqual([undefined, []]);
        expect([made.asking, made.pending]).toStrictEqual([undefined, ['machines.delete:demo']]);
    });

    test('a name asked by a call made on nothing named is the value of its input, which the call carries', async () => {
        // Given - a desk, and a call made on no target that asks the name of its input `to`
        const said = spoken();
        const held = desk(said.engine, shelled().shell, work);

        // When - it is pressed, and its sheet is answered with a name
        held.make({
            arguments: { secret: 'deploy-token' },
            asks: { input: 'to', kind: 'name' },
            call: 'vault.grant',
            kind: 'call',
            label: 'Grant',
            weight: 'plain',
        });
        held.answer({ kind: 'name', name: 'linux-dev' });

        // Then - the call carries the name typed under its input, beside the arguments it had
        expect(said.calls.map((call) => call.arguments)).toStrictEqual([
            { secret: 'deploy-token', to: 'linux-dev' },
        ]);
    });

    test('a button that opens a page moves the desktop there, and makes no call', async () => {
        // Given - a desk on the first page
        const said = spoken();
        const held = desk(said.engine, shelled().shell, work);

        // When - a button that opens the first page of Agent is pressed
        held.make({ kind: 'open', label: 'Open Agent', page: 'agent/overview', weight: 'plain' });

        // Then - the desktop is on that page, and nothing is pending
        expect(held.held().state.page).toBe('agent/overview');
        expect(held.held().pending).toStrictEqual([]);
    });

    test('a span or a scope picked reads the page again under it, and is left with its page', async () => {
        // Given - a desk on the first page
        const said = spoken();
        const held = desk(said.engine, shelled().shell, work);

        // When - a span then a scope are picked, the page is read again, and another page is opened
        held.pick('span', '1h');
        held.pick('scope', 'linux-dev');
        held.again();
        held.act((state) => opened(state, 'machine/activity'));

        // Then - each read asked what was picked so far, and the next page is asked nothing
        expect(said.asks).toStrictEqual([
            {},
            { span: '1h' },
            { scope: 'linux-dev', span: '1h' },
            { scope: 'linux-dev', span: '1h' },
            {},
        ]);
    });

    test('draws the bar, its switch, its tree and its foot, the top bar and the page, from its desk', async () => {
        // Given - a desk on Agent, the engine stopped
        const said = spoken();
        const { shell } = shelled();
        const held = desk(said.engine, shell, work);
        said.navigation(NAVIGATION);
        said.line({ state: 'stopped' });
        held.act((state) => switched(state, 'agent'));

        // When - the desktop is drawn
        const drawn = await rendered(
            createElement(Desktop, { held, question: () => undefined, shell }),
        );

        // Then - the frame is on Agent, the head drags the window, and each part is drawn once
        expect(drawn).toContain('<div class="win" data-space="agent"');
        expect(drawn).toContain('<div class="nav-top" data-tauri-drag-region="true"></div>');
        expect(drawn).toContain('<div class="crumb"><span>Agent</span>');
        expect(drawn).toContain('data-engine="stopped"');
        expect(drawn.match(/class="(?:sw|nl|nf|rz|bar|page)"/gu)).toHaveLength(6);
    });

    test('Open terminal on a machine opens Terminal through the shell, never the engine, and says it in the window words', async () => {
        // Given - a desk on an engine that runs, over a shell that opens a terminal on dev and refuses one on lab
        const work = fresh();
        const said = spoken();
        const opened: string[] = [];
        const shell: Shell = {
            ...shelled().shell,
            terminal: async (machine) => {
                opened.push(machine);
                return await Promise.resolve(
                    machine === 'dev'
                        ? { state: 'done' }
                        : { state: 'refused', why: 'Terminal did not open' },
                );
            },
        };
        const held = desk(said.engine, shell, work, () => undefined);
        said.line({ state: 'running' });
        const terminal = {
            asks: { kind: 'none' },
            call: 'machines.ssh',
            kind: 'call',
            label: 'Open terminal',
            weight: 'primary',
        } as const;

        // When - Open terminal is pressed on dev, then on lab
        held.make({ ...terminal, target: 'dev' });
        await work.settled();
        const first = held.held().told;
        held.make({ ...terminal, target: 'lab' });
        await work.settled();

        // Then - the shell opened both, the engine was asked nothing, and each is said in the window's words
        expect(opened).toStrictEqual(['dev', 'lab']);
        expect(said.calls).toStrictEqual([]);
        expect(first).toStrictEqual({ says: 'A terminal opens on dev.', state: 'done' });
        expect(held.held().told).toStrictEqual({
            says: 'No terminal opened on lab: Terminal did not open',
            state: 'refused',
        });
    });

    test('Run a command asks it in its own sheet, runs its words alone through the shell, and holds what it wrote', async () => {
        // Given - a desk on an engine that runs, over a shell that runs a command and says what it was given
        const work = fresh();
        const said = spoken();
        const ran: (readonly string[])[] = [];
        const shell: Shell = {
            ...shelled().shell,
            exec: async (machine, command) => {
                ran.push([machine, ...command]);
                return await Promise.resolve({
                    cut: false,
                    ended: false,
                    exit: 0,
                    output: 'Linux aarch64\n',
                    said: '',
                    state: 'ran',
                });
            },
        };
        const held = desk(said.engine, shell, work, () => undefined);
        said.line({ state: 'running' });

        // When - Run a command is pressed on dev, a quote left open is run, then a command, then the sheet is closed
        held.make({
            asks: { kind: 'none' },
            call: 'machines.exec',
            kind: 'call',
            label: 'Run a command',
            target: 'dev',
            weight: 'plain',
        });
        const asking = held.held().command;
        held.run('echo "open');
        const refused = held.held().command?.ran;
        held.run(`uname -sm 'a b' $HOME;ls`);
        const running = held.held().command?.running;
        await work.settled();
        const done = held.held().command;
        held.run(undefined);

        // Then - the sheet asked dev, the open quote ran nothing, the words alone ran, and what it wrote is held
        expect(asking).toStrictEqual({ machine: 'dev', ran: undefined, running: false, typed: '' });
        expect(refused).toStrictEqual({
            state: 'refused',
            why: 'A quote is left open: close it, then run the command.',
        });
        expect(running).toBe(true);
        expect(ran).toStrictEqual([['dev', 'uname', '-sm', 'a b', '$HOME;ls']]);
        expect(done?.ran).toStrictEqual({
            cut: false,
            ended: false,
            exit: 0,
            output: 'Linux aarch64\n',
            said: '',
            state: 'ran',
        });
        expect(said.calls).toStrictEqual([]);
        expect(held.held().command).toBeUndefined();
    });

    test('in the demo, Open terminal and Run a command are calls of the demo, and reach no machine', async () => {
        // Given - a desk on the demo, over a shell that could reach a machine
        const work = fresh();
        const said = spoken();
        const reached: string[] = [];
        const shell: Shell = {
            ...shelled().shell,
            exec: async (machine) => {
                reached.push(machine);
                return await Promise.resolve({ state: 'refused', why: '' });
            },
            terminal: async (machine) => {
                reached.push(machine);
                return await Promise.resolve({ state: 'done' });
            },
        };
        const held = desk(said.engine, shell, work, () => undefined);
        said.line({ state: 'demo' });

        // When - Open terminal is pressed on linux-dev
        held.make({
            asks: { kind: 'none' },
            call: 'machines.ssh',
            kind: 'call',
            label: 'Open terminal',
            target: 'linux-dev',
            weight: 'primary',
        });

        // Then - the demo was asked the call, and the shell reached nothing
        expect(reached).toStrictEqual([]);
        expect(held.held().pending).toStrictEqual(['machines.ssh:linux-dev']);
        expect(held.held().command).toBeUndefined();
    });

    test('what a call became leaves once done, and a refusal stays until it is dismissed', async () => {
        // Given - a desk whose waits are held, a stop and a delete the engine answers
        const work = fresh();
        const said = spoken();
        const waits: { readonly ms: number; readonly then: () => void }[] = [];
        const held = desk(said.engine, shelled().shell, work, (ms, then) => {
            waits.push({ ms, then });
        });
        const call = {
            asks: { kind: 'none' },
            kind: 'call',
            label: 'Stop',
            target: 'dev',
            weight: 'plain',
        } as const;

        // When - the stop is done and its wait ends, then the delete is refused and dismissed
        held.make({ ...call, call: 'machines.stop' });
        await said.answer();
        const done = held.held().told;
        for (const wait of waits) {
            wait.then();
        }
        const gone = held.held().told;
        held.make({ ...call, call: 'machines.delete' });
        await work.settled();
        const refused = held.held().told;
        held.dismiss();

        // Then - the done one was said, then left after its wait; the refusal waited for nothing and left when dismissed
        expect(done).toStrictEqual({ says: 'made machines.stop', state: 'done' });
        expect(waits.map((wait) => wait.ms)).toStrictEqual([6000]);
        expect(gone).toStrictEqual({ says: '', state: 'none' });
        expect(refused).toStrictEqual({ says: 'refused dev', state: 'refused' });
        expect(held.held().told).toStrictEqual({ says: '', state: 'none' });
    });

    test('a key moves the desktop only with Command held', async () => {
        // Given - Agent, reached from the first page by ⌘2
        const agent = keyed(START, { command: true, control: false, key: '2' });

        // Then - ⌘[ goes back, ⌃⌘S collapses the bar, and a bare key or an unknown one moves nothing
        expect(agent.space).toBe('agent');
        expect(keyed(agent, { command: true, control: false, key: '[' }).space).toBe('machine');
        expect(keyed(START, { command: true, control: true, key: 'S' }).collapsed).toBe(true);
        expect(keyed(START, { command: false, control: false, key: '2' })).toBe(START);
        expect(keyed(START, { command: true, control: false, key: 'x' })).toBe(START);
    });
});
