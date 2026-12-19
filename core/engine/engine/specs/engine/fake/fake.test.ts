import { background } from '../../../../../kernel/confirmation/context.ts';
import type {
    Configuration,
    Sections,
} from '../../../internal/application/gateway/configuration.ts';

// value: a configuration held in memory: the sections a file would hold.
function heldConfiguration(sections: Sections): Configuration {
    return { file: async () => await Promise.resolve(sections) };
}

describe('fake', () => {
    test('testTheFakeHoldsAConfiguration', async () => {
        // Given - a fake that holds no file, and one that holds the section `engine` with `hypervisor: stub`
        const none = heldConfiguration(new Map());
        const written = heldConfiguration(new Map([['engine', new Map([['hypervisor', 'stub']])]]));

        // When - each is read
        const nothing = await none.file(background());
        const sections = await written.file(background());

        // Then - no file is no section, a file is its sections each its keys as written, and no variable is read
        expect(nothing.size).toBe(0);
        expect(sections.get('engine')?.get('hypervisor')).toBe('stub');
        expect(Object.keys(none)).toStrictEqual(['file']);
    });
});
