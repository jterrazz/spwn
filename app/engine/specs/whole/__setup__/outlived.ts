// value: the pids and command lines, in the list of processes handed, whose command line names a folder of those given.
function livingIn(
    folders: readonly string[],
    listed: string,
): { readonly line: string; readonly pid: number }[] {
    const found: { line: string; pid: number }[] = [];
    for (const line of listed.split('\n')) {
        const [pid = ''] = line.trim().split(' ');
        if (folders.some((folder) => line.includes(`${folder}/`)) && Number(pid) !== process.pid) {
            found.push({ line: line.trim(), pid: Number(pid) });
        }
    }
    return found;
}

// invariant: what a run started in a folder of the proof, a `tart` of the engine's own place among them, is gone within
// two seconds of the end of the proof's runs, as the list of processes `listing` answers shows; what is left is killed,
// and its command lines are what this answers.
export async function outlived(
    folders: readonly string[],
    listing: () => string,
): Promise<readonly string[]> {
    for (let tries = 0; tries < 40 && livingIn(folders, listing()).length > 0; tries += 1) {
        await Bun.sleep(50);
    }
    const left = livingIn(folders, listing());
    for (const stray of left) {
        process.kill(stray.pid, 'SIGKILL');
    }
    return left.map((stray) => stray.line);
}
