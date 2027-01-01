import { background } from '@spwn/core/kernel/confirmation/context';
import { held as failure } from '@spwn/core/kernel/failure/failure';

import { changing, world } from '../../../__tests__/library/world.ts';
import { notUndone } from '../../../contract/changing.ts';
import { ForeignError } from '../../../contract/ports.ts';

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

    test('a fault there before, which the first one hid, is named where it came from', async () => {
        // Given - a file whose parent gives a list, and two faults of it, one about a plugin the list does not name
        const { library } = world({
            verdict: (file, raw) => {
                const isOwn = raw?.includes('plugins:') === true;
                const from = isOwn ? file : '@fleet/base';
                return {
                    given: new Map([['plugins', { document: '["gone"]', file: from }]]),
                    reached: [],
                    refused: isOwn ? [wanting('deep')] : [wanting('gone'), wanting('deep')],
                };
            },
        });

        // When - the file takes a copy of the list, with one plugin more
        const made = library.change(
            context,
            changing('@fleet/web', { add: ['@spwn/git'], own: 'true' }),
        );

        // Then - the parent is the file to repair
        await expect(made).rejects.toThrow(`@fleet/base: ${wanting('deep')}`);
    });

    test.each([
        [
            'that no list names is named in both files',
            '["tools-base"]',
            '@fleet/web or @fleet/base',
        ],
        ['the new list names is named in the file changed', '["lost"]', '@fleet/web'],
    ])('a fault inside a pack %s', async (_what, document, holders) => {
        // Given - a parent that lists a pack that is nowhere, and a fault in a pack, seen once that one is gone
        const inside = 'packs: a plugin it requires is held by no source: @fleet/lost';
        const { library } = world({
            verdict: (file, raw) => {
                const isOwn = raw?.includes('packs:') === true && file === '@fleet/web';
                return {
                    given: new Map([
                        [
                            'packs',
                            isOwn
                                ? { document, file }
                                : { document: '["tools-base"]', file: '@fleet/base' },
                        ],
                    ]),
                    reached: [],
                    refused: [isOwn ? inside : 'packs: no source holds @fleet/void'],
                };
            },
        });

        // When - the file takes a copy of the list, with one pack more
        const made = library.change(
            context,
            changing('@fleet/web', { add: ['@spwn/agent-ready'], own: 'true' }),
        );

        // Then - every file that may hold it is said
        await expect(made).rejects.toThrow(`: ${holders}: ${inside}`);
    });

    test('a change cut short with two texts left is said so, with where they are', async () => {
        // Given - a folder that cannot put the old text back
        const torn = new ForeignError('dev.yaml holds the change', 'crossed');
        const { library } = world({ torn });

        // When - a file of it is changed
        const change = changing('dev', { memory: '8G' });
        const why: unknown = await library.change(context, change).catch((error: unknown) => error);

        // Then - it is that refusal, and no other of the disk
        expect(failure(why)?.mode).toBe(notUndone);
        expect(String(why)).toContain('dev.yaml holds the change');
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
