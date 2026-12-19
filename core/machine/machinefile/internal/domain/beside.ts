import { libraryName } from '../../contract/machinefile.ts';

// value: a path of the Mac, its `.` steps left and each `..` taking back the step before it, never above the root.
function cleaned(path: string): string {
    const steps: string[] = [];
    for (const step of path.split('/')) {
        if (step === '..') {
            steps.pop();
        } else if (step !== '' && step !== '.') {
            steps.push(step);
        }
    }
    return `/${steps.join('/')}`;
}

// invariant: a file named by an absolute path, one the owner typed in his own folder (E2E-FIX-A #1), extends a path by
// the folder that holds it, so `base.yaml` and `./imp/machinefile.yaml` beside `~/proj/Machinefile` are read from
// `~/proj/`; a Library name, a source's name and an absolute path stay as written, and a file named relative extends
// paths of the project as before.
export function besideOf(file: string, parents: readonly string[]): readonly string[] {
    if (!file.startsWith('/')) {
        return parents;
    }
    const folder = file.slice(0, file.lastIndexOf('/'));
    return parents.map((parent) =>
        libraryName(parent) || parent.startsWith('/') ? parent : cleaned(`${folder}/${parent}`),
    );
}
