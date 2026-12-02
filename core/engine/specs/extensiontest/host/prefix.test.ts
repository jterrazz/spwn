import { validate } from '../../../host/host.ts';
import { example } from '../__fixtures__/example.ts';

describe('prefix', () => {
    test('testAnExtensionCommandsItsOwnNounAlone: a command of a call under another noun, or of a word with no verb, is refused when the program is composed, written or owed alike, and its own noun is held', () => {
        // Given - the example as it is, then with a command of another noun or of no verb, then of its own noun
        const asItIs = validate(example());
        const others = ['machines.wake', 'examples.read', 'example', 'example.'].map((call) => {
            const e = example();
            return (
                validate({
                    ...e,
                    commands: [...(e.commands ?? []), { call, on: 'machine', refuses: [] }],
                })?.message ?? ''
            );
        });
        const e = example();
        const own = validate({
            ...e,
            commands: [...(e.commands ?? []), { call: 'example.owed', on: 'machine', refuses: [] }],
        });

        // Then - the example and its own noun are held, every other command refused
        expect(asItIs).toBeUndefined();
        expect(
            others.map((said) => said.includes('an extension commands its own noun alone')),
        ).toStrictEqual([true, true, true, true]);
        expect(own).toBeUndefined();
    });
});
