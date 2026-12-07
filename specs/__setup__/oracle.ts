// value: the oracle's module from the root, where the Go of a zone stands at the zone's own path.
export const oracle = '__legacy__/go';

// value: the one place a proof of the port names where a file of the Go oracle stands.
export function oracleFile(pathInTheRework: string): string {
    return `${oracle}/${pathInTheRework}`;
}

// invariant: the brick of a file is the nearest folder above it, inside the zone, that holds a `brick.yaml`, or the zone
// when none does; a file of the oracle is read at the same path from the root of the rework, so a Go test and the
// TypeScript twin of it belong to one brick whatever folder of it each stands in.
export function brickOf(zone: string, bricks: ReadonlySet<string>, path: string): string {
    const own = path.startsWith(`${oracle}/`) ? path.slice(oracle.length + 1) : path;
    for (let at = own.lastIndexOf('/'); at > zone.length; at = own.lastIndexOf('/', at - 1)) {
        const folder = own.slice(0, at);
        if (bricks.has(folder)) {
            return folder;
        }
    }
    return zone;
}
