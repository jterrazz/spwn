import type { Action, PageRead } from '@spwn/core/extension/display';
import { describe, expect, test } from 'vitest';

import type { Granting, Permission, Permissions } from '../../../../application/gateway/shell.ts';
import { framed } from '../framed.ts';
import type { Permitted } from '../framed.ts';
import { apple, asking, badge, readSettled, unknown } from './framed.fixtures.ts';

// value: every permission read as not asked, which a case changes one at a time.
const NONE: Permissions = {
    'local-network': 'not-asked',
    login: 'not-asked',
    notifications: 'not-asked',
    'touch-id': 'not-asked',
};

function only(permission: Permission, state: Granting): Permissions {
    return { ...NONE, [permission]: state };
}

// value: a shell whose read answers `read` once the microtasks queued before it ran, and counts each Allow pressed.
function permitting(read: Permissions | undefined): {
    readonly allowed: () => number;
    readonly permitted: Permitted;
} {
    let count = 0;
    return {
        allowed: () => count,
        permitted: {
            allow: () => {
                count += 1;
            },
            read: (heard) => {
                queueMicrotask(() => {
                    heard(read);
                });
                return () => undefined;
            },
        },
    };
}

function actions(answer: PageRead): readonly Action[] {
    const walk = answer.state === 'read' ? answer.document.blocks[0] : undefined;
    return walk?.kind === 'steps' ? walk.on.actions : [];
}

// value: what a step's Ask is: absent, open, or closed with what it waits for.
function asked(answer: PageRead): string {
    const ask = actions(answer).find((action) => action.label === 'Ask');
    if (ask === undefined) {
        return 'none';
    }
    return ask.kind === 'call' && ask.waits !== undefined ? ask.waits : 'open';
}

// value: the steps of the Guide that ask macOS for a permission, by the permission each reads.
const STEPS: readonly (readonly [step: string, permission: Permission])[] = [
    ['around/guide', 'login'],
    ['around/guide/notifications', 'notifications'],
    ['around/guide/local-network', 'local-network'],
];

async function step(page: string, permission: Permission, state: Granting): Promise<PageRead> {
    const engine = framed(
        asking().engine,
        apple,
        unknown,
        permitting(only(permission, state)).permitted,
    );
    return await readSettled(engine, page);
}

async function row(permission: string, read: Permissions): Promise<unknown[]> {
    const engine = framed(asking().engine, apple, unknown, permitting(read).permitted);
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
        [
            'around/guide/local-network',
            'local-network',
            'macOS asks it the first time Spwn reaches a machine',
        ],
    ] as const)(
        'the step %s read as not asked says so, and its Ask is open only where this window can ask',
        async (page, permission, ask) => {
            // Given - the permission of the step never asked
            const answer = await step(page, permission, 'not-asked');

            // Then - it says not asked; its Ask is open, says what asks it, or is not drawn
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

    test('ready says every permission granted once each was, and names what is missing otherwise', async () => {
        // Given - every permission granted, then Local Network denied
        const granted: Permissions = {
            'local-network': 'granted',
            login: 'granted',
            notifications: 'granted',
            'touch-id': 'granted',
        };
        const all = await readSettled(
            framed(asking().engine, apple, unknown, permitting(granted).permitted),
            'around/guide/ready',
        );
        const missing = await readSettled(
            framed(
                asking().engine,
                apple,
                unknown,
                permitting({ ...granted, 'local-network': 'denied' }).permitted,
            ),
            'around/guide/ready',
        );

        // Then - Ready is done in the first, and names Local Network in the second
        expect(badge(all)).toStrictEqual({ text: 'All granted', tone: 'ok' });
        expect(badge(missing)).toStrictEqual({ text: '1 missing', tone: 'warn' });
        expect(JSON.stringify(missing)).toContain(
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
        ['Local Network', 'local-network'],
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

    test('settings on a shell that reads no permission still says they are not read', async () => {
        // Given - a shell whose read answers nothing
        const engine = framed(asking().engine, apple, unknown, permitting(undefined).permitted);

        // Then - Permissions names the command that reads them
        expect(JSON.stringify(await readSettled(engine, 'around/settings'))).toContain(
            'The command spwn permissions list reads them.',
        );
    });
});
