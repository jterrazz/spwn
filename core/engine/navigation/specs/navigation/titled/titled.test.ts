import { compose } from '../../../composition.ts';
import { asked, given, these } from '../__setup__/given.ts';

const dev = '{"label":"dev","mark":"blue","nested":true,"page":"machine/dev"}';
const back = '{"label":"All machines","page":"machine/overview"}';

describe('titled', () => {
    // invariant: the entry of a machine says the title it is given, the name the first run gave This Mac, and opens it
    // invariant: by its own name; a machine given none says its name (QA-FINAL-B's F3).
    test('the machine always there is labelled by the name it was given, and its entry still opens it by its own (F3)', async () => {
        // Given - a machine always there, the Mac itself, which the reader of titles knows as qaf-mini, beside dev
        const handlers = compose({
            ...given(these('mac', 'dev')),
            here: ['mac'],
            titled: async (_context, machine) =>
                await Promise.resolve(machine === 'mac' ? 'qaf-mini' : undefined),
        });
        const mac = '{"label":"qaf-mini","mark":"mac","nested":false,"page":"machine/mac"}';

        // When - the tree is read
        const [tree, error] = await asked(handlers, 'navigation.read', '');

        // Then - the Mac's entry and place say qaf-mini and open machine/mac; dev keeps its own name
        expect(error).toBeUndefined();
        expect(tree).toContain(`"machine":[{"entries":[${mac},${dev}],"title":"Machines"}`);
        expect(tree).toContain(`{"back":${back},"entry":${mac},"groups":`);
    });
});
