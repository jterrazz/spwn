import type { PageRead } from '@spwn/core/extension/display';
import { describe, expect, test } from 'vitest';

import { FOOT } from '../../../../application/navigation/state.ts';
import { rooted } from '../frame.tsx';
import { headedAs } from '../../../../application/navigation/state.ts';
import { asideOf } from '../over.tsx';

// value: Settings read under the tab picked, as the window reads it from the face of Settings.
function settingsUnder(picked: 'hypervisor' | 'permissions'): PageRead {
    return {
        document: {
            blocks: [],
            says: 'What runs the machines of this Mac · Tart',
            tabs: {
                options: [
                    { id: 'permissions', label: 'Permissions' },
                    { id: 'hypervisor', label: 'Hypervisor' },
                ],
                picked,
            },
        },
        kept: false,
        state: 'read',
    };
}

describe('over', () => {
    test('find says each page of the foot under what the top bar says it is under', () => {
        // Given - the pages of the foot, as Find lists them, with no space

        // When - Find says what each is under
        const said = FOOT.map((entry) => [entry.label, asideOf({ entry, space: undefined })]);

        // Then - Devices under This Mac, Permissions under Settings, each as the top bar roots it
        expect(said).toStrictEqual([
            ['Devices', 'This Mac'],
            ['Permissions', 'Settings'],
        ]);
        expect(FOOT.map((entry) => rooted(entry.page))).toStrictEqual(['This Mac', 'Settings']);
    });

    test('find says a page of a space under its space', () => {
        // Given - a page of the Agent space
        const entry = { label: 'Agents', mark: 'agent', nested: false, page: 'agent/agents' };

        // Then - it is said under Agent
        expect(asideOf({ entry, space: 'agent' })).toBe('Agent');
    });

    test("a page of the foot cut in tabs is headed by the tab picked: Settings' Hypervisor is never said Permissions", () => {
        // Given - Settings as the foot names it, and a page of a space, each read under a tab
        const settings = FOOT[1];
        const machine = {
            label: 'This Mac',
            mark: 'mac',
            nested: false,
            page: 'machine/mac:studio',
        };

        // When - each is headed
        const headed = [
            headedAs(settings, 'around/settings', settingsUnder('hypervisor'))?.label,
            headedAs(settings, 'around/settings', settingsUnder('permissions'))?.label,
            headedAs(machine, 'machine/mac:studio', settingsUnder('hypervisor'))?.label,
            headedAs(settings, 'around/settings', undefined)?.label,
        ];

        // Then - Settings by its tab, the page of a space by its entry, a page not read by its entry
        expect(headed).toStrictEqual(['Hypervisor', 'Permissions', 'This Mac', 'Permissions']);
    });
});
