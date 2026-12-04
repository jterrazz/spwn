import type { Action, PageRead } from '@spwn/core/extension/display';
import { describe, expect, test } from 'vitest';

import type {
    Granted,
    Granting,
    Permission,
    Reached,
} from '../../../../application/gateway/shell.ts';
import { REACHED } from '../../shell/macos.ts';
import { framed } from '../framed.ts';
import type { Permitted } from '../framed.ts';
import { apple, asking, badge, detail, readSettled, says, unknown } from './framed.fixtures.ts';

// value: every permission macOS gives a read of, read as not asked, which a case changes one at a time.
const NONE: Granted = {
    login: 'not-asked',
    notifications: 'not-asked',
    'touch-id': 'not-asked',
};

function only(permission: Permission, state: Granting): Granted {
    return { ...NONE, [permission]: state };
}

// value: what the try of Local Network answers, as the process says it (`native/src/reach.rs`), and what the window
// value: reads when nothing it knows came back.
const TRIES: readonly Reached[] = [...REACHED, 'unread'];

// invariant: a shell as the one of macOS behaves: its read answers what macOS said of the permissions it reads, once
// invariant: the microtasks queued before it ran, with Local Network as the last try left it, untried before any; a try
// invariant: answers one of the words the process says; it counts each Allow, each try and each opening of the pane.
function permitting(
    read: Granted | undefined,
    tries: readonly Reached[] = [],
): {
    readonly allowed: () => number;
    readonly opened: () => number;
    readonly permitted: Permitted;
    readonly tried: () => number;
} {
    let count = 0;
    let opened = 0;
    let tried = 0;
    let reached: Reached = 'untried';
    return {
        allowed: () => count,
        opened: () => opened,
        permitted: {
            allow: () => {
                count += 1;
            },
            open: () => {
                opened += 1;
            },
            reach: async () => {
                reached = tries[tried] ?? 'unread';
                tried += 1;
                return await Promise.resolve(reached);
            },
            read: (heard) => {
                queueMicrotask(() => {
                    heard(read === undefined ? undefined : { ...read, 'local-network': reached });
                });
                return () => undefined;
            },
        },
        tried: () => tried,
    };
}

function actions(answer: PageRead): readonly Action[] {
    const walk = answer.state === 'read' ? answer.document.blocks[0] : undefined;
    return walk?.kind === 'steps' ? walk.on.actions : [];
}

// value: what a step's Ask is: absent, open, or closed with what it waits for.
function asked(answer: PageRead, label = 'Ask'): string {
    const ask = actions(answer).find((action) => action.label === label);
    if (ask === undefined) {
        return 'none';
    }
    return ask.kind === 'call' && ask.waits !== undefined ? ask.waits : 'open';
}

// value: the steps of the Guide whose permission macOS gives a read of, by the permission each reads.
const STEPS: readonly (readonly [step: string, permission: Permission])[] = [
    ['around/guide', 'login'],
    ['around/guide/notifications', 'notifications'],
];

const NETWORK = 'around/guide/local-network';

async function step(page: string, permission: Permission, state: Granting): Promise<PageRead> {
    const engine = framed(
        asking().engine,
        apple,
        unknown,
        permitting(only(permission, state)).permitted,
    );
    return await readSettled(engine, page);
}

// value: the call of a step's button, as the window hands it to `act` when it is pressed.
function pressing(action: Action | undefined): Parameters<ReturnType<typeof framed>['act']>[0] {
    if (action?.kind !== 'call') {
        throw new Error('the button is no call');
    }
    return {
        arguments: action.arguments ?? {},
        call: action.call,
        confirmed: { kind: 'none' },
        target: action.target ?? '',
    };
}

// value: the step Local Network once its Ask was pressed and the try answered `tried`, the outcome of the press with it.
async function triedOnce(
    tried: Reached,
    page = NETWORK,
): Promise<{
    readonly answer: PageRead;
    readonly outcome: Awaited<ReturnType<ReturnType<typeof framed>['act']>>;
    readonly shell: ReturnType<typeof permitting>;
}> {
    const shell = permitting(NONE, [tried]);
    const engine = framed(asking().engine, apple, unknown, shell.permitted);
    let answer: PageRead = { state: 'loading' };
    engine.read(page, {}, (heard) => {
        answer = heard;
    });
    await Promise.resolve();
    const network = await readSettled(engine, NETWORK);
    const outcome = await engine.act(
        pressing(actions(network).find((action) => action.label === 'Ask')),
    );
    await Promise.resolve();
    await Promise.resolve();
    return { answer, outcome, shell };
}

async function row(permission: string, read: Granted, tried?: Reached): Promise<unknown[]> {
    const shell = permitting(read, tried === undefined ? [] : [tried]);
    const engine = framed(asking().engine, apple, unknown, shell.permitted);
    if (tried !== undefined) {
        await engine.act({
            arguments: {},
            call: 'permissions.ask',
            confirmed: { kind: 'none' },
            target: 'Local Network',
        });
    }
    const answer = await readSettled(engine, 'around/settings');
    const table =
        answer.state === 'read'
            ? answer.document.blocks.find((block) => block.kind === 'table')
            : undefined;
    const rows = table?.kind === 'table' ? table.rows : [];
    return [...(rows.find((cells) => JSON.stringify(cells[0]).includes(permission)) ?? [])];
}

describe('granted', () => {
    test.each(STEPS)(
        'the step %s reads its permission first, and one already granted is drawn done with no Ask',
        async (page, permission) => {
            // Given - the permission granted, as macOS keeps a grant to an earlier build of the bundle id
            const answer = await step(page, permission, 'granted');

            // Then - it says granted, in the tone of a step done, with no Ask, only the way on
            expect(badge(answer)).toStrictEqual({ text: 'Granted', tone: 'ok' });
            expect(asked(answer)).toBe('none');
            expect(actions(answer)[0]).toMatchObject({ kind: 'open', weight: 'primary' });
        },
    );

    test.each(STEPS)(
        'the step %s read as denied says so, and offers no Ask macOS would not show',
        async (page, permission) => {
            // Given - the permission of the step turned off in System Settings
            const answer = await step(page, permission, 'denied');

            // Then - it says denied, and where to grant it, with no Ask
            expect(badge(answer)).toStrictEqual({ text: 'Denied', tone: 'bad' });
            expect(asked(answer)).toBe('none');
            expect(JSON.stringify(answer)).toContain('System Settings');
        },
    );

    test.each([
        ['around/guide', 'login', 'none'],
        ['around/guide/notifications', 'notifications', 'open'],
    ] as const)(
        'the step %s read as not asked says so, and its Ask is open only where this window can ask',
        async (page, permission, ask) => {
            // Given - the permission of the step never asked
            const answer = await step(page, permission, 'not-asked');

            // Then - it says not asked; its Ask is open, or is not drawn
            expect(badge(answer)).toStrictEqual({ text: 'Not asked', tone: 'plain' });
            expect(asked(answer)).toBe(ask);
        },
    );

    test('a step whose read has not answered says Not read, then is drawn again once it answered', async () => {
        // Given - Notifications read as granted, the step drawn before the read answered
        const shell = permitting(only('notifications', 'granted'));
        const engine = framed(asking().engine, apple, unknown, shell.permitted);
        const drawings: PageRead[] = [];
        engine.read('around/guide/notifications', {}, (answer) => {
            drawings.push(answer);
        });
        await Promise.resolve();

        // Then - first not read, then granted
        expect(drawings.map((drawing) => badge(drawing))).toStrictEqual([
            { text: 'Not read', tone: 'plain' },
            { text: 'Granted', tone: 'ok' },
        ]);
    });

    test('the window knows each word the try of Local Network can answer, and no other', () => {
        // Given - the words the process says a try in, and the ones the window reads

        // Then - the window reads exactly the process's, its "unread" among them for an answer it cannot read
        expect(TRIES).toStrictEqual(['allowed', 'dropped', 'no-network', 'unread']);
    });

    test('the step Local Network before any try says it was not tried, never granted, its Ask open', async () => {
        // Given - the permissions read, Local Network never tried
        const answer = await readSettled(
            framed(asking().engine, apple, unknown, permitting(NONE).permitted),
            NETWORK,
        );

        // Then - not tried, the try explained, the Ask open
        expect(badge(answer)).toStrictEqual({ text: 'Not tried', tone: 'plain' });
        expect(detail(answer)).toContain('macOS gives no read of it');
        expect(asked(answer)).toBe('open');
        expect(JSON.stringify(answer)).not.toMatch(/Granted|Allowed/u);
    });

    test('ask on Local Network tries once through the shell, never the engine, and the step says what the try found', async () => {
        // Given - a try the process answers allowed
        const { answer, outcome, shell } = await triedOnce('allowed');

        // Then - one try; the step is done, with Next and no Ask; the press says so
        expect(shell.tried()).toBe(1);
        expect(badge(answer)).toStrictEqual({ text: 'Allowed', tone: 'ok' });
        expect(asked(answer)).toBe('none');
        expect(actions(answer)[0]).toMatchObject({ kind: 'open', label: 'Next' });
        expect(outcome).toStrictEqual({
            says: 'Local Network is allowed: Spwn reached the network of its machines.',
            state: 'done',
        });
    });

    test('a try macOS dropped says Not allowed, with a button to the pane of System Settings and one to try again', async () => {
        // Given - a try the process answers dropped
        const { answer, outcome, shell } = await triedOnce('dropped');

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

        // When - the pane's button is pressed
        const engine = framed(asking().engine, apple, unknown, shell.permitted);
        const opened = await engine.act(pressing(actions(answer)[0]));

        // Then - the shell opens the pane, and nothing is tried again
        expect([shell.opened(), shell.tried()]).toStrictEqual([1, 1]);
        expect(opened).toStrictEqual({
            says: 'System Settings opens on Privacy & Security → Local Network',
            state: 'done',
        });
    });

    test('a try where no machine network exists yet says it could not try, and claims nothing', async () => {
        // Given - a try the process answers no-network: no hypervisor's network on this Mac
        const { answer, outcome } = await triedOnce('no-network');

        // Then - not tried, why, the Ask open again
        expect(badge(answer)).toStrictEqual({ text: 'Not tried', tone: 'plain' });
        expect(detail(answer)).toContain('No machine runs on this Mac yet');
        expect(asked(answer)).toBe('open');
        expect(outcome).toMatchObject({ state: 'refused' });
    });

    test('a try whose answer cannot be read says Not read, and claims nothing', async () => {
        // Given - a try that answers a word the window does not know
        const { answer } = await triedOnce('unread');

        // Then - not read, the Ask open again
        expect(badge(answer)).toStrictEqual({ text: 'Not read', tone: 'plain' });
        expect(asked(answer)).toBe('open');
    });

    test('ready follows what the try of Local Network found, and says Spwn ready only once it is allowed', async () => {
        // Given - every permission granted, then Ready read after each outcome of the try
        const granted: Granted = { login: 'granted', notifications: 'granted', 'touch-id': 'granted' };
        const ready = async (tried: Reached | undefined): Promise<PageRead> => {
            const shell = permitting(granted, tried === undefined ? [] : [tried]);
            const engine = framed(asking().engine, apple, unknown, shell.permitted);
            if (tried !== undefined) {
                await engine.act({
                    arguments: {},
                    call: 'permissions.ask',
                    confirmed: { kind: 'none' },
                    target: 'Local Network',
                });
            }
            return await readSettled(engine, 'around/guide/ready');
        };
        const drawn = await Promise.all(
            [undefined, ...TRIES].map(async (tried) => await ready(tried)),
        );

        // Then - not tried, all granted, one missing, not tried, not read
        expect(drawn.map((one) => badge(one))).toStrictEqual([
            { text: 'Not tried', tone: 'plain' },
            { text: 'All granted', tone: 'ok' },
            { text: '1 missing', tone: 'warn' },
            { text: 'Not tried', tone: 'plain' },
            { text: 'Not read', tone: 'plain' },
        ]);
        expect(says(drawn[2] ?? { state: 'loading' })).toBe(
            'Spwn runs. One permission is still missing: Local Network.',
        );
    });

    test('allow for Notifications on the engine path has macOS ask through the shell, never the engine', async () => {
        // Given - the engine path, its notifications not asked
        const said = asking();
        const shell = permitting(NONE);
        const engine = framed(said.engine, apple, unknown, shell.permitted);

        // When - Allow for Notifications is pressed
        const outcome = await engine.act({
            arguments: {},
            call: 'permissions.ask',
            confirmed: { kind: 'none' },
            target: 'Notifications',
        });

        // Then - the shell asked once, and the call is done in the window's words
        expect(shell.allowed()).toBe(1);
        expect(outcome).toStrictEqual({
            says: 'macOS asks you now whether Spwn Next may post notifications',
            state: 'done',
        });
    });

    test.each([
        ['Open at login', 'login'],
        ['Notifications', 'notifications'],
        ['Touch ID', 'touch-id'],
    ] as const)('settings draws %s as it was read, in each state', async (name, permission) => {
        // Given - Settings, the permission read in each state
        const states = await Promise.all(
            (['granted', 'denied', 'not-asked', 'unread'] as const).map(
                async (state) => await row(name, only(permission, state)),
            ),
        );

        // Then - each row says its state in its tone
        expect(states.map((cells) => cells[3])).toStrictEqual([
            { kind: 'badge', text: 'Granted', tone: 'ok' },
            { kind: 'badge', text: 'Denied', tone: 'bad' },
            { kind: 'badge', text: 'Not asked', tone: 'plain' },
            { kind: 'badge', text: 'Not read', tone: 'plain' },
        ]);
    });

    test('settings says Touch ID is not on this Mac where it has no sensor, never denied', async () => {
        // Given - Touch ID read on a Mac without its sensor
        const cells = await row('Touch ID', only('touch-id', 'unavailable'));

        // Then - its row says so, in no tone of a fault
        expect(cells[3]).toStrictEqual({ kind: 'badge', text: 'Not on this Mac', tone: 'plain' });
    });

    test('settings draws Local Network as each try found it, with the pane only where macOS dropped it', async () => {
        // Given - Settings before any try, then after each outcome
        const drawn = await Promise.all(
            [undefined, ...TRIES].map(async (tried) => await row('Local Network', NONE, tried)),
        );

        // Then - each says what the try found; Ask where it can try, the pane where macOS dropped it, nothing once allowed
        expect(drawn.map((cells) => [cells[3], JSON.stringify(cells[4])])).toStrictEqual([
            [{ kind: 'badge', text: 'Not tried', tone: 'plain' }, expect.stringContaining('"Ask"')],
            [{ kind: 'badge', text: 'Allowed', tone: 'ok' }, expect.not.stringContaining('call')],
            [
                { kind: 'badge', text: 'Not allowed', tone: 'bad' },
                expect.stringContaining('"Open System Settings"'),
            ],
            [{ kind: 'badge', text: 'Not tried', tone: 'plain' }, expect.stringContaining('"Ask"')],
            [{ kind: 'badge', text: 'Not read', tone: 'plain' }, expect.stringContaining('"Ask"')],
        ]);
    });

    test('settings on a shell that reads no permission still says they are not read', async () => {
        // Given - a shell whose read answers nothing
        const engine = framed(asking().engine, apple, unknown, permitting(undefined).permitted);

        // Then - Permissions names the command that reads them
        expect(JSON.stringify(await readSettled(engine, 'around/settings'))).toContain(
            'The command spwn permissions list reads them.',
        );
    });
});
