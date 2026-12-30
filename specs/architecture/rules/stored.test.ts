import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import { unread } from '../../../packages/core/machine/overview/__tests__/overview/checked.ts';
import { askedOf } from '../../../packages/core/machine/overview/internal/application/check.ts';
import { document } from '../../../packages/core/plugin/manifest.ts';

const folder = join(import.meta.dir, '../../../store/machines/plugins');
const signIns = join(
    import.meta.dir,
    '../../../packages/extensions/machines/accounts/store/sign-in',
);

// value: every check of a plugin of the store that names its own read, by its name.
function namingTheirRead(): readonly { readonly name: string; readonly said: string }[] {
    return readdirSync(folder)
        .filter((file) => file.endsWith('.yaml'))
        .flatMap((file) => {
            const [read] = document.parse('manifest', readFileSync(join(folder, file), 'utf8'));
            return (read?.checks ?? []).filter((check) => check.read !== undefined);
        })
        .map((check) => {
            const asked = askedOf(check);
            return {
                name: check.name,
                said:
                    asked === undefined
                        ? `${check.name}: it is not asked`
                        : unread(asked, check.name),
            };
        });
}

describe('stored', () => {
    // invariant: a check of the store that names its read is run on the fake machines before it ships: each state its
    // tool prints is read as a value of its own, so a read whose words change, or a value whose text the tool never
    // prints, is red here and never a row a machine cannot read.
    test('every check of the store that names its read reads each state of its tool as a value of its own', () => {
        // Given - the checks of the store that name their read
        const checks = namingTheirRead();

        // When - each is run on the fake machines
        const said = checks.map((check) => check.said).filter((one) => one !== '');

        // Then - each reads every state, and they are the checks the store reads by words of its own
        expect(said).toStrictEqual([]);
        expect(checks.map((check) => check.name).toSorted()).toStrictEqual([
            'analysis-ready',
            'browser-ready',
            'claude-auth',
            'clock-synced',
            'compiler-ready',
            'docker-daemon',
            'duckdb-answers',
            'encoder-ready',
            'ffmpeg',
            'filevault',
            'fonts',
            'fonts-ready',
            'formats-ready',
            'gatekeeper',
            'github-auth',
            'hyperframes-doctor',
            'hyperframes-telemetry',
            'jupyter-kernel',
            'ocr-ready',
            'providers-ready',
            'rea-ready',
            'rea-skill-ready',
            'sip',
            'spreadsheet-ready',
        ]);
    });

    // invariant: a row serves the key of a service and never a command, so every key a stored check names is an entry
    // the accounts ship, and one that asks its questions at a terminal, which the window opens.
    test('every sign-in a stored check names is a service of the accounts, and one of them is held at a terminal', () => {
        // Given - the checks of the store that name a sign-in
        const named = readdirSync(folder)
            .filter((file) => file.endsWith('.yaml'))
            .flatMap((file) => {
                const [read] = document.parse('manifest', readFileSync(join(folder, file), 'utf8'));
                return (read?.checks ?? []).flatMap((check) =>
                    check['sign-in'] === undefined ? [] : [`${check.name}: ${check['sign-in']}`],
                );
            });

        // Then - each names an entry of the accounts, and a terminal is asked for by Claude alone
        const services = readdirSync(signIns);
        const terminal = services
            .filter((file) => /^terminal: true$/mu.test(readFileSync(join(signIns, file), 'utf8')))
            .map((file) => file.replace(/\.yaml$/u, ''));
        expect(named.toSorted()).toStrictEqual(['claude-auth: claude', 'github-auth: gh']);
        expect(
            named.filter((one) => !services.includes(`${one.split(': ')[1] ?? ''}.yaml`)),
        ).toStrictEqual([]);
        expect(terminal).toStrictEqual(['claude']);
    });
});
