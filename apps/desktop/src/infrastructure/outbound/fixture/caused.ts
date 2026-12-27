// value: why the drawn Mac is overloaded, as `activity.cause` answers it: two programs read over a minute.
export const CAUSED: Readonly<Record<string, unknown>> = {
    'activity.cause': {
        cause: 'programs',
        machine: 'This Mac',
        over: 60,
        programs: [
            { name: 'Xcode', processes: 6, share: 48 },
            { name: 'node', processes: 14, share: 21 },
        ],
    },
};
