import { capabilities } from './__setup__/capabilities.ts';

// value: what ssh2 offers on the runtime that runs it, held to what was found when it was chosen: `chacha20-poly1305`
// and the post-quantum exchange are missing, and everything else of the Go link's lists is there. It needs no guest.
describe('capabilities', () => {
    test.each(capabilities().map((each) => [each.name, each] as const))('%s', (_, each) => {
        // Given - ssh2 and node:crypto as this Bun runs them

        // Then - what they have is what the finding says
        expect(each).toMatchObject({ ok: true });
    });
});
