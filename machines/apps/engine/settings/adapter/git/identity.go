package git

import (
	"context"
	"crypto/sha256"
	"encoding/hex"
	"errors"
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

var _ contract.Applier = (*Identity)(nil)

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

func (i *Identity) Apply(ctx context.Context, _ catalog.Setting, values map[string]string, _ settings.Write) (settings.Change, error) {
	// invariant: a name or an email git already holds that Machines did not
	// write is the person's: apply refuses to replace it, so off never has
	// to restore a value it cannot know.
	name, email := strings.TrimSpace(values["name"]), strings.TrimSpace(values["email"])
	for _, v := range [][2]string{{"name", name}, {"email", email}} {
		if err := checked(v[0], v[1]); err != nil {
			return settings.Change{}, err
		}
	}
	change := settings.Change{Before: i.values(ctx)}
	want := []string{name, email}
	if change.Before[0].Value == name && change.Before[1].Value == email {
		change.Steps = append(change.Steps, done("git", "already set: "+nameKey+", "+emailKey))
		change.After = change.Before
		return change, nil
	}
	ours := i.ours(ctx, change.Before)
	var keys, held []string
	for n, kv := range change.Before {
		mine := slices.Contains(ours, kv.Key)
		if kv.Value != "" && kv.Value != want[n] && !mine {
			if i.read(ctx, local.Command("git", "config", "--global", kv.Key)) != kv.Value {
				return change, errors.New(kv.Key + " is set for every repository by a file `git config --global` includes, and not by Machines: remove it from that file, or drop the git-identity setting")
			}
			return change, errors.New(kv.Key + " is already set for every repository, and not by Machines: unset it with `git config --global --unset " + kv.Key + "`, or drop the git-identity setting")
		}
		if mine || kv.Value != want[n] {
			keys, held = append(keys, kv.Key), append(held, want[n])
		}
	}
	cond := i.conditional(ctx)
	for n, kv := range change.Before {
		if kv.Value != want[n] && slices.Contains(cond, kv.Key) {
			return change, errors.New(kv.Key + " is set by a file `git config --global` includes, for some repositories: remove it from that file, or drop the git-identity setting")
		}
	}
	var wrote []settings.KeyValue
	for n, kv := range change.Before {
		if kv.Value == want[n] {
			continue
		}
		if _, err := local.Must(ctx, i.run, local.Command("git", "config", "--global", kv.Key, want[n])); err != nil {
			return change, errors.Join(err, i.restore(ctx, wrote))
		}
		wrote = append(wrote, kv)
	}
	if _, err := local.Must(ctx, i.run, local.Command("git", "config", "--global", wroteKey, strings.Join(keys, ",")+":"+digestOf(held...))); err != nil {
		return change, errors.Join(err, i.restore(ctx, wrote))
	}
	change.Steps = append(change.Steps, done("git", "set: "+strings.Join(keys, ", ")))
	change.After = i.values(ctx)
	return change, nil
}

// value: puts back the keys a failed apply wrote, so the identity and its
// record agree again: a key that was unset is unset.
func (i *Identity) restore(ctx context.Context, wrote []settings.KeyValue) error {
	var errs []error
	for _, kv := range wrote {
		c := local.Command("git", "config", "--global", "--unset", kv.Key)
		if kv.Value != "" {
			c = local.Command("git", "config", "--global", kv.Key, kv.Value)
		}
		if _, err := local.Must(ctx, i.run, c); err != nil {
			errs = append(errs, err)
		}
	}
	return errors.Join(errs...)
}

func (i *Identity) Undo(ctx context.Context, _ catalog.Setting) (settings.Change, error) {
	now := i.values(ctx)
	change := settings.Change{Before: now, After: now}
	keys := i.ours(ctx, now)
	if len(keys) == 0 {
		change.Steps = append(change.Steps, done("git", "yours, kept as it is"))
		return change, nil
	}
	for _, key := range append(keys, wroteKey) {
		if _, err := local.Must(ctx, i.run, local.Command("git", "config", "--global", "--unset", key)); err != nil {
			return change, err
		}
	}
	change.Steps = append(change.Steps, done("git", "identity removed"))
	change.After = i.values(ctx)
	return change, nil
}

func checked(label, value string) error {
	if value == "" {
		return errors.New(label + " is empty: git needs one")
	}
	if strings.IndexFunc(value, unicode.IsControl) >= 0 {
		return errors.New(label + " holds a control character")
	}
	return nil
}

func digestOf(values ...string) string {
	sum := sha256.Sum256([]byte(strings.Join(values, "\x00")))
	return hex.EncodeToString(sum[:])
}
