import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, relative, resolve } from 'node:path';

import { background } from '../../../../../kernel/confirmation/context.ts';
import { held } from '../../../../../kernel/failure/failure.ts';
import { inProcess } from '../../../../../kernel/record/process.ts';
import { Anchor } from '../../../__tests__/device/anchor.adapter.ts';
import { clock } from '../../../__tests__/device/fake.ts';
import { Key } from '../../../__tests__/device/key.ts';
import { device, privateKey } from '../../../__tests__/device/lines.ts';
import { blob, newMac, pair } from '../../../__tests__/device/mac.ts';
import type { Mac } from '../../../__tests__/device/mac.ts';
import { Presence } from '../../../__tests__/device/presence.ts';
import { compose } from '../../../composition.ts';

const context = background();

// value: the root of the repository, and the brick's composition, where what the engine ships of the brick begins.
const root = resolve(import.meta.dir, '../../../../../../..');
const composition = resolve(import.meta.dir, '../../../composition.ts');

// value: the one module of the runtime the brick may reach, and the folder of the one adapter that may reach it.
const allowed = new Map([
    ['node:crypto', 'packages/core/engine/device/internal/infrastructure/crypto/'],
]);

// value: what a module of the brick, or of the kernel under it, would say to reach a file, a socket, a process, the
// environment or the owner's agent and keys.
const reaching = [
    /\bprocess\s*\./u,
    /\bBun\s*\./u,
    /\bglobalThis\b/u,
    /\brequire\s*\(/u,
    /\bfetch\s*\(/u,
    /\bimport\s*\(/u,
    /[=]\s*(?:process|Bun)\b/u,
    /\bimport\s*\.\s*meta\s*\.\s*env\b/u,
    /\bnew\s+Worker\b/u,
    /SSH_AUTH_SOCK/u,
    /IdentityAgent/u,
    /\.ssh\b/u,
    /agent\.sock/u,
    /\bid_(?:ed25519|ecdsa|rsa)\b/u,
];

const specifiers =
    /(?:^|\n)\s*(?:import|export)\b(?:[^;'"]*?\bfrom)?\s*['"](?<specifier>[^'"]+)['"]/gu;

// value: every module the brick's composition reaches, by the path it is at from the root, and the modules of the
// runtime each names.
function closure(): ReadonlyMap<string, readonly string[]> {
    const seen = new Map<string, readonly string[]>();
    const waiting = [composition];
    for (let file = waiting.pop(); file !== undefined; file = waiting.pop()) {
        const path = relative(root, file);
        if (seen.has(path)) {
            continue;
        }
        const source = readFileSync(file, 'utf8');
        const named = [...source.matchAll(specifiers)].map((one) => one.groups?.specifier ?? '');
        seen.set(
            path,
            named.filter((one) => !one.startsWith('.')),
        );
        waiting.push(
            ...named.filter((one) => one.startsWith('.')).map((one) => resolve(dirname(file), one)),
        );
    }
    return seen;
}

// value: a folder of the proof's own under the short temporary folder, so a socket's path stays under 104 bytes.
function scratch(): string {
    return mkdtempSync(join(tmpdir(), 'device-apart-'));
}

async function failedBy(act: () => Promise<unknown>): Promise<unknown> {
    try {
        await act();
    } catch (error) {
        return error;
    }
    return undefined;
}

// value: the failure each key line meets when it is paired, admitted and recognized, in that order.
async function collected(mac: Mac, lines: readonly string[]): Promise<unknown[]> {
    const failures: unknown[] = [];
    for (const line of lines) {
        const pairing = await pair(mac, 'tablet', line, '');
        const admitting = await failedBy(async () => await mac.brick.admit(context, line, 'vault'));
        const recognizing = await failedBy(
            async () => await mac.brick.recognize(context, `${line}x`),
        );
        failures.push(pairing.error, admitting, recognizing);
    }
    return failures;
}

// value: everything a declared failure prints: what an inspector shows, its words, its cause, and its JSON.
function printedOf(failures: readonly unknown[]): readonly string[] {
    return failures
        .filter((one) => held(one) !== undefined)
        .map((one) => {
            const failure = held(one);
            return [
                Bun.inspect(one),
                JSON.stringify(one),
                failure?.message ?? '',
                failure?.said() ?? '',
                Bun.inspect(failure?.unwrap()),
            ].join('\n');
        });
}

describe('apart', () => {
    test("the brick reaches no file, no socket, no process, no environment and no agent: the owner's device key is never its", () => {
        // Given - every module the brick's composition reaches

        // When - each is read for the modules of the runtime it names, and the words that reach the world
        const modules = closure();
        const outside = [...modules.keys()].filter(
            (one) =>
                !one.startsWith('packages/core/engine/device/') &&
                !one.startsWith('packages/core/kernel/'),
        );
        const runtime = [...modules].flatMap(([path, named]) =>
            named
                .filter(
                    (one) =>
                        !(
                            allowed.get(one) !== undefined &&
                            path.startsWith(allowed.get(one) ?? '')
                        ),
                )
                .map((one) => `${path}: ${one}`),
        );
        const said = [...modules.keys()].flatMap((path) => {
            const source = readFileSync(join(root, path), 'utf8');
            return reaching
                .filter((one) => one.test(source))
                .map((one) => `${path}: ${String(one)}`);
        });

        // Then - the brick and the kernel alone, no module of the runtime but crypto, no word that reaches the world
        expect(
            modules.has('packages/core/engine/device/internal/infrastructure/crypto/crypto.ts'),
        ).toBe(true);
        expect([outside, runtime, said]).toStrictEqual([[], [], []]);
    });

    test("the brick run whole opens none of the owner's keys and asks none of his agents", async () => {
        // Given - a home that holds the owner's keys, each a pipe that holds whoever opens it, and his two agents
        const home = scratch();
        const ssh = join(home, '.ssh');
        const state = join(home, '.local/state/other-agent');
        mkdirSync(ssh, { recursive: true });
        mkdirSync(state, { recursive: true });
        const keys = ['id_ed25519', 'id_ecdsa', 'id_rsa', 'id_ed25519.pub'].map((one) =>
            join(ssh, one),
        );
        const piped = Bun.spawnSync(['/usr/bin/env', 'mkfifo', ...keys], {
            env: { PATH: '/usr/bin:/bin' },
        });
        writeFileSync(
            join(ssh, 'config'),
            'Host *\n    IdentityAgent ~/.local/state/other-agent/agent.sock\n',
        );
        let asked = 0;
        const agents = [join(home, 'agent'), join(state, 'agent.sock')].map((unix) =>
            Bun.listen({
                socket: {
                    data: () => undefined,
                    open: () => {
                        asked += 1;
                    },
                },
                unix,
            }),
        );

        // When - the brick is run whole in a program of its own, as the engine ships it and on fakes, under that home
        const child = Bun.spawn(
            [process.execPath, join(import.meta.dir, '__fixtures__/probe.ts')],
            {
                env: { HOME: home, PATH: '/usr/bin:/bin', SSH_AUTH_SOCK: join(home, 'agent') },
                stderr: 'pipe',
                stdout: 'pipe',
                timeout: 30_000,
            },
        );
        const said = await new Response(child.stdout).text();
        const ended = await child.exited;
        for (const agent of agents) {
            agent.stop(true);
        }
        rmSync(home, { force: true, recursive: true });

        // Then - it ran to its end, held by no pipe, and no agent was asked
        expect([piped.exitCode, ended, said.trim(), asked]).toStrictEqual([0, 0, 'done', 0]);
    });

    test('no failure of the brick carries a key, in its words, its cause, or what an inspector prints', async () => {
        // Given - a Mac that paired a phone, a Mac whose enclave breaks, and the keys every refusal is asked with
        const mac = newMac();
        const phone = device();
        const { error: pairedError } = await pair(mac, 'phone', phone, '');
        const own = await mac.key.public(context);
        const broken = new Key();
        broken.breaks = true;
        const breaking = compose({
            anchor: new Anchor(),
            clock,
            families: () => ['machines'],
            key: broken,
            presence: new Presence(),
            shelf: inProcess(),
        });
        const lines = [
            phone,
            own,
            privateKey,
            `ssh-ed25519 ${blob(phone)}AA==`,
            `ecdsa-sha2-nistp256 ${blob(own)}`,
        ];

        // When - each line is paired, admitted and recognized, and the breaking enclave signs a pairing
        const failures = await collected(mac, lines);
        const signing = breaking.calls.find((one) => one.meta().name === 'devices.pair');
        failures.push(
            await failedBy(
                async () =>
                    await signing?.invoke(context, JSON.stringify({ key: phone, name: 'phone' })),
            ),
        );
        const printed = printedOf(failures);
        const secrets = [blob(phone), blob(own), 'PRIVATE', 'b3BlbnNzaC1rZXktdjE'];

        // Then - every failure is a declared one, and none of what it prints holds a key
        expect(pairedError).toBeUndefined();
        expect(printed.length).toBeGreaterThan(10);
        expect(
            printed.filter((one) => secrets.some((secret) => one.includes(secret))),
        ).toStrictEqual([]);
    });
});
