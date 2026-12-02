package main

import (
	"bytes"
	"context"
	"crypto/sha256"
	"database/sql"
	"encoding/hex"
	"encoding/json"
	"errors"
	"fmt"
	"os"
	"path/filepath"
	"slices"
	"strconv"
	"strings"
	"time"

	"golang.org/x/sys/unix"

	"spwn.sh/core/engine/memory"
	"spwn.sh/core/engine/memory/contract"
	"spwn.sh/core/engine/migrations"
	"spwn.sh/core/kernel/call"
	"spwn.sh/core/kernel/confirmation"
	"spwn.sh/core/kernel/failure"
	"spwn.sh/core/kernel/record"
	"spwn.sh/core/kernel/schema"
)

type probe struct{ Says, Since string }

// value: the probe the port's tests describe a store by, with its two keys, as `chain_test.go` describes it.
func described(keys ...string) schema.Document[probe] {
	return schema.Document[probe]{Kind: "probe", Address: "docs/reference/probe.md", Root: schema.Object("a probe", "one thing it says", func(p *probe, f *schema.Fields) {
		schema.Required(f, keys[0], &p.Says, schema.String(), "what it says", schema.Label)
		schema.Optional(f, keys[1], &p.Since, schema.String(), "since when", schema.Label)
	})}
}

// value: the stores the expectations are composed with: two kept, two the program fills again, and the rest of what
// the fixtures hold left undeclared.
var stores = []record.Store{
	record.Declare("journal.lines", record.Kept, described("says", "since")),
	record.Declare("machine.machines", record.Kept, described("says", "since")),
	record.Declare("probe.seen", record.Refillable, described("says", "since")),
	record.Declare("probe.mirror", record.Refillable, described("says", "since")),
}

// value: the steps a newer build holds: the chain of this one, and one step more.
func newer() []contract.Step {
	return append(slices.Clone(migrations.Chain()), contract.Step{
		Number: len(migrations.Chain()) + 1,
		Says:   "a step of a newer build",
		Change: func(context.Context, contract.Rows) error { return nil },
	})
}

// value: the rows every fixture is written with: text of every width, bytes that are no UTF-8, the escapes of JSON,
// an empty document, a document longer than a page, and enough rows to fill several.
func planted() []record.Row {
	rows := []record.Row{
		{Store: "journal.lines", Key: "a", Document: []byte("kind: probe\nsays: \"two\\nlines\"\n\x00tail")},
		{Store: "journal.lines", Key: "Z", Document: []byte("kind: probe\nsays: <b>&amp;</b>    \n")},
		{Store: "journal.lines", Key: "Ａ", Document: []byte("kind: probe\nsays: Ａ\n")},
		{Store: "journal.lines", Key: "\U0001F600", Document: []byte("kind: probe\nsays: \U0001F600\n")},
		{Store: "machine.machines", Key: "dev", Document: []byte("bytes that are no text: \xff\xfe, \xe2\x82, \xed\xa0\x80, \xf4\x90\x80\x80, \xc0\xaf end")},
		{Store: "machine.machines", Key: "empty", Document: []byte{}},
		{Store: "probe.seen", Key: "a", Document: []byte("seen")},
		{Store: "probe.mirror", Key: "b", Document: []byte("mirrored")},
		{Store: "probe.undeclared", Key: "c", Document: []byte("nobody declares it")},
		{Store: "probe.Ａ", Key: "k", Document: []byte("wide")},
		{Store: "probe.\U0001F600", Key: "k", Document: []byte("smile")},
	}
	every := make([]byte, 256)
	for i := range every {
		every[i] = byte(i)
	}
	rows = append(rows, record.Row{Store: "probe.seen", Key: "every byte", Document: every})
	rows = append(rows, record.Row{Store: "probe.seen", Key: "long", Document: bytes.Repeat([]byte("a line, three hundred of which outgrow a page\n"), 300)})
	for i := range 300 {
		rows = append(rows, record.Row{Store: "probe.many", Key: fmt.Sprintf("k%03d", i), Document: []byte("kind: probe\nn: " + strconv.Itoa(i) + "\n")})
	}
	return rows
}

func fail(err error) {
	fmt.Fprintln(os.Stderr, err)
	os.Exit(1)
}

// value: the folder held by its descriptor and worked in, as the engine holds its own.
func hold(dir string) int {
	folder, err := unix.Open(dir, unix.O_RDONLY|unix.O_DIRECTORY|unix.O_NOFOLLOW|unix.O_CLOEXEC, 0)
	if err != nil {
		fail(err)
	}
	if err := os.Chdir(dir); err != nil {
		fail(err)
	}
	return folder
}

// invariant: a fixture is a memory the oracle's own composition made at a shape of its chain and wrote through its
// shelf: every row planted, a hundred of them deleted and a few written again, so the file holds free pages and pages
// written twice. At `between` the memory is opened again, a few writes are finished, and the writer says so and waits
// to be killed, those writes in the log alone.
func made(dir string, shape int, chain []contract.Step, between bool) {
	if err := os.Mkdir(dir, 0o700); err != nil {
		fail(err)
	}
	folder := hold(dir)
	ctx := context.Background()
	composed := memory.Compose(memory.Given{Chain: chain[:shape]})
	closed, err := composed.Open(ctx, folder)
	if err != nil {
		fail(err)
	}
	for _, row := range planted() {
		if err := composed.Shelf.Put(ctx, row.Store, row.Key, row.Document); err != nil {
			fail(fmt.Errorf("%s/%s: %w", row.Store, row.Key, err))
		}
	}
	for i := 0; i < 300; i += 3 {
		if err := composed.Shelf.Delete(ctx, "probe.many", fmt.Sprintf("k%03d", i)); err != nil {
			fail(err)
		}
	}
	if err := composed.Shelf.Amend(ctx, "probe.seen", "a", func(current []byte, found bool) ([]byte, error) {
		return append(current, []byte(" again")...), nil
	}); err != nil {
		fail(err)
	}
	if err := closed(); err != nil {
		fail(err)
	}
	if !between {
		return
	}
	if _, err := composed.Open(ctx, folder); err != nil {
		fail(err)
	}
	for _, key := range []string{"last", "k001", "k003"} {
		if err := composed.Shelf.Put(ctx, "probe.seen", key, []byte("a write the killed writer finished: "+key)); err != nil {
			fail(err)
		}
	}
	if err := composed.Shelf.Delete(ctx, "probe.many", "k001"); err != nil {
		fail(err)
	}
	fmt.Println("between")
	time.Sleep(time.Hour)
}

// value: a copy of a fixture, in a folder of its own at 0700, each file at 0600, held and worked in.
func copied(fixture, into string) int {
	if err := os.Mkdir(into, 0o700); err != nil {
		fail(err)
	}
	entries, err := os.ReadDir(fixture)
	if err != nil {
		fail(err)
	}
	for _, entry := range entries {
		read, err := os.ReadFile(filepath.Join(fixture, entry.Name()))
		if err != nil {
			fail(err)
		}
		if err := os.WriteFile(filepath.Join(into, entry.Name()), read, 0o600); err != nil {
			fail(err)
		}
	}
	return hold(into)
}

// value: what a call answered, as the wire writes it, or the code and the subject of the failure it answered.
func answered(out any, err error) []byte {
	var e *failure.Error
	if errors.As(err, &e) {
		return []byte("failure " + string(e.Mode.Code) + "\n" + e.Subject + "\n")
	}
	if err != nil {
		return []byte("error " + err.Error() + "\n")
	}
	raw, err := json.Marshal(out)
	if err != nil {
		fail(err)
	}
	return append(raw, '\n')
}

func handler(calls []call.Handler, name string) call.Handler {
	for _, h := range calls {
		if h.Meta().Name == name {
			return h
		}
	}
	fail(errors.New("no call " + name))
	return nil
}

// value: the state of a memory as both languages print it: the names of its folder with their modes, then for the
// memory and each copy beside it the two bytes of its header that say its journal, the shape it holds, its schema and
// its rows, each store and key in hexadecimal and each document by its length, its sha256 and its type, then its
// integrity. It is read immutable, so the read makes nothing.
func state(dir string) []byte {
	var out strings.Builder
	entries, err := os.ReadDir(dir)
	if err != nil {
		fail(err)
	}
	var databases []string
	out.WriteString("folder\n")
	for _, entry := range entries {
		info, err := entry.Info()
		if err != nil {
			fail(err)
		}
		fmt.Fprintf(&out, "%s %o\n", entry.Name(), info.Mode().Perm())
		if entry.Name() == "memory.db" || strings.HasPrefix(entry.Name(), "memory.db.before-") {
			databases = append(databases, entry.Name())
		}
	}
	for _, name := range databases {
		path := filepath.Join(dir, name)
		raw, err := os.ReadFile(path)
		if err != nil {
			fail(err)
		}
		fmt.Fprintf(&out, "database %s\n", name)
		if len(raw) < 100 {
			fmt.Fprintf(&out, "header none, %d bytes\n", len(raw))
			continue
		}
		fmt.Fprintf(&out, "header %d %d\n", raw[18], raw[19])
		db, err := sql.Open("sqlite", "file:"+path+"?mode=ro&immutable=1")
		if err != nil {
			fail(err)
		}
		var version int
		if err := db.QueryRow("PRAGMA user_version").Scan(&version); err != nil {
			fail(err)
		}
		fmt.Fprintf(&out, "shape %d\n", version)
		schemas, err := db.Query("SELECT type, name, tbl_name, coalesce(sql, '') FROM sqlite_schema ORDER BY name")
		if err != nil {
			fail(err)
		}
		for schemas.Next() {
			var kind, name, table, statement string
			if err := schemas.Scan(&kind, &name, &table, &statement); err != nil {
				fail(err)
			}
			fmt.Fprintf(&out, "schema %s %s %s %s\n", kind, name, table, statement)
		}
		_ = schemas.Close()
		rows, err := db.Query("SELECT hex(store), hex(key), document, typeof(document) FROM row ORDER BY store, key")
		if err == nil {
			for rows.Next() {
				var store, key, kind string
				var document []byte
				if err := rows.Scan(&store, &key, &document, &kind); err != nil {
					fail(err)
				}
				sum := sha256.Sum256(document)
				fmt.Fprintf(&out, "row %s %s %d %s %s\n", strings.ToLower(store), strings.ToLower(key), len(document), hex.EncodeToString(sum[:]), kind)
			}
			_ = rows.Close()
		}
		var integrity string
		if err := db.QueryRow("PRAGMA integrity_check").Scan(&integrity); err != nil {
			fail(err)
		}
		fmt.Fprintf(&out, "integrity %s\n", integrity)
		_ = db.Close()
	}
	return []byte(out.String())
}

func write(dir, name string, content []byte) {
	if err := os.WriteFile(filepath.Join(dir, name), content, 0o644); err != nil {
		fail(err)
	}
}

// invariant: each expectation is what the oracle's composition answers on its own copy of the fixture: the dump with
// no engine, whole and of one store; the state the engine's opening leaves, with the chain of this build; the reset of
// what the program fills again, then the dump; and the opening of a build one step newer, which is refused.
func expected(fixture, scratch, out string) {
	ctx := context.Background()
	composed := memory.Compose(memory.Given{Stores: stores, Chain: migrations.Chain()})
	recalled, closed, err := composed.Recall(ctx, copied(fixture, filepath.Join(scratch, "recall")))
	if err != nil {
		write(out, "dump.txt", answered(nil, err))
	} else {
		dump := handler(recalled, contract.Print.Name)
		write(out, "dump.txt", answered(dump.Invoke(ctx, json.RawMessage(`{}`), nil)))
		write(out, "dump-store.txt", answered(dump.Invoke(ctx, json.RawMessage(`{"store":"machine.machines"}`), nil)))
		write(out, "dump-undeclared.txt", answered(dump.Invoke(ctx, json.RawMessage(`{"store":"probe.undeclared"}`), nil)))
		if err := closed(); err != nil {
			fail(err)
		}
	}
	opened := filepath.Join(scratch, "opened")
	shut, err := composed.Open(ctx, copied(fixture, opened))
	if err != nil {
		write(out, "opened.txt", answered(nil, err))
		write(out, "opened-state.txt", state(opened))
	} else {
		if err := shut(); err != nil {
			fail(err)
		}
		write(out, "opened.txt", []byte("opened\n"))
		write(out, "opened-state.txt", state(opened))
		reset := filepath.Join(scratch, "reset")
		again, err := composed.Open(ctx, copied(opened, reset))
		if err != nil {
			fail(err)
		}
		named := confirmation.Named(ctx, "reset")
		write(out, "reset.txt", answered(handler(composed.Calls, contract.Empty.Name).Invoke(named, json.RawMessage(`{}`), nil)))
		write(out, "reset-dump.txt", answered(handler(composed.Calls, contract.Print.Name).Invoke(ctx, json.RawMessage(`{}`), nil)))
		if err := again(); err != nil {
			fail(err)
		}
	}
}

// invariant: the driver says what the oracle answers and writes nothing of the tree: `make <dir> <shape> [between]`
// writes a fixture, `newer <dir>` a fixture of a build one step newer, `expect <fixture> <scratch> <out>` writes the
// oracle's answers on its copies, and `print` the prints of the probes the port's tests describe.
func main() {
	args := os.Args[1:]
	switch {
	case len(args) >= 3 && args[0] == "make":
		shape, err := strconv.Atoi(args[2])
		if err != nil {
			fail(err)
		}
		made(args[1], shape, migrations.Chain(), len(args) == 4 && args[3] == "between")
	case len(args) == 2 && args[0] == "newer":
		made(args[1], len(newer()), newer(), false)
	case len(args) == 4 && args[0] == "expect":
		expected(args[1], args[2], args[3])
	case len(args) == 1 && args[0] == "print":
		fmt.Println(migrations.Print(described("says", "since")))
		fmt.Println(migrations.Print(described("says", "from")))
		for _, step := range migrations.Chain() {
			stores := make([]string, 0, len(step.Shapes))
			for store, print := range step.Shapes {
				stores = append(stores, store+"="+print)
			}
			slices.Sort(stores)
			fmt.Println(strconv.Itoa(step.Number) + " " + strings.Join(stores, " ") + " " + hex.EncodeToString([]byte(step.Says)))
		}
	default:
		fail(errors.New("usage: make <dir> <shape> [between] | newer <dir> | expect <fixture> <scratch> <out> | print"))
	}
}
