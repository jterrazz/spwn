import { existsSync, mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';

import { packageData } from '../../../case/own.ts';
import type { Standing } from '../../../double/src/asked.ts';
import { attesting } from '../../../double/src/attesting.ts';
import type { Host } from '../../../double/src/attesting.ts';
import { settled } from '../../../double/src/settle.ts';
import { committed, git } from './__setup__/committed.ts';

const supervised = join(import.meta.dir, '__setup__/supervised.ts');
const file = 'programs/true/cases/answers.spec.yaml';
const signed = 'programs/git/cases/include.spec.yaml';

// value: a throwaway Linux guest with nothing missing, asked for one case.
const ready: Standing = {
    administrator: false,
    committed: true,
    has: () => true,
    left: [],
    listens: 'nowhere',
    locks: false,
    made: undefined,
    marker: 'tmp-bench3 throwaway guest, marked for T0-KIT by amendment 10, 2026-12-01\n',
    request: `${file}\n`,
    system: 'ubuntu-24.04',
};

// value: a computer that writes down each thing it is asked, and whose programs all answer nothing.
function computer(): Host & { readonly asked: string[] } {
    const asked: string[] = [];
    return {
        asked,
        home: ({ files }) => {
            asked.push(`home of ${String(Object.keys(files).length)}`);
            return {
                ask: (program) => {
                    asked.push(program);
                    return { exit: 0, stderr: '', stdout: '' };
                },
                remove: () => {
                    asked.push('removed');
                },
            };
        },
        marks: () => {
            asked.push('marks');
            return {
                at: '2026-12-02T10:00:00Z',
                host: 'guest',
                image: 'tmp-bench3',
                release: 'Ubuntu 24.04.5 LTS',
                runner: '0'.repeat(40),
            };
        },
    };
}

function refused(change: Partial<Standing>): readonly string[] {
    const host = computer();
    const { missing, rows } = attesting(packageData(), { ...ready, ...change }, host);
    return [...missing, ...host.asked.map((one) => `asked ${one}`), rows].filter(Boolean);
}

describe('asked', () => {
    afterEach(settled);

    test('a guest with nothing missing runs each case in a home of its own and leaves its row', () => {
        // Given - two cases asked for, the second starting from files
        const host = computer();
        const request = `${file}\n${signed}\n`;
        const done = attesting(packageData(), { ...ready, request }, host);

        // Then - each had its home, taken away after it, and the first, which agrees, has the one row
        expect(done.missing).toStrictEqual([]);
        expect(host.asked.filter((one) => /^(?:home|removed)/u.test(one))).toStrictEqual([
            'home of 0',
            'removed',
            'home of 2',
            'removed',
        ]);
        expect(done.rows.match(/^- case: .*$/gmu)).toStrictEqual([`- case: ${file}`]);
        expect(done.findings.length).toBeGreaterThan(0);
    });

    test('a marker that is missing, not a throwaway guest’s or of another system is refused, and nothing is asked', () => {
        // Given - a guest that lacks nothing but its marker or its system, and the marker of the Mac of the tour
        const tour = 'tour-mac throwaway guest, marked for T0-KIT by amendment 10, 2026-12-23\n';

        // Then - each is named, and the computer was asked nothing
        expect([
            refused({ marker: undefined }),
            refused({ marker: 'my own computer\n' }),
            refused({ system: 'macos' }),
            refused({ marker: tour, system: 'macos' }).filter((one) => one.startsWith('marker')),
            refused({ marker: tour }),
            refused({ marker: tour.replace('tour-mac', 'tour-mac2'), system: 'macos' }),
            refused({ system: undefined }).slice(0, 1),
        ]).toStrictEqual([
            [
                'marker: /var/tmp/spwn-proof-guest is not there: a real run is made on a throwaway guest alone',
            ],
            ['marker: /var/tmp/spwn-proof-guest does not name a throwaway guest'],
            ['marker: it names tmp-bench3, a guest of ubuntu-24.04, and this is macos'],
            [],
            ['marker: it names tour-mac, a guest of macos, and this is ubuntu-24.04'],
            ['marker: /var/tmp/spwn-proof-guest does not name a throwaway guest'],
            ['system: this is neither macOS nor Ubuntu 24.04'],
        ]);
    });

    test('a request that is missing or names no case is refused, and so is what an earlier run left', () => {
        // Given - a guest that lacks nothing but a case to run, and one that ran before

        // Then - no case is never a success, and an old answer is never taken for a new one
        expect([
            refused({ request: undefined }),
            refused({ request: ' \n\n' }),
            refused({ left: ['rows.yaml'] }),
        ]).toStrictEqual([
            ['request: .artifacts/attest/ask.txt is not there, write a case a line in it'],
            ['request: it names no case'],
            ['output: rows.yaml is left from an earlier run, remove it'],
        ]);
    });

    test('a case that is unknown, asked twice, of another system, or without its program or service is refused', () => {
        // Given - one request for each
        const mac = 'programs/uname/cases/name-on-darwin.spec.yaml';
        const served = 'programs/ss/cases/loopback.spec.yaml';

        // Then - each case is named with what it lacks
        expect([
            refused({ request: 'programs/true/cases/none.spec.yaml' }),
            refused({ request: `${file}\n${file}` }),
            refused({ request: mac }),
            refused({ has: () => false }),
            refused({ request: served }),
        ]).toStrictEqual([
            ['case: programs/true/cases/none.spec.yaml is no case of the emulator'],
            [`case: ${file} is asked twice`],
            [`case: ${mac} is no case of ubuntu-24.04`],
            [`case: ${file} needs the program true, which is not installed`],
            [`case: ${served} starts from a service or a state this runner does not supply`],
        ]);
    });

    test('a guest lays a listener at its loopback alone, and the lock of a machine where it can', () => {
        // Given - a Mac guest that lays both, and a case of each: the loopback, every interface, a lock
        const guest = {
            listens: 'loopback',
            locks: true,
            marker: 'tour-mac throwaway guest, marked for T0-KIT by amendment 10, 2026-12-23\n',
            system: 'macos',
        } as const;
        const loopback = 'programs/lsof/cases/listening.spec.yaml';
        const everywhere = 'programs/lsof/cases/every-interface.spec.yaml';
        const lock = 'programs/tart/cases/held-list.spec.yaml';
        const why = 'starts from a service or a state this runner does not supply';

        // Then - the loopback and the lock are laid, and an address the guest is reached at is not
        expect([
            refused({ ...guest, request: `${loopback}\n${lock}` }).filter((one) =>
                one.startsWith('case:'),
            ),
            refused({ ...guest, request: everywhere }),
            refused({ ...guest, locks: false, request: lock }),
            refused({ ...guest, listens: 'nowhere', request: loopback }),
        ]).toStrictEqual([
            [],
            [`case: ${everywhere} ${why}`],
            [`case: ${lock} ${why}`],
            [`case: ${loopback} ${why}`],
        ]);
    });

    test('a container the run made for itself needs no marker, and may start the listeners of a case alone', () => {
        // Given - a container, a case that starts from a listener, and one that starts from a state
        const made = { listens: 'anywhere', made: 'ubuntu:24.04', marker: undefined } as const;
        const listening = 'programs/ss/cases/loopback.spec.yaml';
        const given = 'programs/df/cases/root-seeded-on-darwin.spec.yaml';

        // Then - the first runs, and the state is still refused
        expect([
            refused({ ...made, request: listening }).some((one) => one.startsWith('case:')),
            refused({ ...made, request: given, system: 'macos' }),
        ]).toStrictEqual([
            false,
            [`case: ${given} starts from a service or a state this runner does not supply`],
        ]);
    });

    test('an administrator, a case that needs one, and a runner no commit holds are refused', () => {
        // Given - a case run behind sudo
        const root = 'programs/sudo/cases/apt-get-install-of-a-held-package.spec.yaml';

        // Then - none reaches a program
        expect([
            refused({ administrator: true }),
            refused({ request: root }),
            refused({ committed: false }),
        ]).toStrictEqual([
            ['caller: a real run is never made as the administrator'],
            [`case: ${root} needs the administrator, whom a real run never asks for`],
            ['runner: no commit holds packages/test as it is here'],
        ]);
    });

    test('a file git ignores beside the cases, and a repository the caller names, are no way around the commit', () => {
        // Given - a repository whose package is committed, then the same with an ignored file in a fixture
        const at = mkdtempSync(join(tmpdir(), 'committed-'));
        const held = join(
            at,
            'packages/test/systems/programs/rm/cases/__fixtures__/held/notes.txt',
        );
        mkdirSync(dirname(held), { recursive: true });
        writeFileSync(held, 'one');
        writeFileSync(join(at, '.gitignore'), '*.log\n');
        git(['init', '-q'], at);
        git(['add', '.'], at);
        git(['-c', 'user.name=a', '-c', 'user.email=a@a.invalid', 'commit', '-qm', 'one'], at);
        const clean = committed(at);
        const named = committed(at, { ...process.env, GIT_DIR: join(at, 'elsewhere') });
        writeFileSync(join(dirname(held), 'extra.log'), 'two');
        const beside = committed(at);
        rmSync(at, { force: true, recursive: true });

        // Then - only the ignored file is a difference, and the variable changes nothing
        expect([clean, named, beside]).toStrictEqual([true, true, false]);
    });

    test('a run stopped from outside takes its homes away with the program it waits on', async () => {
        // Given - a run whose program says where its homes are, then waits
        const run = Bun.spawn(
            [process.execPath, supervised, 'bash', '-c', 'echo "$TMPDIR"; sleep 30'],
            { stdout: 'pipe' },
        );
        const { value } = await run.stdout.getReader().read();
        const homes = Buffer.from(value ?? [])
            .toString()
            .trim();
        const stood = existsSync(homes);

        // When - it is stopped
        run.kill('SIGTERM');

        // Then - it ends in failure, and the folder that stood is gone
        expect([await run.exited, stood, existsSync(homes)]).toStrictEqual([1, true, false]);
    });

    test('a run stopped the moment its homes stand leaves none, however early the stop comes', async () => {
        // Given - a folder that holds the homes of twenty runs, each of a program that waits
        const at = mkdtempSync(join(tmpdir(), 'stopped-'));
        const ended: (readonly [number, readonly string[]])[] = [];

        // When - each is stopped as soon as its homes are seen, before its program said anything
        for (let runs = 0; runs < 20; runs += 1) {
            const run = Bun.spawn([process.execPath, supervised, 'sleep', '30'], {
                env: { ...process.env, TMPDIR: at },
            });
            while (
                run.exitCode === null &&
                !readdirSync(at).some((one) => one.startsWith('attest-'))
            ) {
                await Bun.sleep(1);
            }
            run.kill('SIGTERM');
            ended.push([await run.exited, readdirSync(at)]);
        }
        rmSync(at, { force: true, recursive: true });

        // Then - each ended in failure by itself, and nothing is left of any
        expect(ended).toStrictEqual(Array.from({ length: 20 }, () => [1, []]));
    });

    test('a run stopped again and again until it ends takes its homes away, and says nothing went wrong', async () => {
        // Given - runs whose homes hold many files, so a stop comes after their program is gone
        const at = mkdtempSync(join(tmpdir(), 'again-'));
        const ended: (readonly [number, string, readonly string[]])[] = [];
        const files = 'for ((n = 0; n < 2000; n += 1)); do : > "$n"; done';
        const many = `cd "$TMPDIR" && ${files} && echo ready && sleep 30`;

        // When - each is asked to stop until it ended
        for (let runs = 0; runs < 5; runs += 1) {
            const run = Bun.spawn([process.execPath, supervised, 'bash', '-c', many], {
                env: { ...process.env, TMPDIR: at },
                stderr: 'pipe',
                stdout: 'pipe',
            });
            await run.stdout.getReader().read();
            while (run.exitCode === null && run.signalCode === null) {
                run.kill('SIGTERM');
                await Bun.sleep(1);
            }
            const said = await new Response(run.stderr).text();
            ended.push([await run.exited, said, readdirSync(at)]);
        }
        rmSync(at, { force: true, recursive: true });

        // Then - each ended in failure by itself, with no error of its own, and nothing is left of any
        expect(ended).toStrictEqual(Array.from({ length: 5 }, () => [1, '', []]));
    });

    test('everything missing is named at once', () => {
        // Given - an unknown system, no marker, the administrator and no request
        const all = refused({
            administrator: true,
            marker: undefined,
            request: undefined,
            system: undefined,
        });

        // Then - one refusal says the four things to repair
        expect(all).toStrictEqual([
            'system: this is neither macOS nor Ubuntu 24.04',
            'marker: /var/tmp/spwn-proof-guest is not there: a real run is made on a throwaway guest alone',
            'caller: a real run is never made as the administrator',
            'request: .artifacts/attest/ask.txt is not there, write a case a line in it',
        ]);
    });
});
