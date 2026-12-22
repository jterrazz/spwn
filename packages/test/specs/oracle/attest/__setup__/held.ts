import { opened } from './container.ts';

// value: a real run stopped midway, as a program: it opens its container, says its name, and waits to be stopped.
const container = opened();
const stopped = (): void => {
    container.close();
    process.exit(1);
};
process.on('SIGINT', stopped);
process.on('SIGTERM', stopped);
process.stdout.write(`${container.name}\n`);
await new Promise(() => {
    setInterval(() => {}, 1000);
});
