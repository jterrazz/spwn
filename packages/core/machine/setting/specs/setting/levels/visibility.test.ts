import { background } from '../../../../../kernel/confirmation/context.ts';
import { fleet } from '../../../__tests__/setting/fleet.ts';
import { Library } from '../../../internal/infrastructure/library/library.ts';

async function hidden(): Promise<void> {
    // Given - a private setting is declared in a guest file
    const { mac, values, files, memory } = fleet();
    files.set('lab', '{"private":"from-file"}');
    const refused = [];

    // When - try reading and writing the private name through each public route
    for (const args of [
        ['set', 'private', 'one', '--all'],
        ['set', 'private', 'two', '--with-machines'],
        ['refresh', 'private'],
        ['levels', 'private'],
    ]) {
        const result = await mac.command('settings', ...args);
        refused.push(result[2]);
    }
    const all = await mac.command('settings', 'levels');
    const rows = await memory.all(background());
    const landed = await values.get('dev', 'private');

    // Then - the value stays out of the public listing, stored records and guest settings
    expect(refused).toStrictEqual(Array.from({ length: 4 }, () => 'setting.bad-level: private'));
    expect(all[1]).not.toContain('private');
    expect(all[1]).not.toContain('from-file');
    expect([rows, landed]).toStrictEqual([[], ['', false]]);
}

async function visible(): Promise<void> {
    // Given - a public effect has no corresponding declaration
    const { mac, values } = fleet();
    const result = await mac.command('settings', 'set', 'public', 'open', '--all');
    const landed = await values.get('dev', 'public');

    // Then - the shared command still applies its value to dev
    expect([result[0], landed]).toStrictEqual([0, ['open', true]]);
}
describe('visibility', () => {
    test('levels reads every plugin once and checks again on the next request', async () => {
        // Given - two settings in one editable manifest
        let reads = 0;
        let name = 'timezone';
        const declarations = new Library({
            plugins: async () => await Promise.resolve(['system']),
            plugin: async () => {
                reads += 1;
                const text = `kind: plugin\nsummary: System.\nsettings:\n  - {name: ${name}, summary: Clock., values: []}\n  - {name: hostname, summary: Host., values: []}\n`;
                return await Promise.resolve([new TextEncoder().encode(text), true] as const);
            },
        });
        const { mac, opened } = fleet('dev', undefined, declarations);
        const first = await mac.command('settings', 'levels');
        name = 'zone';
        const second = await mac.command('settings', 'levels');

        // Then - changes are visible without repeating the scan for each name
        expect(first[1]).toContain('"name":"timezone"');
        expect(second[1]).toContain('"name":"zone"');
        expect(second[1]).not.toContain('"name":"timezone"');
        expect(reads).toBe(2);
        expect(opened).toStrictEqual(['This Mac', 'dev', 'lab', 'This Mac', 'dev', 'lab']);
    });

    test('an accepting effect cannot publish its hidden declaration', hidden);

    test('a public effect needs no declaration', visible);
});
