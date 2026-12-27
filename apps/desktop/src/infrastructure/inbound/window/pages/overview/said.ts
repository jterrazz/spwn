import type { Health } from '../../../../../application/fleet/rules.ts';
import { plural } from '../../../../../application/fleet/said.ts';

// invariant: under "Spawn a computer" the job is the name: "Software developer", never "Software developer's computer".
export function jobName(name: string): string {
    return name.replace(/(?<own>['’]s)? computer$/u, '');
}

// value: what fails beside the fraction, in few words; Health says the whole line.
export function failingLine({ fail, line, missing, unchecked }: Health): string {
    if (fail === 0) {
        return line;
    }
    return [
        `${String(fail)} ${fail > 1 ? 'fail' : 'fails'}`,
        ...(missing > 0 ? [`${String(missing)} with no result`] : []),
        ...(unchecked > 0 ? [`${plural(unchecked, 'machine')} not checked`] : []),
    ].join(' · ');
}
