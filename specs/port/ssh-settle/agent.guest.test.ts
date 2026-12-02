import { settled } from '@spwn/specs/systems';

import { agentCaseNames, askedAgent, expectedFor, expectedRun } from './__setup__/agent-cases.ts';
import type { Kind } from './__setup__/agent-cases.ts';
import { arranged } from './__setup__/arranged.ts';

const { oracle } = arranged();
const asked = {
    protocol: await askedAgent(oracle, 'protocol'),
    wire: await askedAgent(oracle, 'wire'),
};
const rows = (['wire', 'protocol'] as const).flatMap((kind) =>
    agentCaseNames.map((name) => [`${kind}: ${name}`, kind, name] as const),
);

// invariant: the Go agent's cases are asked by x/crypto's own client. The agent written on the agent's own wire passes
// all 18 and signs the two logins that are its to sign. The agent ssh2's `AgentProtocol` allows is given a handler that
// signs whatever it is asked, so that what fails is ssh2's and not a refusal of the handler: its two cases that bind a
// session fail on `agent: extension unsupported agent: failed to sign challenge`, since it answers every extension with a
// failure its caller never sees and is never asked to sign after it, and the case with no binding fails on the
// signature it gave. That is the finding that makes the link's agent its own code.
describe('agent.guest', () => {
    afterEach(settled);

    test.each(rows)('%s', (_, kind: Kind, name) => {
        // Given - the Go agent's case, asked by x/crypto's client of the agent of that kind

        // Then - the agent on its own wire passes it, and ssh2's own fails as the table says, word for word
        expect(asked[kind].cases.get(name)).toStrictEqual(expectedFor(kind, name));
    });

    test.each(['wire', 'protocol'] as const)(
        'the %s agent is asked the 18 cases of the Go test',
        (kind) => {
            // Given - the Go oracle's client asking each case of one agent

            // Then - all 18 answered, one line each
            expect([...asked[kind].cases.keys()]).toStrictEqual([...agentCaseNames]);
        },
    );

    test.each(['wire', 'protocol'] as const)('the %s agent ends the run as it must', (kind) => {
        // Given - the Go client's run against the agent of that kind

        // Then - it exits as the table says, after the signatures the table counts
        expect({ exit: asked[kind].exit, signatures: asked[kind].signatures }).toStrictEqual(
            expectedRun(kind),
        );
    });

    test('the cases that fail on ssh2 are the two that bind a session and the one with no binding, and no other', () => {
        // Given - the Go client's run against ssh2's AgentProtocol, whose handler signs
        const failed = [...asked.protocol.cases]
            .filter(([, seen]) => seen.verdict === 'FAIL')
            .map(([name]) => name);

        // Then - the first two fail on the extension, and the third on a signature the agent gave
        expect(failed.toSorted()).toStrictEqual(
            [...agentCaseNames.slice(0, 2), 'no binding is refused'].toSorted(),
        );
    });
});
