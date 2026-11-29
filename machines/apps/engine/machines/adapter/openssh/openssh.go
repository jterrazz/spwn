package openssh

import (
	"bytes"
	"cmp"
	"context"
	"errors"
	"fmt"
	"io/fs"
	"path"
	"sort"
	"strings"

	"github.com/jterrazz/studio-station/apps/engine/catalog"
	"github.com/jterrazz/studio-station/apps/engine/machines/contract"
	"github.com/jterrazz/studio-station/apps/engine/platform/local"
)

// value: the name sits in both markers, so each block names itself to a human who opens the file.
const (
	beginPrefix = "# >>> jterrazz machine "
	beginSuffix = " >>>"
	endPrefix   = "# <<< jterrazz machine "
	endSuffix   = " <<<"
)

const defaultKey = "~/.ssh/id_ed25519"

func beginMarker(name string) string { return beginPrefix + name + beginSuffix }
func endMarker(name string) string   { return endPrefix + name + endSuffix }

type Options struct {
	Home       string
	KnownHosts string
	// value: this station binary, the ProxyCommand of a VM of this Mac.
	Executable string
	// value: on a Mac, station's agent socket and the public file of the
	// device key it serves; empty elsewhere, where a block names no agent.
	Agent, DeviceKey string
	// value: the lock every writer of ~/.ssh/config takes, in station's
	// state folder.
	Lock string
}

// invariant: the owner's own ssh to a VM of another Mac hops through that
// Mac's station (machines pipe); station's own code never takes this way.
var hop = catalog.FarStationLine()

type Files interface {
	local.Rewritable
	MkdirAll(path string, perm fs.FileMode) error
	Remove(path string) error
}

type sshFile struct {
	fs Files
	o  Options
}

func New(files Files, o Options) contract.SSHConfig { return &sshFile{fs: files, o: o} }

func (c *sshFile) file() string { return path.Join(c.o.Home, ".ssh/config") }

func (c *sshFile) Put(ctx context.Context, blocks []contract.MachineBlock) error {
	return c.edit(ctx, blocks, false, nil)
}

func (c *sshFile) Replace(ctx context.Context, blocks []contract.MachineBlock) error {
	return c.edit(ctx, blocks, true, nil)
}

func (c *sshFile) Remove(ctx context.Context, names ...string) error {
	return c.edit(ctx, nil, false, names)
}

func (c *sshFile) block(b contract.MachineBlock) string {
	// invariant: the name IS the HostName, and each machine keeps its own
	// known_hosts, so a name reused by a new VM meets no changed host key; a VM
	// is reached through its Mac, never on the tailnet.
	lines := []string{beginMarker(b.Name), "Host " + b.Name, "  HostName " + b.Name}
	if b.User != "" {
		lines = append(lines, "  User "+b.User)
	}
	if c.o.Agent != "" {
		lines = append(lines, "  IdentityAgent "+c.tilde(c.o.Agent), "  IdentityFile "+quotedValue(c.tilde(c.o.DeviceKey)))
	}
	// invariant: only the keys the block names are offered, so an agent
	// holding many keys never exhausts the server's attempts before them; the
	// default key is named only where its file exists.
	named := c.o.Agent != ""
	key := b.Key
	if key == "" && c.exists(defaultKey) {
		key = defaultKey
	}
	if key != "" {
		lines = append(lines, "  IdentityFile "+quotedValue(key))
		named = true
	}
	if named {
		lines = append(lines, "  IdentitiesOnly yes")
	}
	lines = append(lines,
		"  ServerAliveInterval 30",
		"  ServerAliveCountMax 3",
		"  UserKnownHostsFile "+c.tilde(path.Join(c.o.KnownHosts, b.Name)),
		"  StrictHostKeyChecking accept-new",
	)
	if b.Behind != "" {
		lines = append(lines, "  ProxyCommand "+c.proxy(b))
	}
	return strings.Join(append(lines, endMarker(b.Name), ""), "\n")
}

func (c *sshFile) exists(p string) bool {
	_, err := c.fs.ReadFile(path.Join(c.o.Home, strings.TrimPrefix(p, "~/")))
	return err == nil
}

func (c *sshFile) proxy(b contract.MachineBlock) string {
	words := []string{"machines", "pipe", cmp.Or(b.VM, b.Name)}
	if b.ThisMac {
		return shellWord(c.o.Executable) + " " + strings.Join(words, " ")
	}
	// invariant: ssh runs a ProxyCommand through a local shell, then joins
	// its words for the far one: the far command line is one word here,
	// double-quoted, so the far shell still reads hop as one argument.
	far := strings.Join(append([]string{"sh", "-c", hop, "station"}, words...), " ")
	return "ssh " + b.Behind + " -- " + doubleQuoted(far)
}

// invariant: ssh hands a ProxyCommand to a shell, so a path with a space,
// Spwn.app's `Spwn Engine`, is one word only once quoted.
func shellWord(s string) string {
	if strings.Trim(s, "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789/._+-") == "" {
		return s
	}
	return doubleQuoted(s)
}

func quotedValue(s string) string { return `"` + s + `"` }

func doubleQuoted(s string) string {
	var out strings.Builder
	out.WriteByte('"')
	for _, r := range s {
		if strings.ContainsRune(`\"$`+"`", r) {
			out.WriteByte('\\')
		}
		out.WriteRune(r)
	}
	out.WriteByte('"')
	return out.String()
}

func (c *sshFile) tilde(p string) string {
	home := strings.TrimSuffix(c.o.Home, "/")
	if home != "" && strings.HasPrefix(p, home+"/") {
		return "~" + strings.TrimPrefix(p, home)
	}
	return p
}

// invariant: an edit reads ~/.ssh/config and lands it under the one lock
// every station process takes for it, a lock file deleted when the edit
// ends, so two edits at once never drop each other's block nor read a file
// half written; a wait for that lock ends with ctx. The file lands whole,
// in the file a link names, with its own mode and owner (local.Rewrite): a
// write that fails leaves the owner's file byte for byte as it was, or,
// for a file written where it stands that could not be put back, names
// the file that keeps what it held (local's through).
func (c *sshFile) edit(ctx context.Context, upsert []contract.MachineBlock, prune bool, remove []string) error {
	if len(remove) == 0 {
		if err := c.fs.MkdirAll(c.o.KnownHosts, 0o700); err != nil {
			return &contract.SSHConfigError{Path: c.o.KnownHosts, Cause: err}
		}
	}
	file := c.file()
	if err := c.fs.MkdirAll(path.Dir(c.o.Lock), 0o700); err != nil {
		return &contract.SSHConfigError{Path: c.o.Lock, Cause: err}
	}
	release, err := local.ExclusiveTransient(ctx, c.o.Lock)
	if err != nil {
		return &contract.SSHConfigError{Path: c.o.Lock, Cause: err}
	}
	defer release()
	var conflict error
	emptied := false
	err = local.Rewrite(c.fs, file, 0o600, func(existing []byte) ([]byte, bool, error) {
		var updated []byte
		updated, conflict = c.edited(existing, upsert, prune, remove)
		emptied = len(updated) == 0 && len(existing) > 0
		if emptied || bytes.Equal(updated, existing) {
			return nil, false, nil
		}
		return updated, true, c.fs.MkdirAll(path.Dir(file), 0o700)
	})
	if err == nil && emptied {
		if err = c.fs.Remove(file); errors.Is(err, fs.ErrNotExist) {
			err = nil
		}
	}
	if err != nil {
		return &contract.SSHConfigError{Path: file, Cause: err}
	}
	if conflict != nil {
		return &contract.SSHConfigError{Path: file, Cause: conflict}
	}
	return nil
}

func (c *sshFile) edited(existing []byte, upsert []contract.MachineBlock, prune bool, remove []string) (updated []byte, conflict error) {
	file := c.file()
	updated = existing
	for _, b := range upsert {
		if why := contract.Unwritable(b); why != "" {
			if conflict == nil {
				conflict = fmt.Errorf("refusing to write %s: %s", file, why)
			}
			continue
		}
		next, clash := upsertBlock(updated, b.Name, c.block(b))
		if clash != "" && conflict == nil {
			conflict = fmt.Errorf("refusing to modify %s: %s", file, clash)
			continue
		}
		updated = next
	}
	for _, name := range remove {
		updated = removeBlock(updated, name)
	}
	if prune {
		keep := map[string]bool{}
		for _, b := range upsert {
			keep[b.Name] = true
		}
		for _, name := range managedNames(updated) {
			if !keep[name] {
				updated = removeBlock(updated, name)
			}
		}
	}
	return updated, conflict
}

func managedNames(text []byte) []string {
	var names []string
	for _, line := range strings.Split(string(text), "\n") {
		trimmed := strings.TrimSpace(line)
		if strings.HasPrefix(trimmed, beginPrefix) && strings.HasSuffix(trimmed, beginSuffix) {
			names = append(names, strings.TrimSuffix(strings.TrimPrefix(trimmed, beginPrefix), beginSuffix))
		}
	}
	sort.Strings(names)
	return names
}

func upsertBlock(existing []byte, name, block string) (updated []byte, conflict string) {
	text := string(existing)
	begin, end := beginMarker(name), endMarker(name)
	beginIdx := strings.Index(text, begin)
	endIdx := strings.Index(text, end)
	if beginIdx >= 0 && endIdx > beginIdx {
		endLine := endIdx + len(end)
		if endLine < len(text) && text[endLine] == '\n' {
			endLine++
		}
		return []byte(text[:beginIdx] + block + text[endLine:]), ""
	}
	if beginIdx >= 0 {
		// invariant: a start line with no end line after it is refused: a
		// block appended now would close it at the next write, and every
		// line of the owner's in between would be dropped.
		return existing, fmt.Sprintf("it holds the start line %q with no end line %q after it: remove that line, or add the end line", begin, end)
	}
	if clash := foreignBlock(text, name); clash != "" {
		return existing, clash
	}
	if text != "" && !strings.HasSuffix(text, "\n") {
		text += "\n"
	}
	if text != "" {
		text += "\n"
	}
	return []byte(text + block), ""
}

func removeBlock(existing []byte, name string) []byte {
	text := string(existing)
	begin, end := beginMarker(name), endMarker(name)
	beginIdx := strings.Index(text, begin)
	endIdx := strings.Index(text, end)
	if beginIdx < 0 || endIdx <= beginIdx {
		return existing
	}
	endLine := endIdx + len(end)
	if endLine < len(text) && text[endLine] == '\n' {
		endLine++
	}
	// invariant: an append always writes exactly one blank line before its block
	// (upsertBlock), even after a blank line the user wrote, so removal takes
	// exactly one and an add then remove gives the file back byte for byte.
	before, after := text[:beginIdx], text[endLine:]
	switch {
	case strings.HasSuffix(before, "\n\n"):
		before = before[:len(before)-1]
	case before == "" && strings.HasPrefix(after, "\n"):
		after = after[1:]
	}
	return []byte(before + after)
}

// invariant: any managed block counts, not only this machine's: a neighbour's
// block is not a foreign Host.
func foreignBlock(text, name string) string {
	inManaged := false
	for i, line := range strings.Split(text, "\n") {
		trimmed := strings.TrimSpace(line)
		if strings.HasPrefix(trimmed, beginPrefix) && strings.HasSuffix(trimmed, beginSuffix) {
			inManaged = true
			continue
		}
		if strings.HasPrefix(trimmed, endPrefix) && strings.HasSuffix(trimmed, endSuffix) {
			inManaged = false
			continue
		}
		if inManaged || !strings.HasPrefix(trimmed, "Host ") {
			continue
		}
		for _, word := range strings.Fields(trimmed)[1:] {
			if word == name {
				return fmt.Sprintf("a block of yours already names %s at line %d (outside any managed block)", name, i+1)
			}
		}
	}
	return ""
}
