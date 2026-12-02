import { settled } from '@spwn/specs/systems';

import { agentCaseNames, askedAgent, expectedFor } from './__setup__/agent-cases.ts';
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
// all 18 and signs the two logins that are its to sign; the agent ssh2's `AgentProtocol` allows fails exactly the two
// that need `session-bind@openssh.com`, since it answers every extension with a failure its caller never sees, and
// signs nothing. That failure is the finding that makes the link's agent its own code.
describe('agent.guest', () => {
    afterEach(settled);

    test.each(rows)('%s', (_, kind: Kind, name) => {
        // Given - the Go agent's case, asked by x/crypto's client of the agent of that kind

        // Then - the agent on its own wire passes it, and ssh2's own fails the two that bind a session
        expect(asked[kind].cases.get(name)).toBe(expectedFor(kind, name));
    });

    test.each(['wire', 'protocol'] as const)(
        'the %s agent is asked the 18 cases of the Go test',
        (kind) => {
            // Given - the Go oracle's client asking each case of one agent

            // Then - all 18 answered, one line each
            expect([...asked[kind].cases.keys()]).toStrictEqual([...agentCaseNames]);
        },
    );

    test('the agent on its own wire signs the two logins bound to a pinned guest and no other', () => {
        // Given - the Go client's run against the agent on its own wire

        // Then - it exits clean after two signatures
        expect({ exit: asked.wire.exit, signatures: asked.wire.signatures }).toStrictEqual({
            exit: 0,
            signatures: 2,
        });
    });

    test('the agent on ssh2 fails the two cases that bind a session, and signs nothing', () => {
        // Given - the Go client's run against ssh2's AgentProtocol
        const failed = [...asked.protocol.cases]
            .filter(([, verdict]) => verdict === 'FAIL')
            .map(([name]) => name);

        // Then - exactly those two fail, and nothing was signed
        expect({
            exit: asked.protocol.exit,
            failed,
            signatures: asked.protocol.signatures,
        }).toStrictEqual({
            exit: 1,
            failed: agentCaseNames.slice(0, 2),
            signatures: 0,
        });
    });
});
