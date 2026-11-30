package engine

import (
	"bytes"
	"context"
	"encoding/base64"
	"encoding/json"
	"errors"
	"flag"
	"fmt"
	"io"
	"math/rand/v2"
	"slices"
	"strings"
	"sync"
	"testing"
	"time"

	core "spwn.sh/core/engine/engine"
	system "spwn.sh/core/engine/system/contract"
	systems "spwn.sh/core/engine/system/specs/fake"
	"spwn.sh/core/engine/vault"
	"spwn.sh/core/kernel/call"
	"spwn.sh/core/kernel/command"
	"spwn.sh/core/kernel/confirmation"
	"spwn.sh/core/kernel/failure"
	"spwn.sh/core/kernel/record"
	"spwn.sh/core/kernel/secret"
	"spwn.sh/primitives/journal"
)

// value: the seed a run of the property draws its secrets from; zero draws a new one, which the run prints.
var seeded = flag.Uint64("secret-seed", 0, "the seed the secrets of the property are drawn from")

// value: the rounds the property runs, each with secrets of every family drawn anew.
const rounds = 64

var (
	leaked = failure.Mode{Code: "specimen.leaked", Type: failure.Failed, When: "the tool refused", Repair: "ask it again"}
	inner  = failure.Mode{Code: "specimen.inner", Type: failure.Refused, When: "the inner step refused", Repair: "fix the inner step"}
)

type asking struct{}

type noted struct {
	Note string       `json:"note"`
	Key  secret.Value `json:"key"`
}

// value: one secret the screen does not know: the family it was drawn from and its clear bytes.
type drawnSecret struct {
	family string
	plain  string
}

// value: a character of a time or a number, which a short secret made of these alone would meet in any log line.
const timeWords = "0123456789:TZ.-+"

func pick(r *rand.Rand, from string, n int) string {
	b := make([]byte, n)
	for i := range b {
		b[i] = from[r.IntN(len(from))]
	}
	return string(b)
}

// value: one secret of each family no shape of the screen names: bytes of any value, a short printable one, and
// words apart by spaces.
func unknown(r *rand.Rand) []drawnSecret {
	raw := make([]byte, 12+r.IntN(37))
	for i := range raw {
		raw[i] = byte(r.IntN(256))
	}
	printable := make([]byte, 0, 94)
	for c := byte(0x21); c <= 0x7e; c++ {
		printable = append(printable, c)
	}
	short := pick(r, string(printable), 4+r.IntN(4))
	for strings.Trim(short, timeWords) == "" {
		short = pick(r, string(printable), 4+r.IntN(4))
	}
	words := make([]string, 2+r.IntN(3))
	for i := range words {
		words[i] = pick(r, "abcdefghijklmnopqrstuvwxyz", 3+r.IntN(5))
	}
	return []drawnSecret{{"random bytes", string(raw)}, {"a short one", short}, {"one with spaces", strings.Join(words, " ")}}
}

// invariant: a secret the property draws is one the screen leaves whole, alone and among words, so that what keeps
// it from crossing is that it is held as a `secret.Value`, never that a shape of the screen matched it.
func screened(plain string) bool {
	return secret.Kept(plain) != plain || !strings.Contains(secret.Kept("the tool said "+plain+" and stopped"), plain)
}

func confirmed(name string) func(asking) confirmation.Action {
	return func(asking) confirmation.Action {
		return confirmation.Action{Consequence: "the specimen " + name + " runs"}
	}
}

// value: every place a call puts a secret it holds as a value: the subject of its failure, the words of its cause,
// a failure its cause holds, its answer, the documents of a watch and the failure it ends on, and a panic, whether it
// panics with the value or with its clear bytes. Every call but the watch is an act, so the journal keeps a line of it.
func holding(key secret.Value) []call.Handler {
	held := any(noted{Note: "signed in", Key: key})
	shown := any(key)
	return []call.Handler{
		call.Bind(call.Declaration[asking, struct{}]{Name: "specimen.subject", Summary: "Fail about the key.", Example: "specimen subject", Errors: []failure.Mode{leaked}, Confirm: confirmed("subject")}, func(context.Context, asking) (struct{}, error) {
			return struct{}{}, leaked.Of("signed with " + fmt.Sprint(shown))
		}),
		call.Bind(call.Declaration[asking, struct{}]{Name: "specimen.cause", Summary: "Fail because of the key.", Example: "specimen cause", Errors: []failure.Mode{leaked}, Confirm: confirmed("cause")}, func(context.Context, asking) (struct{}, error) {
			return struct{}{}, leaked.Because("the step", fmt.Errorf("the tool said %v, %s, %q, %+v and %#v", shown, shown, shown, held, held))
		}),
		call.Bind(call.Declaration[asking, struct{}]{Name: "specimen.held", Summary: "Fail by a failure held.", Example: "specimen held", Errors: []failure.Mode{leaked}, Confirm: confirmed("held")}, func(context.Context, asking) (struct{}, error) {
			return struct{}{}, leaked.Because("the step", fmt.Errorf("asked twice: %w", inner.Because(fmt.Sprint(shown), errors.New(fmt.Sprint(held)))))
		}),
		call.Bind(call.Declaration[asking, noted]{Name: "specimen.answer", Summary: "Answer the key.", Example: "specimen answer", Confirm: confirmed("answer")}, func(context.Context, asking) (noted, error) {
			return held.(noted), nil
		}),
		call.BindWatch(call.Declaration[asking, noted]{Name: "specimen.progress", Summary: "Say the progress, then fail.", Example: "specimen progress", Errors: []failure.Mode{leaked}}, func(_ context.Context, _ asking, each func(noted)) error {
			each(held.(noted))
			return leaked.Of(fmt.Sprint(held))
		}),
		call.Bind(call.Declaration[asking, struct{}]{Name: "specimen.panics", Summary: "Panic with the key.", Example: "specimen panics", Confirm: confirmed("panics")}, func(context.Context, asking) (struct{}, error) {
			panic(held)
		}),
		call.Bind(call.Declaration[asking, struct{}]{Name: "specimen.spills", Summary: "Panic with the key's clear bytes.", Example: "specimen spills", Confirm: confirmed("spills")}, func(context.Context, asking) (struct{}, error) {
			panic("signed with " + string(key.Reveal()))
		}),
		call.Bind(call.Declaration[asking, struct{}]{Name: "specimen.keychain", Summary: "Keep the key where security says it back.", Example: "specimen keychain", Errors: []failure.Mode{leaked}, Confirm: confirmed("keychain")}, func(ctx context.Context, _ asking) (struct{}, error) {
			var refused []error
			for _, says := range tellers(key) {
				keys := vault.KeychainFile(&systems.Runner{Programs: map[string]systems.Program{"/usr/bin/security": {Answers: says}}}, "/Users/owner/Library/Keychains/login.keychain-db")
				refused = append(refused, keys.Keep(ctx, "vault.deploy-token", key))
			}
			return struct{}{}, leaked.Because("the keychain", errors.Join(refused...))
		}),
	}
}

// value: a `security` that says back on its errors what it was told, as the real one does with a line it splits:
// the whole line, the value as it was told in two pieces, and the value in clear, each with an exit that refuses.
func tellers(key secret.Value) []func(system.Command) system.Ran {
	told := base64.StdEncoding.EncodeToString(key.Reveal())
	return []func(system.Command) system.Ran{
		func(c system.Command) system.Ran {
			return system.Ran{Errors: "security: unknown command \"" + string(c.Input.Reveal()) + "\": returned 1\n", Exit: 1}
		},
		func(system.Command) system.Ran {
			return system.Ran{Errors: "security: unknown command \"" + told[:len(told)/2] + "\"\nsecurity: unknown command \"" + told[len(told)/2:] + "\"\n", Exit: 1}
		},
		func(system.Command) system.Ran {
			return system.Ran{Errors: "add-generic-password: " + string(key.Reveal()) + "\n", Exit: 2}
		},
	}
}

// value: one end of a connection held in memory: what it reads, and what it writes.
type end struct {
	in  *io.PipeReader
	out *io.PipeWriter
}

func (e end) Read(b []byte) (int, error)  { return e.in.Read(b) }
func (e end) Write(b []byte) (int, error) { return e.out.Write(b) }

func (e end) Close() error {
	_ = e.in.Close()
	return e.out.Close()
}

// value: the two ends of a connection held in memory, each write handed to the other end's read.
func joined() (end, end) {
	toHere, fromThere := io.Pipe()
	toThere, fromHere := io.Pipe()
	return end{in: toHere, out: fromHere}, end{in: toThere, out: fromThere}
}

// value: what every surface carried after each call held the key was asked, through the engine as it serves: by
// name across a connection, then by its words as a face asks it, with the word given to each act.
func surfaces(t *testing.T, key secret.Value) map[string]string {
	t.Helper()
	var log, wire bytes.Buffer
	shelf := record.InProcess()
	kept := journal.Compose(shelf, func() time.Time { return time.Date(2026, 11, 30, 9, 0, 0, 0, time.UTC) })
	var notices []string
	var noticed sync.Mutex
	ended := func(name string, _ time.Duration, err error) {
		notice, told := core.Told(name, time.Hour, err)
		noticed.Lock()
		defer noticed.Unlock()
		if told {
			notices = append(notices, fmt.Sprintf("%+v", notice))
		}
	}
	handlers := Process{Calls: holding(key), Keep: kept.Keep, Ended: ended}.guarded(&sync.Mutex{}, context.Background(), &log)
	across := make([]call.Handler, len(handlers))
	for i, handler := range handlers {
		across[i] = command.Remote(handler.Meta(), func() (io.ReadWriteCloser, error) {
			here, there := joined()
			go func() {
				defer there.Close()
				_ = command.Serve(context.Background(), struct {
					io.Reader
					io.Writer
				}{there, io.MultiWriter(&wire, there)}, handlers)
			}()
			return here, nil
		})
	}
	ctx := confirmation.Given(context.Background())
	var failed, answered, documents, faced []string
	for _, remote := range across {
		out, err := remote.Invoke(ctx, nil, func(document any) { documents = append(documents, fmt.Sprintf("%+v", document)) })
		answered = append(answered, fmt.Sprintf("%+v", out))
		failed = append(failed, said(err))
		words := strings.Split(remote.Meta().Name, ".")
		if remote.Meta().Confirms {
			words = append(words, "--yes")
		}
		_, told, refused := command.Program{Name: "spwn", Calls: across}.Told(context.Background(), words)
		faced = append(faced, told, refused)
	}
	rows, err := shelf.All(context.Background())
	if err != nil {
		t.Fatal(err)
	}
	var lines []string
	for _, row := range rows {
		lines = append(lines, row.Store+" "+row.Key+" "+string(row.Document))
	}
	if len(lines) == 0 || !strings.Contains(log.String(), "specimen.subject refused: specimen.leaked") {
		t.Fatalf("the journal kept %q and the log %q, want a line of each act that ended and of each call refused", lines, log.String())
	}
	noticed.Lock()
	defer noticed.Unlock()
	if !slices.ContainsFunc(notices, func(notice string) bool { return strings.Contains(notice, "specimen.subject failed: specimen.leaked") }) {
		t.Fatalf("the notices told %q, want one of each act that ended", notices)
	}
	return map[string]string{
		"the wire":                wire.String(),
		"the failure read back":   strings.Join(failed, " | "),
		"the answer read back":    strings.Join(answered, " | "),
		"the documents read back": strings.Join(documents, " | "),
		"what a face is handed":   strings.Join(faced, " | "),
		"the engine's log":        log.String(),
		"the journal":             strings.Join(lines, "\n"),
		"the notices":             strings.Join(notices, "\n"),
	}
}

// value: every word a failure says, as a reader reads it: its sentence, its subject, the words of its cause, and the
// same of each failure its cause holds.
func said(err error) string {
	var words []string
	for e := failure.From(err); e != nil; {
		words = append(words, e.Error(), e.Subject, e.Said())
		var held *failure.Error
		if e.Cause == nil || !errors.As(e.Cause, &held) {
			break
		}
		e = held
	}
	return strings.Join(words, " | ")
}

// invariant: the one property of a secret the engine holds: a call that holds it as a `secret.Value` and puts it in
// its failure, the cause of it, a failure that cause holds, its answer, a watch's documents, a panic, or the refusal of
// the vault's keychain whose `security` says the value back on its errors, whole or in pieces, leaves no byte
// of it on the wire, in what is read back on the other side, in what a face is handed, in the engine's log, in the
// journal, or in the notice told of an act that ended, every act told as one that ran long. The secrets are of no shape the screen knows, drawn anew each round from a seed the run prints, so what
// keeps them is the value they are held in and the catch of a panic, never a match of the screen.
func TestNoSecretHeldAsAValueCrossesTheEngine(t *testing.T) {
	seed := *seeded
	if seed == 0 {
		seed = rand.Uint64()
	}
	t.Logf("seed %d: run again with -args -secret-seed=%d", seed, seed)
	r := rand.New(rand.NewPCG(seed, 2026))
	for round := range rounds {
		for _, drawn := range unknown(r) {
			if screened(drawn.plain) {
				continue
			}
			carried := surfaces(t, secret.Hold("vault:deploy-token", []byte(drawn.plain)))
			var where []string
			for surface, text := range carried {
				if holds(text, drawn.plain) {
					where = append(where, surface)
				}
			}
			if len(where) == 0 {
				continue
			}
			control := surfaces(t, secret.Hold("vault:deploy-token", nil))
			if holds(strings.Join(mapped(control), "\n"), drawn.plain) {
				continue
			}
			slices.Sort(where)
			t.Fatalf("seed %d, round %d, %s %q: carried by %s", seed, round, drawn.family, drawn.plain, strings.Join(where, ", "))
		}
	}
}

// value: whether text holds the secret, in clear or as a JSON string writes it.
func holds(text, plain string) bool {
	quoted, _ := json.Marshal(plain)
	return strings.Contains(text, plain) || strings.Contains(text, string(quoted[1:len(quoted)-1]))
}

func mapped(surfaces map[string]string) []string {
	var all []string
	for _, text := range surfaces {
		all = append(all, text)
	}
	return all
}
