package git

import (
	"context"
	"crypto/sha256"
	"encoding/hex"
	"errors"
	"fmt"
	"path/filepath"
	"slices"
	"strings"
	"unicode"

	"github.com/jterrazz/studio-station/apps/engine/catalog"
	"github.com/jterrazz/studio-station/apps/engine/platform/local"
	"github.com/jterrazz/studio-station/apps/engine/settings"
	"github.com/jterrazz/studio-station/apps/engine/settings/contract"
)

const (
	nameKey  = "user.name"
	emailKey = "user.email"
	// value: the key that holds the keys of the identity Machines wrote and
	// the digest of their values, `user.name,user.email:<sha256>`, so off
	// takes back only those keys, and only while they hold what it wrote.
	wroteKey = "station.identity"
)

type Identity struct{ run local.Runner }

var (
	_ contract.Applier = (*Identity)(nil)
	_ contract.Valued  = (*Identity)(nil)
)

func NewIdentity(run local.Runner) *Identity { return &Identity{run: run} }

func (*Identity) Kind() catalog.EffectKind { return catalog.ProcGitIdentity.Kind() }

func (i *Identity) Observe(ctx context.Context, it catalog.Setting) (settings.Observation, error) {
	now := i.values(ctx)
	o := settings.Observation{State: catalog.StateAbsent, Before: now, After: settings.Sets(it), Digest: digestOf(now[0].Value, now[1].Value)}
	if now[0].Value != "" && now[1].Value != "" {
		o.State, o.Detail = catalog.StateOK, now[0].Value+" <"+now[1].Value+">"
	}
	return o, nil
}

func (i *Identity) read(ctx context.Context, c local.Cmd) string {
	c.Timeout = readBudget
	v, _ := local.Read(ctx, i.run, c)
	return v
}

// invariant: the identity is read as git reads it for every repository,
// the files `git config --global` reads through `[include]` included, so
// a name or an email the person keeps in an included file is theirs,
// never empty.
func (i *Identity) values(ctx context.Context) []settings.KeyValue {
	out := make([]settings.KeyValue, 0, 2)
	for _, key := range []string{nameKey, emailKey} {
		out = append(out, settings.KeyValue{Key: key, Value: i.read(ctx, local.Command("git", "config", "--global", "--includes", key))})
	}
	return out
}

// value: the keys of the identity a file of an `[includeIf]` that
// `git config --global` reads sets, for the repositories its condition
// names alone: a
// read outside them never sees it, and a key Machines writes after it
// would replace it there.
func (i *Identity) conditional(ctx context.Context) []string {
	listed := i.read(ctx, local.Command("git", "config", "--global", "--includes", "--null", "--show-origin", "--type=path", "--get-regexp", `^includeif\..*\.path$`))
	fields := strings.Split(listed, "\x00")
	var out []string
	for n := 0; n+1 < len(fields); n += 2 {
		origin := strings.TrimPrefix(fields[n], "file:")
		_, file, _ := strings.Cut(fields[n+1], "\n")
		if file == "" {
			continue
		}
		if !filepath.IsAbs(file) {
			file = filepath.Join(filepath.Dir(origin), file)
		}
		for _, key := range []string{nameKey, emailKey} {
			if !slices.Contains(out, key) && i.read(ctx, local.Command("git", "config", "--file", file, "--includes", key)) != "" {
				out = append(out, key)
			}
		}
	}
	return out
}

// value: the keys of the identity Machines wrote that still hold what it
// wrote; none when no record is there or a hand changed one of them since.
func (i *Identity) ours(ctx context.Context, now []settings.KeyValue) []string {
	list, sum, ok := strings.Cut(i.read(ctx, local.Command("git", "config", "--global", wroteKey)), ":")
	if !ok || list == "" {
		return nil
	}
	keys := strings.Split(list, ",")
	held := make([]string, 0, len(keys))
	for _, k := range keys {
		at := slices.IndexFunc(now, func(kv settings.KeyValue) bool { return kv.Key == k })
		if at < 0 {
			return nil
		}
		held = append(held, now[at].Value)
	}
	if digestOf(held...) != sum {
		return nil
	}
	return keys
}

// invariant: an apply killed after its record and before its last key
// leaves a record of the values it was writing: the next apply of the same
// values takes each key that already holds its value as one Machines
// wrote, so the record it writes names them all and off takes them all.
func (i *Identity) begun(ctx context.Context, now []settings.KeyValue, want []string) []string {
	list, sum, ok := strings.Cut(i.read(ctx, local.Command("git", "config", "--global", wroteKey)), ":")
	if !ok || list == "" {
		return nil
	}
	var written, wanted []string
	for k := range strings.SplitSeq(list, ",") {
		at := slices.IndexFunc(now, func(kv settings.KeyValue) bool { return kv.Key == k })
		if at < 0 {
			return nil
		}
		wanted = append(wanted, want[at])
		if now[at].Value == want[at] {
			written = append(written, k)
		}
	}
	if digestOf(wanted...) != sum {
		return nil
	}
	return written
}

// value: what an apply of a name and an email does with the identity git
// holds: nothing when git holds both (same); else the keys its record
// names and the values it holds for them (keys, held); or the sentence of
// the key it leaves as it is (left).

type meeting struct {
	same       bool
	keys, held []string
	left       string
}

const leftAsItIs = "it is left as it is; "

// invariant: a name or an email git already holds that Machines did not
// write is the person's: an apply leaves it, so off never has to restore a
// value it cannot know. This is the one comparison of the values given
// with what git holds: Apply acts on it and Given answers by it.
func (i *Identity) meet(ctx context.Context, now []settings.KeyValue, want []string) meeting {
	if now[0].Value == want[0] && now[1].Value == want[1] {
		return meeting{same: true}
	}
	ours := i.ours(ctx, now)
	if ours == nil {
		ours = i.begun(ctx, now, want)
	}
	var m meeting
	for n, kv := range now {
		mine := slices.Contains(ours, kv.Key)
		if kv.Value != "" && kv.Value != want[n] && !mine {
			if i.read(ctx, local.Command("git", "config", "--global", kv.Key)) != kv.Value {
				return meeting{left: kv.Key + " is set for every repository by a file `git config --global` includes, to another value than the one given, and not by Machines: " + leftAsItIs + "remove it from that file, or drop the git-identity setting"}
			}
			return meeting{left: kv.Key + " is already set for every repository to another value than the one given, and not by Machines: " + leftAsItIs + "unset it with `git config --global --unset " + kv.Key + "`, or drop the git-identity setting"}
		}
		if mine || kv.Value != want[n] {
			m.keys, m.held = append(m.keys, kv.Key), append(m.held, want[n])
		}
	}
	cond := i.conditional(ctx)
	for n, kv := range now {
		if kv.Value != want[n] && slices.Contains(cond, kv.Key) {
			return meeting{left: kv.Key + " is set by a file `git config --global` includes, for some repositories: " + leftAsItIs + "remove it from that file, or drop the git-identity setting"}
		}
	}
	return m
}

// value: the name and the email given, trimmed, or why git takes none of
// them: a value that is empty or holds a control character.
func wanted(values map[string]string) (want []string, bad string) {
	name, email := strings.TrimSpace(values["name"]), strings.TrimSpace(values["email"])
	for _, v := range [][2]string{{"name", name}, {"email", email}} {
		if why := checked(v[0], v[1]); why != "" {
			return nil, why
		}
	}
	return []string{name, email}, ""
}

func (i *Identity) Given(ctx context.Context, _ catalog.Setting, values map[string]string) (settings.Given, error) {
	want, bad := wanted(values)
	if bad != "" {
		return settings.Given{Left: bad}, nil
	}
	m := i.meet(ctx, i.values(ctx), want)
	return settings.Given{Held: m.same, Left: m.left}, nil
}

func (i *Identity) Apply(ctx context.Context, _ catalog.Setting, values map[string]string, _ settings.Write) (settings.Change, error) {
	want, bad := wanted(values)
	if bad != "" {
		return settings.Change{}, errors.New(bad)
	}
	change := settings.Change{Before: i.values(ctx)}
	m := i.meet(ctx, change.Before, want)
	if m.same {
		change.Steps = append(change.Steps, done("git", "already set: "+nameKey+", "+emailKey))
		change.After = change.Before
		return change, nil
	}
	if m.left != "" {
		return change, errors.New(m.left)
	}
	keys, held := m.keys, m.held
	// invariant: the record is written before the first key it names, so a
	// key Machines changed is never left with no record at all: a write
	// that fails after it puts the keys back, then the record, and a key
	// it cannot put back is recorded as it stands and named in the error.
	earlier := i.read(ctx, local.Command("git", "config", "--global", wroteKey))
	if err := i.record(ctx, keys, held); err != nil {
		return change, fmt.Errorf("nothing was written, and the identity is as it was: %w", err)
	}
	var wrote []settings.KeyValue
	for n, kv := range change.Before {
		if kv.Value == want[n] {
			continue
		}
		if _, err := local.Must(ctx, i.run, local.Command("git", "config", "--global", kv.Key, want[n])); err != nil {
			err = i.putBack(ctx, kv.Key, err, wrote, keys, earlier)
			change.After = i.values(ctx)
			return change, err
		}
		wrote = append(wrote, kv)
	}
	change.Steps = append(change.Steps, done("git", "set: "+strings.Join(keys, ", ")))
	change.After = i.values(ctx)
	return change, nil
}

func (i *Identity) record(ctx context.Context, keys, held []string) error {
	_, err := local.Must(ctx, i.run, local.Command("git", "config", "--global", wroteKey, strings.Join(keys, ",")+":"+digestOf(held...)))
	return err
}

// value: the record of the keys among these that hold a value now, as they
// stand, so off takes back exactly what Machines left there.
func (i *Identity) recordStanding(ctx context.Context, keys []string) error {
	var standing, held []string
	for _, kv := range i.values(ctx) {
		if kv.Value != "" && slices.Contains(keys, kv.Key) {
			standing, held = append(standing, kv.Key), append(held, kv.Value)
		}
	}
	return i.record(ctx, standing, held)
}

// invariant: after a write git refused, the identity and its record are as
// they were, or the error names each key left changed and whether the
// record holds it: a key that was unset is unset again, and one that
// cannot be put back is recorded as Machines', so off still takes it.
func (i *Identity) putBack(ctx context.Context, refused string, cause error, wrote []settings.KeyValue, keys []string, earlier string) error {
	var left []string
	for _, kv := range wrote {
		c := local.Command("git", "config", "--global", "--unset", kv.Key)
		if kv.Value != "" {
			c = local.Command("git", "config", "--global", kv.Key, kv.Value)
		}
		if _, err := local.Must(ctx, i.run, c); err != nil {
			left = append(left, kv.Key)
		}
	}
	if len(left) == 0 {
		c := local.Command("git", "config", "--global", "--unset", wroteKey)
		if earlier != "" {
			c = local.Command("git", "config", "--global", wroteKey, earlier)
		}
		if _, err := local.Must(ctx, i.run, c); err != nil {
			return fmt.Errorf("%s was not written, and the identity is as it was, but its record (%s) could not be put back: %w", refused, wroteKey, errors.Join(cause, err))
		}
		return fmt.Errorf("%s was not written, and the identity is as it was: %w", refused, cause)
	}
	if err := i.recordStanding(ctx, keys); err != nil {
		return fmt.Errorf("%s was not written, and %s could not be put back: %w", refused, strings.Join(left, ", "), unrecorded(left, "holds the new value", errors.Join(cause, err)))
	}
	return fmt.Errorf("%s was not written, and %s could not be put back: %s holds the new value, recorded as Machines', so turning git-identity off takes it back: %w", refused, strings.Join(left, ", "), strings.Join(left, ", "), cause)
}

func unrecorded(keys []string, state string, cause error) error {
	unsets := make([]string, 0, len(keys))
	for _, k := range keys {
		unsets = append(unsets, "`git config --global --unset "+k+"`")
	}
	return fmt.Errorf("%s %s and its record could not be written: unset it with %s: %w", strings.Join(keys, ", "), state, strings.Join(unsets, ", "), cause)
}

func (i *Identity) Undo(ctx context.Context, _ catalog.Setting) (settings.Change, error) {
	// invariant: off never calls a key Machines wrote the person's: with no
	// record the identity is theirs; with a record its values no longer
	// match, it is said changed, and kept. An unset git refuses leaves the
	// keys still set under a record of their own, so the next off takes them.
	now := i.values(ctx)
	change := settings.Change{Before: now, After: now}
	keys := i.ours(ctx, now)
	if len(keys) == 0 {
		detail := "yours, kept as it is"
		if i.read(ctx, local.Command("git", "config", "--global", wroteKey)) != "" {
			detail = "changed since Machines wrote it, kept as it is"
		}
		change.Steps = append(change.Steps, done("git", detail))
		return change, nil
	}
	for n, key := range keys {
		_, err := local.Must(ctx, i.run, local.Command("git", "config", "--global", "--unset", key))
		if err == nil {
			continue
		}
		change.After = i.values(ctx)
		if n == 0 {
			return change, fmt.Errorf("%s was not unset, and the identity is as it was: %w", key, err)
		}
		if failed := i.recordStanding(ctx, keys[n:]); failed != nil {
			return change, fmt.Errorf("%s was not unset: %w", key, unrecorded(keys[n:], "is still set", errors.Join(err, failed)))
		}
		return change, fmt.Errorf("%s was not unset: it is still set, recorded as Machines', so the next off takes it: %w", key, err)
	}
	change.After = i.values(ctx)
	if _, err := local.Must(ctx, i.run, local.Command("git", "config", "--global", "--unset", wroteKey)); err != nil {
		return change, fmt.Errorf("the identity is removed, but its record (%s) is not: %w", wroteKey, err)
	}
	change.Steps = append(change.Steps, done("git", "identity removed"))
	return change, nil
}

func checked(label, value string) string {
	if value == "" {
		return label + " is empty: git needs one"
	}
	if strings.IndexFunc(value, unicode.IsControl) >= 0 {
		return label + " holds a control character"
	}
	return ""
}

func digestOf(values ...string) string {
	sum := sha256.Sum256([]byte(strings.Join(values, "\x00")))
	return hex.EncodeToString(sum[:])
}
