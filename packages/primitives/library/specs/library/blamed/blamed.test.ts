import { background } from '@spwn/core/kernel/confirmation/context';

import { changing, world } from '../../../__tests__/library/world.ts';

const context = background();
const wanting = (name: string): string => `plugins: no manager could install @fleet/${name} on it`;

describe('blamed', () => {
    test.each([
        ['brought by the change is named in the file it is made in', 'added', '@fleet/web'],
        ['the parent hid behind the first is named in the parent', 'hidden', '@fleet/base'],
    ])('a fault %s', async (_what, name, holder) => {
        // Given - a file that takes from its parent a list with a plugin that is nowhere, beside another
        const { fleet, library } = world({
            verdict: (file, raw) => {
                const isOwn = raw?.includes('plugins:') === true;
                const from = isOwn ? file : '@fleet/base';
                return {
                    given: new Map([['plugins', { document: '["gone","hidden"]', file: from }]]),
                    reached: [],
                    refused: [isOwn ? wanting(name) : wanting('gone')],
                };
            },
        });
        const before = fleet.text('machinefiles/web.yaml');

        // When - the file takes a copy of the list, the first plugin dropped and one added
        const change = { add: ['@spwn/git'], drop: ['@fleet/gone'], own: 'true' };
        const made = library.change(context, changing('@fleet/web', change));

        // Then - the one to repair is the file that gives the fault, and nothing is written
        await expect(made).rejects.toThrow(`${holder}: ${wanting(name)}`);
        expect(fleet.text('machinefiles/web.yaml')).toBe(before);
    });

    test.each(['protected', 'spwn'])(
        'a change of parent that moves `%s` of a file built on the one changed is refused',
        async (key) => {
            // Given - a file built on the one that changes, whose right goes with the old parent
            const seen: string[] = [];
            const { fleet, library } = world({
                verdict: (file) => {
                    seen.push(file);
                    const isBefore = seen.filter((one) => one === '@fleet/web').length === 1;
                    return file === '@fleet/web' && isBefore
                        ? {
                              given: new Map([[key, { document: 'true', file: '@fleet/old' }]]),
                              reached: [],
                              refused: [],
                          }
                        : undefined;
                },
            });
            const text = 'kind: machinefile\nsummary: Other.\n';
            fleet.files.set('machinefiles/other.yaml', new TextEncoder().encode(text));
            const before = fleet.text('machinefiles/base.yaml');

            // When - the one it builds on is given another parent
            const change = changing('@fleet/base', { extends: '@fleet/other' });
            const made = library.change(context, change);

            // Then - the file whose right would move is named, and nothing is written
            await expect(made).rejects.toThrow(
                `@fleet/web: \`${key}\` would no longer be what @fleet/old gives`,
            );
            expect(fleet.text('machinefiles/base.yaml')).toBe(before);
        },
    );
});
