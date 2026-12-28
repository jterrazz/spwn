import { checkDeclared, declarations } from '../../../__tests__/schema/provision/cases.ts';
import type { Ledger } from '../../../__tests__/schema/provision/cases.ts';

describe('cases', () => {
    test('testDeclarationsCannotHideAnotherStateOrAnUnknownClaim', () => {
        // Given - one reason missing, an unknown claim and two conflicting states
        const ledger: Ledger = {
            declared: declarations(
                'permissions: ""\nunknown: unused\nservice: unused\napp.bundle: unused',
            ),
            owed: ['permissions effect', 'service effect', 'app.bundle effect'],
            pending: ['app.bundle effect'],
            proved: new Map([['service effect', 'provided']]),
            shrunk: [],
            unowed: [],
            unproved: [],
            untrue: [],
        };
        checkDeclared(ledger);

        // Then - every collision and every missing reason is a rule violation
        expect(ledger.unowed).toStrictEqual([
            'packages/core/plugin/specs/schema/no-consumer.yaml: check the declaration and reason for permissions effect',
            'packages/core/plugin/specs/schema/no-consumer.yaml: check the declaration and reason for unknown effect',
        ]);
        expect(ledger.shrunk).toStrictEqual([
            'packages/core/plugin/specs/schema/no-consumer.yaml: service effect is also proved or pending',
            'packages/core/plugin/specs/schema/no-consumer.yaml: app.bundle effect is also proved or pending',
        ]);
    });
});
