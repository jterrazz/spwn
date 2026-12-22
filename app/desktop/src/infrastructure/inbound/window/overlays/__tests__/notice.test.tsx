import { component, heading } from '@jterrazz/test';
import { describe, expect, test } from 'vitest';

import { libraryOf } from '../../../../outbound/engine/fleet/documents.ts';
import { Tile } from '../../pages/library/card.tsx';
import { Head } from '../notice.tsx';

describe('notice', () => {
    test.each([
        ['Team web', { name: 'team-web', summary: 'Web' }],
        ['Our site', { name: 'team-web', summary: 'Web', title: 'Our site' }],
    ])('the sheet names %s and marks it as its Library card does', async (title, file) => {
        // Given - a shared Machinefile that names no icon
        const [entry] =
            libraryOf({
                sources: [{ source: 'team', kinds: [{ kind: 'machinefile', files: [file] }] }],
            }) ?? [];
        if (!entry) {
            throw new Error('Missing entry');
        }

        // Then - one name and one mark for the same file
        let marks: (string | undefined)[] = [];
        await component.render(
            <>
                <Tile entry={entry} />
                <Head entry={entry} />
            </>,
            async (visitor) => {
                await visitor.see(heading(title));
                marks = Array.from(document.querySelectorAll('.htile'), (one) => one.innerHTML);
            },
        );
        expect(marks).toHaveLength(2);
        expect(marks[1]).toBe(marks[0]);
    });
});
