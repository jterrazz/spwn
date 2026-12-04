// value: the pids and command lines of the processes of this computer whose command line names a folder of those given.
function livingIn(folders: readonly string[]): { readonly line: string; readonly pid: number }[] {
    const listed = Bun.spawnSync(['/bin/ps', '-axo', 'pid=,command=']).stdout.toString();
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
// two seconds of the end of the proof's runs; what is left is killed, and its command lines are what this answers.
export async function outlived(folders: readonly string[]): Promise<readonly string[]> {
    for (let tries = 0; tries < 40 && livingIn(folders).length > 0; tries += 1) {
        await Bun.sleep(50);
    }
    const left = livingIn(folders);
    for (const stray of left) {
        process.kill(stray.pid, 'SIGKILL');
    }
    return left.map((stray) => stray.line);
}
