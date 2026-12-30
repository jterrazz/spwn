import { component, heading } from '@jterrazz/test';
import { describe, expect, test } from 'vitest';

import { libraryOf } from '../../../../../outbound/engine/fleet/documents.ts';
import { Overlaying } from '../../../overlays/__tests__/given.tsx';
import { fixture } from '../../../tabs/extensions/__tests__/demo.ts';
import { drawn, heard } from '../../../tabs/extensions/__tests__/drawn.tsx';
import { Start } from '../../overview/start.tsx';
import { module } from '../page.tsx';
import { filterOf, matching, ordered } from '../shelved.ts';
import { identity } from '../title.ts';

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
                                name: '@spwn/reverse-engineer',
                                summary: 'Compare builds.',
                                icon: 'search',
                                system: 'linux',
                                accounts: { mail: 'vault:reference' },
                                sector: 'Dev',
                                tags: ['Dev', 'Binaries'],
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
// value: how many times a shelf says preview, by the proof of each of its files.
async function shelf(proofs: readonly string[]): Promise<number> {
    const files = proofs.map((proof, at) => ({
        name: `job-${String(at)}`,
        summary: 'A job',
        proof,
    }));
    const value =
        libraryOf({ sources: [{ source: 'spwn', kinds: [{ kind: 'machinefile', files }] }] }) ?? [];
    const route = { page: 'library', query: {} } as const;
    const result = await component.render(
        drawn(
            <Overlaying seen={[]}>
                <Page route={route} />
            </Overlaying>,
            {
                ...fixture('real'),
                library: (receive) => {
                    receive({ kind: 'read', at: 1, kept: false, value });
                    return () => undefined;
                },
            },
            heard(),
            route,
        ),
    );
    return result.html.text.match(/class="chip pv"/gu)?.length ?? 0;
}

describe('contents', () => {
    test.each(['Command post', 'Library'])(
        '%s keeps titles and proof with their sources',
        async (page) => {
            // Given - three same-named files including a shared source named proven
            const files =
                libraryOf({
                    sources: ['spwn', 'project', 'proven'].map((source) => ({
                        source,
                        kinds: [
                            {
                                kind: 'machinefile',
                                files: [
                                    {
                                        name: source === 'project' ? 'books' : `@${source}/books`,
                                        summary:
                                            source === 'project'
                                                ? 'Compile novels into EPUB'
                                                : 'Read books',
                                        proof: 'proven',
                                        ...(source === 'proven' ? { title: 'Reading room' } : {}),
                                    },
                                ],
                            },
                        ],
                    })),
                }) ?? [];
            const route = { page: 'library', query: {} } as const;
            const result = await component.render(
                drawn(
                    <Overlaying seen={[]}>
                        {page === 'Library' ? <Page route={route} /> : <Start library={files} />}
                    </Overlaying>,
                    {
                        ...fixture('real'),
                        library: (receive) => {
                            receive({ kind: 'read', at: 10, kept: false, value: files });
                            return () => undefined;
                        },
                    },
                    heard(),
                    route,
                ),
            );
            // Then - only the original earns the badge, and each action identifies its source
            expect(result.content.text).not.toContain('Bookkeeper');
            expect(result.content.text).toContain('Compile novels into EPUB');
            expect(result.html.text.match(/>Proven</gu)).toHaveLength(1);
            expect(result.content.text).toContain(
                page === 'Command post' ? 'From @proven' : 'Machinefiles from proven',
            );
            expect(
                Array.from(
                    result.html.text.matchAll(/aria-label="Spawn (?<target>[^"]+)"/gu),
                    (match) => match.groups?.target,
                ),
            ).toStrictEqual([
                'Books from @spwn',
                'Books from project',
                'Reading room from @proven',
            ]);
        },
    );

    test.each([
        ['@spwn/sdr', 'SDR'],
        ['web-dev', 'Web dev'],
        ['my_crm', 'My CRM'],
    ])('%s is called %s when no engine gives it a title', (name, title) => {
        // Given - a file with a name alone
        const entry = answers.find((one) => one.kind === 'machinefile');

        // Then - words, or the initials they are
        expect(entry && identity({ ...entry, name }).title).toBe(title);
    });

    test('search finds a job by its displayed name', () => {
        // Given - the words from the reverse engineer card
        const hits = answers.filter(matching(filterOf({ q: 'reverse engineer' })));
        // Then - the exact Machinefile is the one offered
        expect(hits.map((one) => one.id)).toStrictEqual(['@spwn/reverse-engineer']);
    });

    test('a project Machinefile leads with its job name and keeps the file name', async () => {
        // Given - the webdev file from the project
        const route = { page: 'machinefile', id: 'webdev' } as const;
        const result = await component.render(
            drawn(
                <Overlaying seen={[]}>
                    <Page route={route} />
                </Overlaying>,
                fixture('real'),
                heard(),
                route,
            ),
        );
        // Then - one prominent job title, its exact file under the details
        expect(result.html.text).toMatch(/<h1[^>]*>Webdev<\/h1>/u);
        expect(result.html.text).toContain('<dd class="mono">webdev</dd>');
    });

    test('reads optional service names and proof independently', () => {
        // Given - a job with a service and a job that says little
        const files = ordered(answers);
        // Then - safe metadata, no reference or inferred proof
        expect(files[0]).toMatchObject({
            accounts: [['mail', 'mail']],
            icon: 'search',
            system: 'linux',
            proof: 'preview',
            tags: ['Dev', 'Binaries'],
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
        const route = { page: 'machinefile', id: '@spwn/reverse-engineer' } as const;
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
                await visitor.see(heading('Reverse engineer'));
            },
        );
        // Then - the promise first, what it needs, then its name and proof on demand
        expect(result.content.text).toMatch(
            /Reverse engineer\s+Compare builds\.\s+Spawn this computer\s*Linux[\s\S]*For your own work\s+It can use Mail\./u,
        );
        expect(result.html.text).toMatch(
            /File and details[\s\S]*@spwn\/reverse-engineer<\/dd>[\s\S]*Preview, no verified run yet/u,
        );
        expect(result.html.text.match(/>Reverse engineer</gu)).toHaveLength(1);
        expect(result.content.text).not.toContain('vault:');
    });

    test.each([
        [
            'its skills',
            [{ name: 'code-review', summary: 'Review a change.' }],
            /What it can do\s+Review a change\./u,
        ],
        ['what it names', [], /What it comes with\s+Age\s*Install age/u],
    ])('a job shows %s', async (_, skills, says) => {
        // Given - what the engine says of one job
        const route = { page: 'machinefile', id: '@spwn/reverse-engineer' } as const;
        const about = {
            names: ['age', 'unknown'],
            sample: 'Compares two builds.',
            skills,
            waits: ['claude'],
        };
        const result = await component.render(
            drawn(
                <Overlaying seen={[]}>
                    <Page route={route} />
                </Overlaying>,
                {
                    ...fixture('real'),
                    about: () => (receive) => {
                        receive({ kind: 'read', at: 1, kept: false, value: about });
                        return () => undefined;
                    },
                    library: (receive) => {
                        receive({ kind: 'read', at: 1, kept: false, value: answers });
                        return () => undefined;
                    },
                },
                heard(),
                route,
            ),
            async (visitor) => {
                await visitor.see(heading('Works right away'));
            },
        );

        // Then - real lines, the account its work waits for, and no name nobody can explain
        expect(result.content.text).toMatch(says);
        expect(result.content.text).toContain('Compares two builds. No account needed.');
        expect(result.content.text).toContain('Sign in to Claude once it is ready.');
        expect(result.content.text).not.toContain('unknown');
    });

    test('a shelf of previews says so once above its cards', async () => {
        // Given - two jobs nobody ran yet, then one of them proven
        // Then - one sign for all, and each its own once they differ
        await expect(shelf(['preview', 'preview'])).resolves.toBe(1);
        await expect(shelf(['preview', 'preview', 'proven'])).resolves.toBe(2);
    });
});
