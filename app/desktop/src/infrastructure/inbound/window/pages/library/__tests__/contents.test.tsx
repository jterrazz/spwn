import { component, heading } from '@jterrazz/test';
import { describe, expect, test } from 'vitest';

import { libraryOf } from '../../../../../outbound/engine/fleet/documents.ts';
import { Overlaying } from '../../../overlays/__tests__/given.tsx';
import { fixture } from '../../../tabs/extensions/__tests__/demo.ts';
import { drawn, heard } from '../../../tabs/extensions/__tests__/drawn.tsx';
import { module } from '../page.tsx';
import { ordered } from '../shelved.ts';

const { Page } = module;
const answers =
    libraryOf({
        sources: [
            {
                source: 'spwn',
                kinds: [
                    { kind: 'image', files: [{ name: 'ubuntu', summary: 'Image' }] },
                    { kind: 'plugin', files: [{ name: 'age', summary: 'Install age' }] },
                    {
                        kind: 'machinefile',
                        files: [
                            {
                                name: '@spwn/customer-support',
                                summary: 'The help desk.',
                                icon: 'headset',
                                system: 'linux',
                                accounts: { mail: 'vault:reference' },
                                sector: 'Support',
                                tags: ['Support', 'browser'],
                                proof: 'preview',
                            },
                            {
                                name: 'another',
                                summary: 'No details',
                                system: 'other',
                                proof: 'unknown',
                            },
                        ],
                    },
                ],
            },
        ],
    }) ?? [];
describe('contents', () => {
    test('reads optional service names and proof independently', () => {
        // Given - a job with a service and a legacy file
        const files = ordered(answers);
        // Then - safe metadata, no reference or inferred proof
        expect(files[0]).toMatchObject({
            accounts: [['mail', 'mail']],
            icon: 'headset',
            system: 'linux',
            proof: 'preview',
            tags: ['Support', 'browser'],
        });
        expect(JSON.stringify(files)).not.toContain('vault:');
        expect(files[1]?.proof).toHaveProperty('unserved');
        expect(files.map((one) => one.kind)).toStrictEqual([
            'machinefile',
            'machinefile',
            'plugin',
            'image',
        ]);
    });

    test('shows what the job declares alongside its exact file', async () => {
        // Given - a named entry in the Library
        const route = { page: 'machinefile', id: '@spwn/customer-support' } as const;
        const fleet = fixture('real');
        const result = await component.render(
            drawn(
                <Overlaying seen={[]}>
                    <Page route={route} />
                </Overlaying>,
                {
                    ...fleet,
                    library: (receive) => {
                        receive({ kind: 'read', at: 1, kept: false, value: answers });
                        return () => undefined;
                    },
                },
                heard(),
                route,
            ),
            async (visitor) => {
                await visitor.see(heading('@spwn/customer-support'));
            },
        );
        // Then - title, requirements and explicit evidence
        expect(result.content.text).toMatch(
            /Customer support[\s\S]*Linux[\s\S]*Connect mail[\s\S]*browser[\s\S]*Preview/u,
        );
        expect(result.content.text).not.toContain('vault:');
    });
});
