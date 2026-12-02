// value: the layers of a brick as the toolchain's layer map holds them, on the graph it resolves for each member: a
// layer imports only the layers before it (I-05), and an adapter never imports another (I-08). `brick` is the path of
// a brick from the root of its member: `[^/]+/[^/]+` in the core, whose zones are folders of it, `[^/]+` elsewhere. A
// test is held as the oracle holds it: a test beside a layer is in that layer, and only the brick's `specs/`, which
// no layer's `from` names, reaches any layer.
const read = 'docs/concepts/architecture.md#what-breaks-if-you-cross-a-border';

const order =
    'contract <- domain <- application <- infrastructure <- composition: a rule never depends on a technology';

type Layer = {
    readonly fix: string;
    readonly from: { readonly path: string; readonly pathNot?: string };
    readonly name: string;
    readonly read: `docs/${string}.md#${string}`;
    readonly to: { readonly path: string; readonly pathNot?: string };
    readonly why: string;
};

export function brickLayers(brick: string): readonly Layer[] {
    const composition = String.raw`(composition|extension)\.ts$`;
    return [
        {
            fix: 'move what the contract needs into the contract, or the code that needs a layer into that layer',
            from: { path: `^(${brick})/contract/` },
            name: 'a-contract-imports-no-layer-after-it',
            read,
            to: { path: `^$1/(internal/|${composition})` },
            why: `I-05, ${order}`,
        },
        {
            fix: 'make what the domain asks of the world a gateway of the application, filled by an adapter',
            from: { path: `^(${brick})/internal/domain/` },
            name: 'a-domain-imports-no-layer-after-it',
            read,
            to: { path: `^$1/(internal/(application|infrastructure)/|${composition})` },
            why: `I-05, ${order}`,
        },
        {
            fix: 'name the gateway in the application, and let the composition hand it the adapter',
            from: { path: `^(${brick})/internal/application/` },
            name: 'an-application-imports-no-adapter',
            read,
            to: { path: `^$1/(internal/infrastructure/|${composition})` },
            why: `I-05 and I-08, ${order}; only the composition root names an adapter`,
        },
        {
            fix: 'let the composition hand the adapter what it needs',
            from: { path: `^(${brick})/internal/infrastructure/` },
            name: 'an-adapter-imports-no-composition',
            read,
            to: { path: `^$1/${composition}` },
            why: `I-05, ${order}`,
        },
        {
            fix: 'move what both adapters share into the application, or let the composition hand one to the other',
            from: { path: `^(${brick})/internal/infrastructure/([^/]+)/` },
            name: 'an-adapter-imports-no-other',
            read,
            to: {
                path: `^$1/internal/infrastructure/`,
                pathNot: `^$1/internal/infrastructure/$2/`,
            },
            why: 'I-08, an adapter never imports another: a technology is swapped in one file',
        },
    ];
}
