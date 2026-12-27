import refusals from '../../../../outbound/engine/fleet/refusals.generated.json' with { type: 'json' };

// value: the computers whose list of software came.
export const listed = new Set<string>();

// value: the computers whose checks do not start.
export const refusing = new Set<string>();

// value: what an engine refuses: checks, a plan whose list has not come, or an installation that stops.
export function refusalOf(fault: string, call: string, id: string): string | undefined {
    if (fault.endsWith('coming') && call === 'machinefile.plan' && !listed.has(id)) {
        return refusals.listDownloading;
    }
    const stopped = fault.endsWith('stopped') && call === 'machinefile.apply';
    return stopped || (call === 'checks.run' && refusing.has(id))
        ? refusals.interrupted
        : undefined;
}
