package dotfile

import (
	"bytes"
	"fmt"
	"io/fs"
	"slices"
	"strconv"
	"strings"
	"unicode/utf8"

	"github.com/jterrazz/studio-station/apps/engine/catalog"
	"github.com/jterrazz/studio-station/apps/engine/core/textblock"
	"github.com/jterrazz/studio-station/apps/engine/settings"
)

// invariant: a fragment, the file it goes into and the record are each
// measured before they are read, and once more as read: one past its
// bound is refused unread.
func (a *Applier) ours(from, refusal string) ([]byte, error) {
	info, err := fs.Stat(a.o.Ours, from)
	if err != nil {
		return nil, err
	}
	if info.Size() > maxFragment {
		return nil, fmt.Errorf("the fragment %s is past 256 KiB: %s", from, refusal)
	}
	data, err := atMost(a.o.Ours.Open, from, maxFragment)
	if err == nil && len(data) > maxFragment {
		return nil, fmt.Errorf("the fragment %s is past 256 KiB: %s", from, refusal)
	}
	return data, err
}

func (a *Applier) fragment(c catalog.Copy) (*node, error) {
	data, err := a.ours(c.From, "none that large is merged")
	if err != nil {
		return nil, err
	}
	frag, err := parse(data)
	switch {
	case err != nil:
		return nil, fmt.Errorf("the fragment %s %w", c.From, err)
	case frag.shape != object:
		return nil, fmt.Errorf("the fragment %s holds no JSON object to merge", c.From)
	case len(leaves(frag, "")) == 0:
		return nil, fmt.Errorf("the fragment %s writes no value", c.From)
	}
	return frag, nil
}

// invariant: a file Machines merges into is the owner's, so one it cannot
// read whole as strict JSON, or past the bound, is refused and never
// rewritten.
func parseTarget(to string, data []byte) (*node, error) {
	switch {
	case len(data) > maxTarget:
		return nil, fmt.Errorf("%s is past 1 MiB: Machines merges into no file that large", to)
	case len(bytes.TrimSpace(data)) == 0:
		return nil, fmt.Errorf("%s is empty: Machines merges only into a JSON object; write {} in it, or delete it, and apply again", to)
	case bytes.HasPrefix(data, []byte{0xEF, 0xBB, 0xBF}):
		return nil, fmt.Errorf("%s starts with a byte order mark, which strict JSON has not: Machines writes nothing into it", to)
	}
	if _, err := layoutOf(to, data); err != nil {
		return nil, err
	}
	tree, err := parse(data)
	switch {
	case err != nil:
		return nil, fmt.Errorf("%s %w: Machines writes nothing into it", to, err)
	case tree.shape != object:
		return nil, fmt.Errorf("%s holds no JSON object: Machines writes nothing into it", to)
	}
	return tree, nil
}

// value: what apply makes of the file's bytes: the merged text, what it
// wrote, and the owner's values it kept, the fragment's own first, then
// those of Machines' earlier values he changed since.
func mergeInto(to string, data []byte, there bool, frag *node, old []entry, rivals []written) (out []byte, w *merging, kept []string, err error) {
	tree := &node{shape: object}
	if there {
		if tree, err = parseTarget(to, data); err != nil {
			return nil, nil, nil, err
		}
	}
	w = newMerging(old, rivals)
	w.object(tree, frag, "")
	stale := takeBack(tree, w.stale())
	return encoded(tree, data, there), w, append(w.kept, stale.kept...), nil
}

// value: the tree in the file's layout: its indent and line end, and its
// last line end when it had one; a file Machines makes ends with one.
func encoded(tree *node, data []byte, there bool) []byte {
	l, _ := layoutOf("", data)
	out := tree.encode(l)
	if !there || bytes.HasSuffix(data, []byte("\n")) {
		out = append(out, l.eol...)
	}
	return out
}

func (a *Applier) seeMerge(c catalog.Copy, old []entry, rivals []written) (seen, error) {
	frag, err := a.fragment(c)
	if err != nil {
		return seen{}, err
	}
	_, data, there, err := a.target(c.To, catalog.WriteMerge)
	if err != nil {
		return seen{}, err
	}
	after, m, _, err := mergeInto(c.To, data, there, frag, old, rivals)
	if err != nil {
		return seen{}, err
	}
	// invariant: the file is as Machines writes it when apply would write
	// nothing: a value of the owner's a merge keeps is his, not a drift;
	// one the fragment sets otherwise is kept, and said, never read as
	// applied; one another setting's record holds is said that setting's.
	s := seen{same: there && bytes.Equal(after, data)}
	for _, p := range m.kept {
		if other := m.held[p]; other != "" {
			s.held = append(s.held, settings.HeldBy(c.To+" "+p, other))
			continue
		}
		s.kept = append(s.kept, c.To+" "+p)
	}
	if !s.same {
		s.diff = settings.UnifiedDiff(string(after), string(data), "Machines' "+c.To, c.To)
	}
	if !there {
		return s, nil
	}
	tree, _ := parseTarget(c.To, data)
	material := []byte(c.To + "\x00")
	for _, l := range leaves(frag, "") {
		n, _, _ := tree.at(l.pointer)
		switch {
		case n == nil:
		case l.element:
			if n.shape == array && slices.ContainsFunc(n.items, l.val.equal) {
				s.there = true
				material = append(material, l.pointer+"\x00[]"+l.val.digest()+"\x00"...)
			}
		case l.val.shape != scalar && len(l.val.keys)+len(l.val.items) == 0 && n.shape == l.val.shape:
			// invariant: an empty object or array of the fragment is a
			// container Machines makes; what the owner puts in it is his,
			// so only its shape is Machines' to read, never his keys.
			s.there = true
			material = append(material, l.pointer+"\x00"+string(l.val.canonical())+"\x00"...)
		default:
			s.there = true
			material = append(append(append(material, l.pointer+"\x00"...), n.canonical()...), 0)
		}
	}
	s.there, s.material = s.there || s.same, material
	return s, nil
}

func (a *Applier) applyMerge(r *record, setting string, c catalog.Copy) ([]settings.ChangeStep, error) {
	frag, err := a.fragment(c)
	if err != nil {
		return nil, err
	}
	at, data, there, err := a.target(c.To, catalog.WriteMerge)
	if err != nil {
		return nil, err
	}
	w, _ := r.of(setting, c.To)
	out, m, kept, err := mergeInto(c.To, data, there, frag, w.Values, r.rivals(setting, c.To))
	if err != nil {
		return nil, err
	}
	step := settings.ChangeStep{Label: c.To, State: catalog.StateOK, Detail: "as Machines wrote it: nothing written"}
	w.Values = m.now
	if err := a.fits(r, w); err != nil {
		return nil, err
	}
	if !there || !bytes.Equal(out, data) {
		if err := a.land(r, &w, at, out, seenAs(data, there)); err != nil {
			return nil, err
		}
		step.Detail = mergedWords(frag, m.kept)
	}
	if len(w.Values) > 0 || w.Made {
		r.put(w)
	} else {
		r.drop(setting, c.To)
	}
	// invariant: a merge that wrote nothing and holds nothing of Machines'
	// is said by its kept values alone, never as Machines wrote it.
	steps := []settings.ChangeStep{step}
	if there && bytes.Equal(out, data) && len(w.Values) == 0 && len(m.kept) > 0 {
		steps = nil
	}
	for i, p := range kept {
		if slices.Contains(kept[:i], p) {
			continue
		}
		if other := m.held[p]; other != "" {
			steps = append(steps, settings.ChangeStep{Label: c.To + " " + p, State: catalog.StateDegraded, Detail: keptWords(nil, []string{settings.HeldBy("", other)})})
			continue
		}
		if slices.Contains(m.kept, p) {
			steps = append(steps, settings.ChangeStep{Label: c.To + " " + p, State: catalog.StateDegraded, Detail: unapplied})
			continue
		}
		steps = append(steps, keptSteps(c.To, []string{p})...)
	}
	return steps, nil
}

// value: what a merge wrote, named from the fragment itself: a value by
// its pointer, an element by the array it went into, none under a value of
// the owner's kept; two are named and the rest counted.
func mergedWords(frag *node, kept []string) string {
	var names []string
	for _, l := range leaves(frag, "") {
		if slices.ContainsFunc(kept, func(k string) bool { return l.pointer == k || strings.HasPrefix(l.pointer, k+"/") }) {
			continue
		}
		name := l.pointer
		if l.element {
			name = "an entry in " + l.pointer
		}
		if !slices.Contains(names, name) {
			names = append(names, name)
		}
	}
	switch len(names) {
	case 0:
		return "merged"
	case 1, 2:
		return "merged " + strings.Join(names, " and ")
	}
	return "merged " + names[0] + ", " + names[1] + " and " + strconv.Itoa(len(names)-2) + " more"
}

// value: what a value of the owner's the fragment sets otherwise leaves
// true: his, and the setting not in effect there.
const unapplied = "kept: still yours, not this setting's value, so it does not hold"

// value: the one sentence of the values kept where the setting sets
// others: the owner's, by file and pointer, then each one another
// setting's record holds, named that setting's and never his.
func keptWords(yours, held []string) string {
	parts := held
	if len(yours) > 0 {
		parts = append([]string{strings.Join(yours, ", ") + " still yours"}, held...)
	}
	return "kept: " + strings.Join(parts, ", ") + ", not this setting's value, so it does not hold"
}

func (a *Applier) undoMerge(r *record, setting string, c catalog.Copy) ([]settings.ChangeStep, error) {
	at, data, there, err := a.target(c.To, catalog.WriteMerge)
	if err != nil {
		return nil, err
	}
	w, held := r.of(setting, c.To)
	switch {
	case !there:
		r.drop(setting, c.To)
		return nil, nil
	case held < 0:
		return []settings.ChangeStep{{Label: c.To, State: catalog.StateOK, Detail: "no record of a value Machines wrote: left as it is"}}, nil
	}
	tree, err := parseTarget(c.To, data)
	if err != nil {
		return nil, err
	}
	t := takeBack(tree, w.Values)
	step := settings.ChangeStep{Label: c.To, State: catalog.StateOK, Detail: "taken back"}
	// invariant: the file is written only when the take-back removed
	// something from it: one it took nothing from keeps its bytes, its
	// layout included, and never reads taken back.
	gone := false
	switch {
	case w.Made && len(tree.keys) == 0 && a.direct(c.To):
		if err := a.unmake(w, at, data); err != nil {
			return nil, err
		}
		step.Detail, gone = "removed", true
	case t.removed > 0:
		if err := a.files.Swap(at, seenAs(data, true), encoded(tree, data, true), 0o600); err != nil {
			return nil, err
		}
	case len(t.kept)+len(t.elements) > 0:
		step.Detail = "nothing taken back"
	default:
		step.Detail = "nothing of Machines' left"
	}
	if !gone {
		r.handOver(w, t.stays)
	}
	r.drop(setting, c.To)
	steps := append([]settings.ChangeStep{step}, keptSteps(c.To, t.kept)...)
	for i, p := range t.elements {
		if !slices.Contains(t.elements[:i], p) {
			steps = append(steps, settings.ChangeStep{Label: c.To + " " + p, State: catalog.StateDegraded, Detail: elementLeft})
		}
	}
	return steps, nil
}

// value: what off says of an element Machines wrote that the array no
// longer holds as written: changed or deleted, which no record tells
// apart, and what is there the owner's.
const elementLeft = "an entry Machines wrote here is changed or deleted since: what is there is yours, left as it is"

// value: one step per pointer kept, said once however many of Machines'
// entries met it.
func keptSteps(to string, pointers []string) []settings.ChangeStep {
	out := make([]settings.ChangeStep, 0, len(pointers))
	for i, p := range pointers {
		if slices.Contains(pointers[:i], p) {
			continue
		}
		out = append(out, settings.ChangeStep{Label: to + " " + p, State: catalog.StateDegraded, Detail: "yours, kept"})
	}
	return out
}

// invariant: a setting's block has its own namespace, `station setting:`,
// so it never meets a package's shell block (`station:<package>`), the
// guest's (`station hosts`) or the main block of one name.
func blockID(setting string) string { return "station setting:" + setting }

func (a *Applier) blockBody(c catalog.Copy) (string, error) {
	data, err := a.ours(c.From, "no block that large is written")
	if err != nil {
		return "", err
	}
	text := string(data)
	switch {
	case !utf8.Valid(data) || bytes.IndexByte(data, 0) >= 0:
		return "", fmt.Errorf("the fragment %s is not text", c.From)
	case strings.TrimSpace(text) == "":
		return "", fmt.Errorf("the fragment %s writes no line", c.From)
	}
	for _, line := range strings.Split(text, "\n") {
		if t := strings.TrimSpace(line); strings.HasPrefix(t, "# >>> ") || strings.HasPrefix(t, "# <<< ") {
			return "", fmt.Errorf("the fragment %s holds a marker line of its own", c.From)
		}
	}
	return strings.TrimSuffix(text, "\n") + "\n", nil
}

func textOf(to string, data []byte) (string, error) {
	switch {
	case len(data) > maxTarget:
		return "", fmt.Errorf("%s is past 1 MiB: Machines writes no block into a file that large", to)
	case !utf8.Valid(data) || bytes.IndexByte(data, 0) >= 0:
		return "", fmt.Errorf("%s is not a text file: Machines writes no block into it", to)
	case bytes.Contains(data, []byte("\r\n")):
		return "", fmt.Errorf("%s ends its lines with CRLF: Machines writes no block into it, and never converts them", to)
	}
	return string(data), nil
}

func (a *Applier) seeBlock(setting string, c catalog.Copy) (seen, error) {
	body, err := a.blockBody(c)
	if err != nil {
		return seen{}, err
	}
	_, data, _, err := a.target(c.To, catalog.WriteBlock)
	if err != nil {
		return seen{}, err
	}
	text, err := textOf(c.To, data)
	if err != nil {
		return seen{}, err
	}
	id := blockID(setting)
	have, state := textblock.Of(text, id)
	s := seen{same: state == textblock.Found && have == body}
	switch state {
	case textblock.Found:
		s.there, s.material = true, []byte(c.To+"\x00"+have)
	case textblock.Damaged:
		s.there, s.material = true, []byte(c.To+"\x00"+strings.Join(textblock.DamagedLines(text, id), "\x00"))
		return s, nil
	case textblock.Absent:
	}
	if after, changed := settings.UpsertPackageBlock(text, id, body); changed {
		s.diff = settings.UnifiedDiff(after, text, "Machines' "+c.To, c.To)
	}
	return s, nil
}

func (a *Applier) applyBlock(r *record, setting string, c catalog.Copy) ([]settings.ChangeStep, error) {
	body, err := a.blockBody(c)
	if err != nil {
		return nil, err
	}
	at, data, there, err := a.target(c.To, catalog.WriteBlock)
	if err != nil {
		return nil, err
	}
	text, err := textOf(c.To, data)
	if err != nil {
		return nil, err
	}
	id := blockID(setting)
	if _, state := textblock.Of(text, id); state == textblock.Damaged {
		return nil, fmt.Errorf("%s holds the block %s damaged (a start with no end, or the id twice): left as it is; delete it and apply again", c.To, id)
	}
	label := c.To + " [" + id + "]"
	w, held := r.of(setting, c.To)
	after, changed := settings.UpsertPackageBlock(text, id, body)
	step := settings.ChangeStep{Label: label, State: catalog.StateOK, Detail: "as Machines wrote it: nothing written"}
	// invariant: a block already as Machines writes it, with no record,
	// is the owner's: apply records nothing, as a merge never adopts an
	// equal value, so off leaves it.
	if !changed && held < 0 {
		return []settings.ChangeStep{step}, nil
	}
	w.Block = textDigest(body)
	if err := a.fits(r, w); err != nil {
		return nil, err
	}
	if changed {
		if err := a.land(r, &w, at, []byte(after), seenAs(data, there)); err != nil {
			return nil, err
		}
		step.Detail = "written"
	}
	r.put(w)
	return []settings.ChangeStep{step}, nil
}

func (a *Applier) undoBlock(r *record, setting string, c catalog.Copy) ([]settings.ChangeStep, error) {
	// invariant: a file the setting no longer declares has no fragment to
	// read (no From): its block is Machines' by its recorded digest alone.
	body := ""
	if c.From != "" {
		var err error
		if body, err = a.blockBody(c); err != nil {
			return nil, err
		}
	}
	at, data, there, err := a.target(c.To, catalog.WriteBlock)
	switch {
	case err != nil:
		return nil, err
	case !there:
		r.drop(setting, c.To)
		return nil, nil
	}
	text, err := textOf(c.To, data)
	if err != nil {
		return nil, err
	}
	id, label := blockID(setting), c.To+" ["+blockID(setting)+"]"
	w, held := r.of(setting, c.To)
	have, state := textblock.Of(text, id)
	switch {
	case held < 0 && state != textblock.Absent:
		return []settings.ChangeStep{{Label: label, State: catalog.StateOK, Detail: "no record of a block Machines wrote: left as it is"}}, nil
	case state == textblock.Absent:
		r.drop(setting, c.To)
		return nil, nil
	case state != textblock.Found || (have != body && textDigest(have) != w.Block):
		r.drop(setting, c.To)
		return []settings.ChangeStep{{Label: label, State: catalog.StateDegraded, Detail: "yours, kept"}}, nil
	}
	after, _ := textblock.Remove(text, id)
	step := settings.ChangeStep{Label: label, State: catalog.StateOK, Detail: "removed"}
	gone := w.Made && after == "" && a.direct(c.To)
	if gone {
		err = a.unmake(w, at, data)
	} else {
		err = a.files.Swap(at, seenAs(data, true), []byte(after), 0o600)
	}
	if err != nil {
		return nil, err
	}
	if !gone {
		r.handOver(w, nil)
	}
	r.drop(setting, c.To)
	return []settings.ChangeStep{step}, nil
}

func textDigest(text string) string { return digestOf([]byte(text)) }
