import { mkdtempSync, readdirSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

export const work = mkdtempSync(join(tmpdir(), 'spwn-bun-parts-'));

export function run(cwd: string, ...words: readonly string[]): void {
    const done = Bun.spawnSync([...words], { cwd });
    if (done.exitCode !== 0) {
        throw new Error(`${words.join(' ')}: ${done.stderr.toString()}`);
    }
}

// value: one version of a repository, only the folders asked for.
export function taken(repository: string, version: string, folders: readonly string[]): string {
    const folder = mkdtempSync(join(work, 'tree-'));
    run(folder, 'git', 'init', '-q');
    run(folder, 'git', 'remote', 'add', 'origin', `https://github.com/${repository}`);
    if (folders.length > 0) {
        run(folder, 'git', 'sparse-checkout', 'set', '--no-cone', ...folders);
    }
    run(folder, 'git', 'fetch', '-q', '--depth=1', '--filter=blob:none', 'origin', version);
    run(folder, 'git', 'checkout', '-q', 'FETCH_HEAD');
    return folder;
}

export async function fetched(address: string): Promise<string | undefined> {
    const answer = await fetch(address, { headers: { 'user-agent': 'license-reader' } });
    if (answer.status === 404) {
        return undefined;
    }
    if (!answer.ok) {
        throw new Error(`${address}: ${String(answer.status)}`);
    }
    return await answer.text();
}

export async function raw(repository: string, version: string, file: string): Promise<string> {
    const text = await fetched(
        `https://raw.githubusercontent.com/${repository}/${version}/${file}`,
    );
    if (text === undefined) {
        throw new Error(`${repository} at ${version} holds no ${file}`);
    }
    return text;
}

const claim = /copyright\s*(?:\(c\)|©|\d{4})/iu;
export const comments = /\/\*[\s\S]*?\*\/|(?:^[ \t]*\/\/[^\n]*\n)+|(?:^#[^\n]*\n)+/gmu;
const source = /(?:\.(?:asm|c|cc|cpp|h|hpp|idl|inc|js|mm|py|rb|rs|S|ts)|create_hash_table)$/u;
const apart =
    /(?:^|\/)(?:benchmarks?|conformance|docs|icu|node_modules|scripts|tests?|testing|windows)\//iu;

const bare = (line: string) =>
    line
        .replace(/\*+\/\s*$/u, '')
        .replace(/^\s*(?:\/\*+!?|\*+|\/\/+!?|#)? ?/u, '')
        .trimEnd();

// value: the terms the files of a folder carry at their head: each line that claims a right, then each text once.
export function heads(folder: string, from: readonly string[]): readonly string[] {
    const claims = new Set<string>();
    const terms = new Map<string, string>();
    const files = from.flatMap((under) =>
        readdirSync(join(folder, under), { encoding: 'utf8', recursive: true })
            .filter((name) => source.test(name) && !apart.test(name))
            .map((name) => join(folder, under, name)),
    );
    for (const file of files.toSorted()) {
        const [...blocks] = readFileSync(file, 'utf8').slice(0, 12_000).match(comments) ?? [];
        for (const block of blocks.filter((one) => claim.test(one))) {
            const lines = block.split('\n').map(bare);
            const held = lines
                .filter((line) => !claim.test(line))
                .join('\n')
                .trim();
            for (const line of lines.filter((one) => claim.test(one))) {
                claims.add(line.trim());
            }
            terms.set(held.replaceAll(/\s+/gu, ' '), held);
        }
    }
    const told = [...terms.values()].filter((text) => text.length > 60);
    return [[...claims].toSorted().join('\n'), ...told.toSorted()];
}
