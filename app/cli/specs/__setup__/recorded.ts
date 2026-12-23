// invariant: once the engine of a ground that holds `own-records` answers, each line of the file, a record of the
// store `machine.machines` written as the engine writes one, is put in the memory of the engine at its one place, under
// the id the record holds, so the engine knows the machine as its own; a record already there is left as it is. The
// oracle's record has no id, its name being its id (plan amendment 157), so for the oracle the record is put without it.
// A memory not there, a line that is no record, an insert refused, or a count of the records found under those ids that
// is not the count of lines, refuses the run, loudly, before the command is asked anything.
const RECORDED = `const [memory, file, nameIsId] = process.argv.slice(1); const fs = require("node:fs"); const lines = fs.readFileSync(file, "utf8").split("\\n").filter((line) => line.trim() !== ""); const records = lines.map((line) => JSON.parse(line)); if (records.some((one) => one.kind !== "machine-record" || typeof one.id !== "string")) { throw new Error(file + " holds a line that is no machine record"); } const { DatabaseSync } = require("node:sqlite"); const kept = new DatabaseSync(memory); kept.exec("PRAGMA busy_timeout = 5000"); const put = kept.prepare("INSERT OR IGNORE INTO row (store, key, document) VALUES (?, ?, ?)"); for (const [at, one] of records.entries()) { const written = nameIsId === "yes" ? JSON.stringify(Object.fromEntries(Object.entries(one).filter(([key]) => key !== "id"))) : lines[at].trim(); put.run("machine.machines", one.id, Buffer.from(written)); } const found = kept.prepare("SELECT COUNT(*) AS n FROM row WHERE store = ? AND key IN (" + records.map(() => "?").join(", ") + ")").get("machine.machines", ...records.map((one) => one.id)).n; kept.close(); if (Number(found) !== records.length) { throw new Error("the memory holds " + String(found) + " of the " + String(records.length) + " records of " + file); }`;

// invariant: installs, images, followed sources, routes to linked Macs, a night taken and a vault book are metadata
// alone. Lay them once so a later read in the same story observes any change the command made. Each `{{ground}}` in them is
// the ground's path from the root, as in `preferred.yaml`. A `row` names its own store and key, for a document this build
// reads as damaged or that no command of a story can make.
const STATE = `const { DatabaseSync } = require("node:sqlite");
const kept = new DatabaseSync(process.argv[1]);
kept.exec("PRAGMA busy_timeout = 5000");
const put = kept.prepare("INSERT INTO row (store, key, document) VALUES (?, ?, ?)");
for (const line of require("node:fs").readFileSync("own-state", "utf8").replaceAll("{{ground}}", process.cwd()).trim().split("\\n")) {
    const record = JSON.parse(line);
    if (record.kind === "install") {
        put.run("plugins.installs", record.plugin + " on " + record.machine, Buffer.from(line));
    } else if (record.kind === "image-record") {
        put.run("machine.images", record.name, Buffer.from(line));
    } else if (record.kind === "source") {
        put.run("sources.followed", record.name, Buffer.from(line));
    } else if (record.kind === "device-address") {
        put.run("device.addresses", record.name, Buffer.from(line));
    } else if (record.kind === "rule-night") {
        put.run("rules.nights", "dev/clean", Buffer.from(line));
    } else if (record.kind === "vault-book") {
        put.run("vault.book", "book", Buffer.from(line));
    } else if (record.kind === "row") {
        put.run(record.store, record.key, Buffer.from(JSON.stringify(record.document)));
    } else if (record.kind === "vault-removing") {
        put.run("vault.book", "removing." + record.name, Buffer.from(JSON.stringify({ kind: "vault-book", secrets: [] })));
    } else {
        throw new Error("unexpected record in own-state");
    }
}
kept.close();`;

export function recorded(node: string, oracle: boolean): string {
    return `if [ -e own-records ]; then
    memory="$HOME/.local/state/spwn-next/memory.db"
    [ -f "$memory" ] || unlaid "the ground lays records, and no memory stands at $memory"
    '${node}' -e '${RECORDED}' "$memory" own-records ${oracle ? 'yes' : 'no'} || unlaid "the records of own-records were not laid"
    if [ -e own-state ] && [ ! -e "$HOME/.story-state" ]; then
        '${node}' -e '${STATE}' "$memory" || unlaid "the records of own-state were not laid"
        touch "$HOME/.story-state" || unlaid "the story state could not be marked"
    fi
fi
`;
}
