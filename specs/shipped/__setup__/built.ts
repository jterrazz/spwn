// value: the define a recipe of the Makefile bakes the build into, the commit the tree is at and that commit's day,
// read as make reads them, so a tree with no history bakes the same empty words.
export function builtOf(tree: string): string {
    const read = (...words: readonly string[]): string =>
        Bun.spawnSync(['git', ...words], { cwd: tree, stderr: 'ignore' })
            .stdout.toString()
            .trim();
    return `--define 'SPWN_BUILD="${read('rev-parse', '--short=10', 'HEAD')} ${read('log', '-1', '--format=%cs')}"'`;
}
