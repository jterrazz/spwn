// value: the functions of the homes that may start a process: `spawned` a run that keeps going, `toldBy` a run that
// ends, `inTree` a tool of the build from the root of the tree.
export const starters = ['spawned', 'toldBy', 'inTree'];

// value: the functions of the homes that run the program, the engine's entry or the command line's, each through a
// starter and its guard.
export const runners = ['refusedIn', 'opened', 'told', 'following'];

// value: the file that holds the starters and the runners.
export const homes = '__setup__/homes.ts';

const starting = /\bBun\.(?:spawn|spawnSync|\$)\b|\bchild[_]process\b/u;
const entries = /\b(?:en[t]ry|c[l]i)\b/u;
const declaring = /^const (?:en[t]ry|c[l]i) = /u;
const declared = /^(?:export )?(?:async )?function (?<name>\w+)/u;
const quoted = /'(?:\\.|[^'\\])*'|"(?:\\.|[^"\\])*"|`(?:\\.|[^`\\])*`/gu;

// invariant: the program is run by `told`, `following`, `opened` and `refusedIn` alone, so no run of it escapes the
// home it is handed and the guard that holds it: no function of a file of the proofs but the starters of the homes
// starts a process, and the program's entries, by the names the homes declare them under, are named by the runners
// of the homes alone, where they are declared; a path of the program written anywhere else runs nothing but through a
// process, which only a starter starts. What a file does otherwise is said at its line, one sentence each; a comment,
// and the words of a string, say nothing.
export function bypasses(file: string, source: string): readonly string[] {
    const found: string[] = [];
    let within = '';
    for (const [at, line] of source.split('\n').entries()) {
        const name = declared.exec(line)?.groups?.['name'];
        if (name !== undefined) {
            within = name;
        } else if (/^\S/u.test(line) && !line.startsWith('}')) {
            within = '';
        }
        if (line.trimStart().startsWith('//')) {
            continue;
        }
        const code = line.replaceAll(quoted, "''");
        const place = `${file}:${String(at + 1)}`;
        if (starting.test(code) && !(file === homes && starters.includes(within))) {
            found.push(
                `${place}: ${within === '' ? 'the file' : within} starts a process: only ${starters.join(', ')} do, so a run of the program goes through told and its home`,
            );
        }
        if (entries.test(code) && !(file === homes && (runners.includes(within) || declaring.test(line)))) {
            found.push(
                `${place}: the program is run outside told, so its run escapes the home it is handed`,
            );
        }
    }
    return found;
}
