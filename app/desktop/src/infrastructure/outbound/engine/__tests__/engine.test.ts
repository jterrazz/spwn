import { api } from '@spwn/core/extension/display';
import type { PageRead } from '@spwn/core/extension/display';
import { describe, expect, test } from 'vitest';

import type { EngineLine } from '../../../../application/gateway/engine.ts';
import { nextEngine } from '../engine.ts';
import type { Heard, Timer, Transport, Word } from '../watched.ts';

// value: one call asked of the engine, with its word, held until a proof tells it what to say.
type Held = {
    call: string;
    input: unknown;
    tell: (heard: Heard) => void;
    hung: boolean;
    word: undefined | Word;
};

// value: a clock moved by hand, and an engine whose every call is held until a proof tells it what to say.
function bench(): {
    readonly asked: Held[];
    readonly move: (ms: number) => void;
    readonly timer: Timer;
    readonly transport: Transport;
} {
    let now = 0;
    const waits: { at: number; run: () => void; stopped: boolean }[] = [];
    const asked: Held[] = [];
    return {
        asked,
        move: (ms) => {
            now += ms;
            for (const wait of waits.filter((each) => !each.stopped && each.at <= now)) {
                wait.stopped = true;
                wait.run();
            }
        },
        timer: {
            after: (ms, run) => {
                const wait = { at: now + ms, run, stopped: false };
                waits.push(wait);
                return () => {
                    wait.stopped = true;
                };
            },
        },
        transport: (call, input, tell, word) => {
            const held = { call, hung: false, input, tell, word };
            asked.push(held);
            return () => {
                held.hung = true;
            };
        },
    };
}

function line(value: unknown): Heard {
    return { kind: 'line', line: JSON.stringify(value) };
}

const DOCUMENT = { blocks: [], says: 'Every machine · last 6 min' };

describe('nextEngine', () => {
    test('its status is the line of the engine: judging until its verdict, running with no version, absent by its socket, unread in its words', () => {
        // Given - an engine followed, answering its status, then its verdict, then gone, then refusing
        const on = bench();
        const lines: EngineLine[] = [];
        nextEngine(on.transport, on.timer).follow((said) => {
            lines.push(said);
        });
        const status = (): Held | undefined =>
            on.asked.findLast((each) => each.call === 'engine.status');
        status()?.tell(
            line({ answer: { open: true, pid: 42, since: '2026-11-30T06:00:00Z', socket: '/s' } }),
        );
        on.asked
            .find((each) => each.call === 'engine.judge')
            ?.tell(line({ answer: { compatible: true } }));
        on.move(2000);
        status()?.tell({
            at: '/Users/you/.local/state/spwn-next/engine.sock',
            kind: 'absent',
            said: 'no such file',
        });
        on.move(1000);
        status()?.tell(
            line({
                failure: {
                    code: 'engine.closing',
                    repair: '',
                    type: 'failed',
                    when: 'the engine is closing',
                },
            }),
        );

        // Then - each is said once, as the window draws it, and no version is made up
        expect(lines).toStrictEqual([
            { state: 'connecting' },
            { state: 'judging' },
            { state: 'running' },
            { at: '/Users/you/.local/state/spwn-next/engine.sock', state: 'absent' },
            { said: 'the engine is closing', state: 'unread' },
        ]);
    });

    test('the engine is told first the extension API the desktop speaks, and its verdict is drawn as it gave it', () => {
        // Given - three engines that run: one judges it incompatible, one refuses, one answers no verdict it knows
        const verdicts = [
            { answer: { compatible: false, says: 'The engine speaks an older API: update Spwn.' } },
            { failure: { code: 'engine.bad-api', repair: '', type: 'refused', when: 'no number' } },
            { answer: { api } },
        ];
        const followed = verdicts.map((verdict) => {
            const on = bench();
            const heard: EngineLine[] = [];
            nextEngine(on.transport, on.timer).follow((said) => {
                heard.push(said);
            });
            const first = on.asked[0];
            for (const held of on.asked) {
                held.tell(
                    held.call === 'engine.status'
                        ? line({ answer: { open: true, pid: 7, since: '', socket: '/s' } })
                        : line(verdict),
                );
            }
            return { first, line: heard.at(-1) };
        });

        // Then - each asked the verdict first, under the API it speaks, and says the engine's words, nothing judged
        expect(followed.map(({ first }) => [first?.call, first?.input])).toStrictEqual(
            verdicts.map(() => ['engine.judge', { api: String(api) }]),
        );
        expect(followed.map((each) => each.line)).toStrictEqual([
            { said: 'The engine speaks an older API: update Spwn.', state: 'incompatible' },
            { said: 'no number', state: 'unread' },
            { said: 'the engine answered a verdict this desktop cannot read', state: 'unread' },
        ]);
    });

    test('a watch the engine broke on is opened again after 1 s, and resumes', () => {
        // Given - a page read, then lost in the middle of its next read
        const on = bench();
        const reads: PageRead[] = [];
        nextEngine(on.transport, on.timer).read(
            'machine/load',
            { scope: 'all', span: '1h' },
            (read) => {
                reads.push(read);
            },
        );
        on.asked[0]?.tell(line({ answer: { document: DOCUMENT, kept: false, state: 'read' } }));
        on.move(2000);
        on.asked[1]?.tell({ kind: 'lost', said: 'the connection was reset' });

        // When - a second less a tick, then the tick
        on.move(999);
        const before = on.asked.length;
        on.move(1);
        on.asked[2]?.tell(line({ answer: { document: DOCUMENT, kept: false, state: 'read' } }));

        // Then - it is asked again after 1 s, under the same input, and the page is kept meanwhile
        expect(before).toBe(2);
        expect(on.asked[2]?.input).toStrictEqual({
            page: 'machine/load',
            scope: 'all',
            span: '1h',
        });
        expect(reads).toStrictEqual([
            { state: 'loading' },
            { document: DOCUMENT, kept: false, state: 'read' },
            { document: DOCUMENT, kept: true, state: 'read' },
            { document: DOCUMENT, kept: false, state: 'read' },
        ]);
    });

    test('a watch the engine broke on waits 2 s on a second break with no out, and 1 s again after an out', () => {
        // Given - a navigation that breaks twice in a row, answers, then breaks again
        const on = bench();
        nextEngine(on.transport, on.timer).navigate(() => undefined);
        on.asked[0]?.tell({ at: '/s', kind: 'absent', said: 'refused' });
        on.move(1000);
        on.asked[1]?.tell({ at: '/s', kind: 'absent', said: 'refused' });

        // When - the second break is waited on, then the engine answers and breaks once more
        on.move(1999);
        const early = on.asked.length;
        on.move(1);
        on.asked[2]?.tell(line({ answer: { agent: [], machine: [], os: [] } }));
        on.move(2000);
        on.asked[3]?.tell({ kind: 'ended' });
        on.move(1000);

        // Then - 2 s after a break with no out between, 1 s after the out
        expect(early).toBe(2);
        expect(on.asked.map((each) => each.call)).toStrictEqual([
            'navigation.read',
            'navigation.read',
            'navigation.read',
            'navigation.read',
            'navigation.read',
        ]);
    });

    test('a page never read is unread with its reason when the engine is lost, or answers a shape this desktop cannot read', () => {
        // Given - a page asked of an engine that is lost, and one asked of an engine that answers an older shape
        const on = bench();
        const engine = nextEngine(on.transport, on.timer);
        const lost: PageRead[] = [];
        const unreadable: PageRead[] = [];
        engine.read('machine/load', {}, (read) => {
            lost.push(read);
        });
        engine.read('machine/files', {}, (read) => {
            unreadable.push(read);
        });

        // When - the one is lost in the middle of its call, the other answered a document of no state it knows
        on.asked[0]?.tell({ kind: 'lost', said: 'the connection was reset' });
        on.asked[1]?.tell(line({ answer: { document: DOCUMENT, state: 'drawn' } }));

        // Then - neither stays loading: each is unread, with why
        expect(lost).toStrictEqual([
            { state: 'loading' },
            { state: 'unread', why: 'the connection was reset' },
        ]);
        expect(unreadable).toStrictEqual([
            { state: 'loading' },
            { state: 'unread', why: 'the engine answered a page this desktop cannot read' },
        ]);
    });

    test('a refused page is unread by its code and sentence, and a page never read keeps nothing', () => {
        // Given - a page the engine refuses, and one it never answers
        const on = bench();
        const engine = nextEngine(on.transport, on.timer);
        const refused: PageRead[] = [];
        const unanswered: PageRead[] = [];
        engine.read('machine/files', {}, (read) => {
            refused.push(read);
        });
        engine.read('machine/doors', {}, (read) => {
            unanswered.push(read);
        });
        on.asked[0]?.tell(
            line({
                failure: {
                    code: 'navigation.unsound',
                    repair: '',
                    type: 'failed',
                    when: 'a part answered no sound document',
                },
            }),
        );
        on.asked[1]?.tell({ kind: 'lost', said: 'reset' });

        // Then - each is said as the engine said it, and nothing is invented
        expect(on.asked[0]?.input).toStrictEqual({ page: 'machine/files' });
        expect(refused).toStrictEqual([
            { state: 'loading' },
            {
                marked: 'navigation.unsound',
                state: 'unread',
                why: 'a part answered no sound document',
            },
        ]);
        expect(unanswered).toStrictEqual([{ state: 'loading' }, { state: 'unread', why: 'reset' }]);
        expect(on.asked.map((each) => each.call)).toStrictEqual(['pages.read', 'pages.read']);
    });

    test('a call is made once as its document declared it, with its target and the word given, and becomes what the engine said', async () => {
        // Given - the engine of this tree, and an apply, a delete with a name typed, a stop and a start its pages declare
        const on = bench();
        const engine = nextEngine(on.transport, on.timer);
        const applied = engine.act({
            arguments: { seen: '6f5fd6b874e3a3ad' },
            call: 'machinefile.apply',
            confirmed: { kind: 'yes' },
            target: 'dev',
        });
        const deleted = engine.act({
            arguments: {},
            call: 'machines.delete',
            confirmed: { kind: 'name', name: 'dev' },
            target: 'lab',
        });
        const stopped = engine.act({
            arguments: {},
            call: 'machines.stop',
            confirmed: { kind: 'yes' },
            target: 'dev',
        });
        const started = engine.act({
            arguments: {},
            call: 'machines.start',
            confirmed: { kind: 'none' },
            target: 'lab',
        });

        // When - the engine answers the first, refuses the next two in its words, and is absent for the last
        on.asked[0]?.tell(line({ answer: { digest: '6f5fd6b874e3a3ad', steps: [] } }));
        on.asked[1]?.tell(
            line({
                failure: {
                    code: 'confirmation.mismatch',
                    subject: 'dev',
                    when: 'the name typed after --confirm is not the one the command acts on, so nothing ran',
                },
            }),
        );
        on.asked[2]?.tell(
            line({
                failure: {
                    code: 'machine.refused',
                    subject: 'dev',
                    when: 'this machine cannot be acted on',
                },
            }),
        );
        on.asked[3]?.tell({ at: '/s', kind: 'absent', said: 'no such file' });

        // Then - each call carried its input, its target and its word as given, once, and is what the engine said
        expect(on.asked.map(({ call, input, word }) => ({ call, input, word }))).toStrictEqual([
            {
                call: 'machinefile.apply',
                input: { seen: '6f5fd6b874e3a3ad' },
                word: { confirmed: true, target: 'dev' },
            },
            { call: 'machines.delete', input: {}, word: { target: 'lab', typed: 'dev' } },
            { call: 'machines.stop', input: {}, word: { confirmed: true, target: 'dev' } },
            { call: 'machines.start', input: {}, word: { target: 'lab' } },
        ]);
        await expect(Promise.all([applied, deleted, stopped, started])).resolves.toStrictEqual([
            { says: 'machinefile.apply on dev: done', state: 'done' },
            {
                state: 'refused',
                why: 'the name typed after --confirm is not the one the command acts on, so nothing ran: dev',
            },
            { state: 'refused', why: 'this machine cannot be acted on: dev' },
            { state: 'refused', why: 'machines.start on lab was not made: no such file' },
        ]);
        expect(on.asked.every((each) => each.hung)).toBe(true);
    });

    test('a name typed for a call made on nothing named is its argument and its word', async () => {
        // Given - a move whose plugin's name was typed in its sheet
        const on = bench();
        const moved = nextEngine(on.transport, on.timer).act({
            arguments: { machine: 'dev', plugin: 'npm' },
            call: 'shelf.move',
            confirmed: { kind: 'name', name: 'npm' },
        });

        // When - the engine answers it
        on.asked[0]?.tell(line({ answer: { machine: 'dev', plugin: 'npm' } }));

        // Then - the move carried the name typed as its word, for the engine to hold, and is done
        expect(on.asked.map(({ call, word }) => ({ call, word }))).toStrictEqual([
            { call: 'shelf.move', word: { typed: 'npm' } },
        ]);
        await expect(moved).resolves.toStrictEqual({ says: 'shelf.move: done', state: 'done' });
    });

    test('a Mac paired from the window is refused in the window words, with no flag of the command line and no backticks', async () => {
        // Given - three pairings the engine refuses: a key that is no key, a name it does not take, and a key it holds
        const on = bench();
        const engine = nextEngine(on.transport, on.timer);
        const pairs = ['qa-mac', 'Mini Two', 'mini'].map(async (name) =>
            engine.act({
                arguments: { key: 'ssh-ed25519 AAAA', name },
                call: 'devices.pair',
                confirmed: { kind: 'name', name },
            }),
        );

        // When - the engine refuses each in its command line's sentence
        on.asked[0]?.tell(
            line({
                failure: {
                    code: 'device.bad-key',
                    subject: 'qa-mac',
                    when: 'what --key holds is not a public key line Spwn pairs by, `ecdsa-sha2-nistp256` or `ssh-ed25519` then its base64',
                },
            }),
        );
        on.asked[1]?.tell(
            line({
                failure: {
                    code: 'device.bad-name',
                    subject: 'Mini Two',
                    when: 'a device is named with small letters, digits and dashes, a letter first, 63 at most',
                },
            }),
        );
        on.asked[2]?.tell(
            line({
                failure: {
                    code: 'device.duplicate',
                    subject: 'mini',
                    when: 'a device of that name or with that key is already paired, as `devices list` says',
                },
            }),
        );

        // Then - each refusal says what to type again in the sheet, in words of the window
        const told = await Promise.all(pairs);
        expect(told).toStrictEqual([
            {
                state: 'refused',
                why: 'The device key is not a public key line: paste the whole line, ssh-ed25519 or ecdsa-sha2-nistp256 then its base64.',
            },
            {
                state: 'refused',
                why: 'The name takes small letters, digits and dashes, a letter first, 63 at most: Mini Two',
            },
            {
                state: 'refused',
                why: 'a device of that name or with that key is already paired, as devices list says: mini',
            },
        ]);
        expect(told.some((each) => 'why' in each && /--|`/u.test(each.why))).toBe(false);
    });

    test('a watch stopped hangs up its call and asks nothing more', () => {
        // Given - the list of the pages, followed then stopped while its call is in flight
        const on = bench();
        const lists: unknown[] = [];
        const stop = nextEngine(on.transport, on.timer).list((pages) => {
            lists.push(pages);
        });
        on.asked[0]?.tell(line({ answer: { pages: [{ page: 'machine/load', title: 'Load' }] } }));
        on.move(2000);

        // When - it is stopped
        stop();
        on.move(10_000);

        // Then - the call in flight is hung up, and none follows
        expect(lists).toStrictEqual([[{ page: 'machine/load', title: 'Load' }]]);
        expect(on.asked.map((each) => each.hung)).toStrictEqual([true, true]);
    });
});
