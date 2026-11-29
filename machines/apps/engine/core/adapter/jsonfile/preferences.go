package jsonfile

import (
	"bytes"
	"encoding/json"
	"errors"
	"io/fs"
	"maps"
	"path"
	"slices"
	"sync"

	"github.com/jterrazz/studio-station/apps/engine/core/contract"
	"github.com/jterrazz/studio-station/apps/engine/core/store"
	"github.com/jterrazz/studio-station/apps/engine/platform/local"
)

const (
	FileName = "preferences.json"
	Version  = 1
)

// value: what the preferences ask of a disk: a store's reads, and the
// whole-file replace of a file the owner also edits by hand, a link
// followed to the file it names.

type PreferenceFiles interface {
	Files
	local.Rewritable
}

type Preferences struct {
	files   PreferenceFiles
	dir     string
	groups  []string
	retired []Retired

	mu     sync.Mutex
	held   bool
	gen    uint64
	stamp  store.Stamp
	absent bool
	doc    map[string]json.RawMessage
}

var (
	_ contract.Preferences = (*Preferences)(nil)
)

func NewPreferences(files PreferenceFiles, dir string, groups []string) *Preferences {
	// invariant: groups are every group station knows, in the order the file
	// writes them; a key no group names is dropped at the next write.
	return &Preferences{files: files, dir: dir, groups: slices.Clone(groups)}
}

type Retired struct {
	// value: a key the file no longer takes, and what its owner changes by hand.
	Key, Do string
}

func (p *Preferences) Retiring(keys []Retired) *Preferences {
	// invariant: a file that still holds a retired key is not read, and so never
	// written: every read and write of it answers a store.RetiredKeyError that
	// names the key and what to change by hand, until its owner did.
	p.retired = slices.Clone(keys)
	return p
}

func (p *Preferences) File() string { return path.Join(p.dir, FileName) }

func (p *Preferences) Read(group string, v any) error {
	doc, err := p.load()
	if err != nil {
		return err
	}
	raw, ok := doc[group]
	if !ok {
		return nil
	}
	if err := json.Unmarshal(raw, v); err != nil {
		return &store.UnreadableError{Path: p.File(), Cause: err}
	}
	return nil
}

func (p *Preferences) Write(group string, v any) error {
	doc, err := p.load()
	if err != nil {
		return err
	}
	doc = maps.Clone(doc)
	raw, err := json.Marshal(v)
	if err != nil {
		return err
	}
	if empty(raw) {
		delete(doc, group)
	} else {
		doc[group] = raw
	}
	return p.save(doc)
}

func (p *Preferences) load() (map[string]json.RawMessage, error) {
	// invariant: the file is read again only when it changed: a write of this
	// process (store.Written moved) or a stat that differs from the one the
	// document was read under. A file that is not there is held as absent the
	// same way, so an idle engine asking each second opens nothing.
	gen := store.Written()
	info, statErr := p.files.Stat(p.File())
	absent := errors.Is(statErr, fs.ErrNotExist)
	var stamp store.Stamp
	if statErr == nil {
		stamp = store.StampOf(info)
	}
	p.mu.Lock()
	if p.held && p.gen == gen && p.absent == absent && p.stamp == stamp && (statErr == nil || absent) {
		doc := p.doc
		p.mu.Unlock()
		return doc, nil
	}
	p.mu.Unlock()
	doc, err := p.read()
	if err != nil {
		return nil, err
	}
	if statErr == nil || absent {
		p.mu.Lock()
		p.held, p.gen, p.stamp, p.absent, p.doc = true, gen, stamp, absent, doc
		p.mu.Unlock()
	}
	return doc, nil
}

func (p *Preferences) read() (map[string]json.RawMessage, error) {
	doc := map[string]json.RawMessage{}
	data, err := p.files.ReadFile(p.File())
	if errors.Is(err, fs.ErrNotExist) {
		return doc, nil
	}
	if err != nil {
		return nil, &store.UnreadableError{Path: p.File(), Cause: err}
	}
	if err := json.Unmarshal(data, &doc); err != nil {
		return nil, &store.UnreadableError{Path: p.File(), Cause: err, Line: store.LineOf(data, err)}
	}
	var version int
	if raw, ok := doc["v"]; ok {
		if err := json.Unmarshal(raw, &version); err != nil {
			return nil, &store.UnreadableError{Path: p.File(), Cause: err}
		}
	}
	if err := store.Current(version, Version); err != nil {
		return nil, &store.UnreadableError{Path: p.File(), Cause: err}
	}
	for _, r := range p.retired {
		if _, held := doc[r.Key]; held {
			return nil, &store.UnreadableError{Path: p.File(), Cause: &store.RetiredKeyError{Key: r.Key, Do: r.Do}}
		}
	}
	return doc, nil
}

func (p *Preferences) save(doc map[string]json.RawMessage) error {
	var out bytes.Buffer
	out.WriteString("{")
	first := true
	for _, g := range p.groups {
		raw, ok := doc[g]
		if !ok {
			continue
		}
		if !first {
			out.WriteString(",")
		}
		first = false
		key, _ := json.Marshal(g)
		out.WriteString("\n  ")
		out.Write(key)
		out.WriteString(": ")
		if err := json.Indent(&out, raw, "  ", "  "); err != nil {
			return err
		}
	}
	if !first {
		out.WriteString("\n")
	}
	out.WriteString("}\n")
	if err := p.files.MkdirAll(p.dir, 0o700); err != nil {
		return &store.UnwritableError{Path: p.File(), Cause: err}
	}
	// invariant: the file is replaced whole, at once (local.Rewrite): a
	// reader, a crash or a full disk sees the document as it was or as it
	// is now, never half of one, and a preferences.json that is a link
	// stays a link, its target replaced.
	err := local.Rewrite(p.files, p.File(), 0o600, func([]byte) ([]byte, bool, error) { return out.Bytes(), true, nil })
	store.Wrote()
	if err != nil {
		return &store.UnwritableError{Path: p.File(), Cause: err}
	}
	return nil
}

func empty(raw []byte) bool {
	switch string(raw) {
	case "null", `""`, "0", "false", "{}", "[]":
		return true
	}
	return false
}
