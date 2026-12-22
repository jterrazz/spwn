const APPS = ['Claude', 'Docker', 'Docker', 'Google Updater', 'Notion', 'Tailscale'];

// value: the jobs of a working Mac as automations.list tells them all: those of apps Spwn knows, then the others.
export const JOBS = [
    ...APPS.map((app, at) => ({
        app,
        group: 'known',
        label: `com.example.${app.toLowerCase().replaceAll(' ', '-')}.${String(at)}`,
        run: app === 'Google Updater' ? 'waiting' : 'running',
    })),
    ...Array.from({ length: 47 }, (_, at) => ({
        app: '',
        group: 'unknown',
        label: `com.example.agent-${String(at + 1)}`,
        run: at % 3 === 0 ? 'running' : 'waiting',
    })),
];
