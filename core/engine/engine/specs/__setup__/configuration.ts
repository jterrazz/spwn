import { background } from '../../../../kernel/confirmation/context.ts';
import type { Configuration } from '../../internal/application/gateway/configuration.ts';

// invariant: every adapter of Configuration passes this suite, the fake included. `open` answers a source with no
// file, or, written, one whose file holds the section `engine` with `hypervisor: stub`. No adapter reads a variable of
// the environment: the configuration is the file's alone.
export function configurationSuite(
    open: (written: boolean) => Promise<Configuration> | Configuration,
): void {
    test('no file is no section', async () => {
        const file = await (await open(false)).file(background());
        expect(file.size).toBe(0);
    });

    test('a file is its sections, each its keys as written', async () => {
        const file = await (await open(true)).file(background());
        expect([...file.keys()]).toEqual(['engine']);
        expect(file.get('engine')?.get('hypervisor')).toBe('stub');
    });

    test('no variable of the environment is read', async () => {
        const source = await open(false);
        expect(Object.keys(source)).toEqual(['file']);
    });
}
