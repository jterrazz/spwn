import { bind } from '../../call/call.ts';
import { refused } from '../../failure/failure.ts';
import { Mode } from '../../failure/mode.ts';
import { wire } from '../../schema/schema.ts';
import { skill } from '../generator.ts';

const nobody = new Mode({
    code: 'specimen.nobody',
    repair: 'name someone',
    type: refused,
    when: 'the name is empty',
});

const greet = bind(
    {
        answers: wire.any(),
        errors: [nobody],
        example: 'specimen greet ada --voice loud',
        inputs: {
            name: { help: 'who is greeted', how: 'argument' },
            voice: { help: 'how it is said', how: 'flag' },
        },
        mark: 'reads',
        name: 'specimen.greet',
        summary: 'Greet someone.',
    },
    async () => await Promise.resolve({}),
);

const wanted =
    '---\nname: specimen\ndescription: A brick to greet with.\n---\n\n# specimen\n\nA brick to greet with.\n\n' +
    'Every command takes `--json` to answer a document; a failure carries its code, its exit status and its repair.\n\n' +
    '## specimen greet\n\nGreet someone.\n\n```sh\ndemo specimen greet ada --voice loud\n```\n\n' +
    'Usage: `demo specimen greet <name> [--voice <voice>] [--json]`\n\n' +
    '- `<name>`: who is greeted\n- `--voice`: how it is said\n\nWhen it fails:\n\n' +
    '- `specimen.nobody` (refused, exit 2): the name is empty. Repair: name someone.\n';

describe('skill', () => {
    test('testTheSkillIsBuiltFromTheDeclarations', () => {
        // Given - a brick that declares one call, with an argument, a flag and a failure

        // Then - its skill is built from the declarations the command is derived from
        expect(skill('demo', 'specimen', 'A brick to greet with.', [greet.meta()])).toBe(wanted);
    });
});
