import {
    button,
    component,
    content,
    dialog,
    disabled,
    enabled,
    field,
    within,
} from '@jterrazz/test';
import { describe, expect, test } from 'vitest';

import type { Composed } from '../../../../../application/fleet/composed.ts';
import { line } from '../../../../outbound/engine/fleet/__tests__/bench.ts';
import { module as libraryPage } from '../../pages/library/page.tsx';
import { Given } from '../giving.tsx';
import type { Giving } from '../giving.tsx';
import { libraryEngine } from './creating.ts';
import { WithEditor } from './given.tsx';

const file: Composed = {
    faults: [],
    file: 'web',
    others: [],
    packs: [],
    parents: [],
    plugins: [],
    scopes: { from: 'web', names: ['machines:manage'] },
    writable: true,
};
const read = (value: Composed): Giving => ({ at: 1, kept: false, kind: 'read', value });

const textOf = async (giving: Giving, later = false): Promise<string> => {
    const drawn = await component.render(<Given later={later} read={giving} />);
    return drawn.content.text;
};

describe('giving', () => {
    test('a file that is still being read is never said to be unreadable', async () => {
        // Given - a slow read, and one that failed
        const slow = await textOf({ kind: 'waiting' });
        const failed = await textOf({ kind: 'unread', said: 'no' });

        // Then - only the failure is told
        expect(slow).toBe('');
        expect(failed).toContain('could not read what this file lets its machines do');
    });

    test('what the press gives is named, and a press that only makes the machine says when it comes', async () => {
        // Given - a file that gives a scope, on both presses
        const [now, later] = [await textOf(read(file)), await textOf(read(file), true)];

        // Then - each says when
        expect(now).toContain('This click also gives it');
        expect(now).toContain('May create, change and delete machines');
        expect(later).toContain('Given once you review and apply the file');
    });

    test('no machine can be asked for before what its file gives was named', async () => {
        // Given - a file whose tools are told, and whose gifts are still being read
        const { engine, fleet } = libraryEngine('web', true);
        globalThis.history.replaceState(null, '', '#/library/web');
        const answer = {
            extends: [],
            file: 'web',
            others: [],
            packs: [],
            plugins: [],
            refused: [],
            scopes: { from: 'web', names: ['machines:manage'] },
            writable: true,
        };

        // When - the sheet is filled, then the file is read
        const before = { creations: 0 };
        await component.render(
            <WithEditor clock={() => 0} fleet={fleet} pages={[libraryPage]} tabs={[]} />,
            async (visitor) => {
                await visitor.click(button('Spawn this computer'));
                await visitor.fill(field('Name', { exact: false }), 'lab');
                await visitor.see(content('Reading the tools in this file…'));
                await visitor.see(disabled(button('Create only', { exact: false })));
                before.creations = engine.of('machines.create').length;
                for (const asked of engine.of('machinefile.show')) {
                    asked.tell(line({ answer }));
                }
                await visitor.see(
                    within(
                        dialog('New machine'),
                        content('May create, change and delete machines'),
                    ),
                );
                await visitor.see(enabled(button('Create only', { exact: false })));
            },
        );

        // Then - nothing was asked for meanwhile
        expect(before.creations).toBe(0);
    });
});
