import { arms, checker, lacking } from './__setup__/brought.ts';
import { programsOf } from './__setup__/shell.ts';
import { closureOf, plugins, roles } from './__setup__/store.ts';
import type { Role } from './__setup__/store.ts';

// value: the tools a test looks for before it calls them, and does without.
const optional = (arm: string): readonly string[] =>
    [...arm.matchAll(/test -x "\$bin\/(?<name>[\w-]+)" \|\| return 0/gu)].map(
        ({ groups }) => groups?.name ?? '',
    );

// value: the checks a plugin answers with a program of its own, which the reading of that plugin covers.
const elsewhere: ReadonlySet<string> = new Set(
    [...plugins.values()].flatMap(({ checks = [] }) =>
        checks.filter(({ read = [] }) => read[0] !== 'job-check').map(({ name }) => name),
    ),
);

// invariant: a check of a role that is found nowhere is no check that calls nothing: the reading stops there.
function armOf(check: string): string {
    const arm = arms.get(check)?.trim() ?? '';
    if (arm === '' && !elsewhere.has(check)) {
        throw new Error(`the test of ${check} was not found in job-check`);
    }
    return arm;
}

// value: the tools of a role its declared checks call and its plugins do not bring.
const unmet = ({ checks, plugins: named }: Role): readonly string[] => {
    const functions = checker.slice(checker.indexOf('under() {'), checker.indexOf('works() {'));
    return Object.keys(checks).flatMap((check) =>
        lacking(programsOf(`${functions}\n${armOf(check)}`), closureOf(named))
            .filter((one) => !optional(armOf(check)).includes(one))
            .map((one) => `${check}: ${one}`),
    );
};

describe('roles', () => {
    // invariant: a role brings every program its own checks call on a machine that has just been made.
    test.each(roles.map((role) => [role.name, role] as const))(
        '%s brings what its checks call',
        (_name, role) => {
            // Given - a role, with the plugins it names and every one they require
            const missing = unmet(role);

            // Then - each program its checks call is one of theirs or the system's
            expect(missing).toStrictEqual([]);
        },
    );

    test('a check whose test is not found is an error and never a pass', () => {
        // Given - a role that expects a check job-check does not know
        const unknown = { checks: { 'no-such-check': 'ok' }, name: 'any', plugins: [] };

        // Then - it is not read as one that calls nothing
        expect(() => unmet(unknown)).toThrow('no-such-check');
    });
});
