import { background } from '../../../../../kernel/confirmation/context.ts';
import { fleet } from './__setup__/fleet.ts';

async function hidden(): Promise<void> {
    const { mac, values, files, memory } = fleet();
    files.set('lab', '{"private":"from-file"}');
    const refused = [];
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
    expect(refused).toStrictEqual(Array.from({ length: 4 }, () => 'setting.bad-level: private'));
    expect(all[1]).not.toContain('private');
    expect(all[1]).not.toContain('from-file');
    expect([rows, landed]).toStrictEqual([[], ['', false]]);
}

async function visible(): Promise<void> {
    const { mac, values } = fleet();
    const result = await mac.command('settings', 'set', 'public', 'open', '--all');
    const landed = await values.get('dev', 'public');
    expect([result[0], landed]).toStrictEqual([0, ['open', true]]);
}
describe('visibility', () => {
    test('an accepting effect cannot publish its hidden declaration', hidden);

    test('a public effect needs no declaration', visible);
});
