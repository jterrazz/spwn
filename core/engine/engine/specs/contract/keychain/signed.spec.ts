import { chmodSync, copyFileSync, mkdirSync, realpathSync, renameSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { integration } from '../contract.specification.ts';

const security = '/usr/bin/security';

// value: the subject of a certificate of the proof, its one common name, as openssl takes it.
function subject(name: string): string {
    return ['', `CN=${name}`].join('/');
}

// value: what a chain of the contract hands the proof: a folder of its own, a keychain file of its own that no search
// list holds, and a run of a program of the VM.
type Chain = {
    readonly folder: (name: string) => string;
    readonly keychain: () => string;
    readonly run: (argv: readonly string[]) => {
        readonly exitCode: number;
        readonly stderr: string;
        readonly stdout: string;
    };
};

function must(done: { readonly exitCode: number; readonly stderr: string }, what: string): void {
    if (done.exitCode !== 0) {
        throw new Error(`${what} failed: ${done.stderr}`);
    }
}

function searched(chain: Chain): readonly string[] {
    return chain
        .run([security, 'list-keychains', '-d', 'user'])
        .stdout.split('\n')
        .map((line) => line.trim().replaceAll('"', ''))
        .filter((line) => line !== '');
}

// invariant: the identities of the proof are throwaway and self-signed, as the owner's "Spwn Dev" is: a certificate
// for code signing alone and its private key, made in the chain's folder, imported into a keychain file of the chain
// with a throwaway password, the key file removed at once. The file joins the user's search list only while the
// builds are signed, as the owner's login keychain is in it, and is deleted after, which takes it out of the list.
function identities(chain: Chain, names: readonly string[]): string {
    const folder = chain.folder('signing');
    const keychain = join(folder, 'signing.keychain-db');
    const secret = 'throwaway';
    must(chain.run([security, 'create-keychain', '-p', secret, keychain]), 'create-keychain');
    must(chain.run([security, 'set-keychain-settings', keychain]), 'set-keychain-settings');
    for (const [at, name] of names.entries()) {
        const [key, certificate, bundle] = ['key', 'pem', 'p12'].map((kind) =>
            join(folder, `${String(at)}.${kind}`),
        );
        try {
            must(
                chain.run([
                    '/usr/bin/openssl',
                    'req',
                    '-x509',
                    '-newkey',
                    'rsa:2048',
                    '-nodes',
                    '-days',
                    '1',
                    '-subj',
                    subject(name),
                    '-addext',
                    'basicConstraints=critical,CA:false',
                    '-addext',
                    'keyUsage=critical,digitalSignature',
                    '-addext',
                    'extendedKeyUsage=critical,codeSigning',
                    '-keyout',
                    key ?? '',
                    '-out',
                    certificate ?? '',
                ]),
                'openssl req',
            );
            must(
                chain.run([
                    '/usr/bin/openssl',
                    'pkcs12',
                    '-export',
                    '-inkey',
                    key ?? '',
                    '-in',
                    certificate ?? '',
                    '-name',
                    name,
                    '-out',
                    bundle ?? '',
                    '-passout',
                    `pass:${secret}`,
                ]),
                'openssl pkcs12',
            );
            must(
                chain.run([
                    security,
                    'import',
                    bundle ?? '',
                    '-k',
                    keychain,
                    '-P',
                    secret,
                    '-T',
                    '/usr/bin/codesign',
                ]),
                'import',
            );
        } finally {
            rmSync(key ?? '', { force: true });
            rmSync(bundle ?? '', { force: true });
        }
    }
    must(
        chain.run([
            security,
            'set-key-partition-list',
            '-S',
            'apple-tool:,apple:',
            '-s',
            '-k',
            secret,
            keychain,
        ]),
        'set-key-partition-list',
    );
    must(
        chain.run([security, 'list-keychains', '-d', 'user', '-s', ...searched(chain), keychain]),
        'list-keychains',
    );
    return keychain;
}

// value: a program of the proof built by Bun from its source, then signed by `make sign` of this tree under the
// identity named, or with none in the environment, in a HOME of the chain that holds no signing keychain, as a VM
// holding the owner's Developer ID stops any build that would sign ad hoc; what make printed.
function built(
    chain: Chain,
    outfile: string,
    source: string,
    identity: string | undefined,
): string {
    const tree = fileURLToPath(new URL('../../../../../../', import.meta.url));
    const runtime = `${outfile}.runtime`;
    must(
        chain.run([
            process.execPath,
            join(tree, 'specs/shipped/__setup__/strike.ts'),
            'host',
            runtime,
        ]),
        'strike',
    );
    must(
        chain.run([
            process.execPath,
            'build',
            '--compile',
            `--compile-executable-path=${runtime}`,
            `--outfile=${outfile}`,
            source,
        ]),
        'bun build',
    );
    const named =
        identity === undefined
            ? ['-u', 'SPWN_SIGNING_IDENTITY']
            : [`SPWN_SIGNING_IDENTITY=${identity}`];
    const home = chain.folder('unkept');
    mkdirSync(join(home, 'Library/Preferences'), { recursive: true });
    // invariant: a Mac may keep the search list of keychains in the HOME a program is given, so the one of the build is
    // told the list the user has.
    const list = searched(chain);
    must(
        chain.run([
            '/usr/bin/env',
            `HOME=${home}`,
            security,
            'list-keychains',
            '-d',
            'user',
            '-s',
            ...list,
        ]),
        'list-keychains of the build',
    );
    const signed = chain.run([
        '/usr/bin/env',
        ...named,
        `HOME=${home}`,
        'make',
        '--no-print-directory',
        '-s',
        '-C',
        tree,
        'sign',
        `PROGRAM=${outfile}`,
    ]);
    must(signed, 'make sign');
    return signed.stdout;
}

// value: what the signature of a program says: its identifier, whether it is ad hoc, its code's hash, and the
// requirement an item it keeps will hold any program to.
function signature(chain: Chain, program: string) {
    const shown = chain.run(['/usr/bin/codesign', '-d', '--verbose=4', program]).stderr;
    const field = (name: string): string =>
        new RegExp(`^${name}=(.*)$`, 'mu').exec(shown)?.[1] ?? '';
    const requirement = chain
        .run(['/usr/bin/codesign', '-d', '-r-', program])
        .stdout.replace(/^designated => /u, '')
        .trim();
    const entitled = chain.run([
        '/usr/bin/codesign',
        '-d',
        '--entitlements',
        '-',
        '--xml',
        program,
    ]).stdout;
    return {
        adhoc: /flags=\S*\badhoc\b/u.test(shown),
        entitled: [...entitled.matchAll(/<key>(?<key>[^<]+)<\/key>/gu)]
            .map((found) => found.groups?.key ?? '')
            .toSorted(),
        hardened: /flags=\S*\bruntime\b/u.test(shown),
        hash: field('CDHash'),
        identifier: field('Identifier'),
        requirement,
    };
}

// value: the one line `make sign` prints for a program it leaves ad hoc.
function adhoc(program: string): string {
    return `ad hoc: ${program} is signed by no identity, so no other build opens what it keeps in the keychain, nor it theirs; SPWN_SIGNING_IDENTITY names one of the keychain search list, "Spwn Dev"`;
}

// value: the entitlements an identity's build carries, its JIT and no other. One more, the variables of dyld or
// `get-task-allow` among them, opens the engine to a program of the same user.
const entitlements = ['com.apple.security.cs.allow-jit'];

// value: the longest an act of a build may take: one that asks a person waits on a prompt for good.
const atOnce = 2000;

function ranTimed(chain: Chain, argv: readonly string[]): readonly [string, boolean] {
    const start = performance.now();
    const done = chain.run(argv);
    return [done.stdout, performance.now() - start < atOnce];
}

// invariant: every build of the engine made on a Mac is signed by one identity of that Mac with the one identifier
// sh.spwn.next.engine (PLAN-TS amendment 90), so an item a build keeps holds every later build to that identity and
// that identifier: a build of changed source signed by the same identity finds the item, changes it and forgets it;
// an ad hoc build, and a build signed by another identity, are refused it as `keychain.untrusted`, at once and with no
// prompt. A name that is no identity of the search list whole, though one holds it in part, leaves the build ad hoc,
// as codesign alone would sign with the identity holding it in part. macOS holds the item's owner, whose right a forget needs, to the path
// of the program that kept it, so every build runs from the engine's one path, as an install leaves it. A build an
// identity signs runs under the hardened runtime, entitled to its JIT and never to the variables of dyld (PLAN-TS
// amendment 94), and still loads its door and reads its item. The identities and keychains are the chain's, never
// the owner's.
describe('signed', () => {
    test('a build signed by the identity that kept an item finds it, changes it and forgets it; an ad hoc build and another identity are refused', async () => {
        // Given - two identities; a and b (changed source) by the first, c by none, d by the second, e by a name none holds whole
        const result = await integration.call(async ({ vm }) => {
            const vault = vm.keychain();
            const home = realpathSync(vm.folder('home'));
            const builds = realpathSync(vm.folder('builds'));
            const keeper = fileURLToPath(new URL('__fixtures__/keeper.ts', import.meta.url));
            const rebuilt = fileURLToPath(new URL('__fixtures__/rebuilt.ts', import.meta.url));
            const [dev, other] = ['Spwn Dev proof', 'Spwn Other proof'];
            const signing = identities(vm, [dev, other]);
            const [a, b, c, d, e] = ['a', 'b', 'c', 'd', 'e'].map((name) => join(builds, name));
            let said: readonly string[];
            try {
                said = [
                    built(vm, a ?? '', keeper, dev),
                    built(vm, b ?? '', rebuilt, dev),
                    built(vm, c ?? '', keeper, undefined),
                    built(vm, d ?? '', keeper, other),
                    built(vm, e ?? '', keeper, 'Spwn Dev'),
                ];
            } finally {
                vm.run([security, 'delete-keychain', signing]);
            }
            const signatures = [a, b, c, d, e].map((program) => signature(vm, program ?? ''));
            const engine = join(builds, 'engine');
            const ran = (program: string | undefined, ...act: readonly string[]) => {
                copyFileSync(program ?? '', `${engine}.next`);
                chmodSync(`${engine}.next`, 0o755);
                renameSync(`${engine}.next`, engine);
                return ranTimed(vm, [engine, act[0] ?? '', home, vault, ...act.slice(1)]);
            };

            // When - each build, moved in turn to the engine's one path, keeps, opens, changes or forgets the item
            return {
                adhoc: [c ?? '', e ?? ''],
                said,
                signatures: {
                    adhoc: signatures.map((one) => one.adhoc),
                    entitled: signatures.map((one) => one.entitled),
                    hardened: signatures.map((one) => one.hardened),
                    hashes: new Set(signatures.slice(0, 4).map((one) => one.hash)).size,
                    identified: signatures.map((one) => one.identifier === 'sh.spwn.next.engine'),
                    sameRequirement: [
                        signatures[0]?.requirement === signatures[1]?.requirement,
                        signatures[0]?.requirement === signatures[3]?.requirement,
                    ],
                },
                stillSearched: searched(vm).includes(signing),
                told: [
                    ran(a, 'keep', 'kept by a'),
                    ran(b, 'open'),
                    ran(c, 'open'),
                    ran(d, 'open'),
                    ran(b, 'keep', 'changed by b'),
                    ran(a, 'open'),
                    ran(b, 'forget'),
                    ran(a, 'open'),
                ],
                vault,
            };
        });

        // Then - b is the same signer to the item, c and d are refused it, and c and e said in one line they are ad hoc
        const untrusted = `keychain.untrusted: vault.a in ${result.value.vault}`;
        const [unnamed = '', unfound = ''] = result.value.adhoc;
        expect(result.value).toStrictEqual({
            adhoc: result.value.adhoc,
            said: ['', '', `${adhoc(unnamed)}\n`, '', `${adhoc(unfound)}\n`],
            signatures: {
                adhoc: [false, false, true, false, true],
                entitled: [entitlements, entitlements, [], entitlements, []],
                hardened: [true, true, false, true, false],
                hashes: 4,
                identified: [true, true, false, true, false],
                sameRequirement: [true, false],
            },
            stillSearched: false,
            told: [
                ['kept', true],
                ['kept by a', true],
                [untrusted, true],
                [untrusted, true],
                ['kept', true],
                ['changed by b', true],
                ['1', true],
                ['the keychain holds no vault.a', true],
            ],
            vault: result.value.vault,
        });
    }, 180_000);
});
