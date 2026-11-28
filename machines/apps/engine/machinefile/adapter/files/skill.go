package files

import (
	"bytes"
	"context"
	"errors"
	"fmt"
	"io/fs"
	"path"
	"slices"
	"strconv"
	"strings"
	"unicode"

	"github.com/jterrazz/studio-station/apps/engine/catalog"
	"github.com/jterrazz/studio-station/apps/engine/machinefile/contract"
	"github.com/jterrazz/studio-station/apps/engine/platform/local"
)

type beneath interface {
	Folders(base, rel string, perm fs.FileMode, o local.Owner) error
	Open(base, rel string) (*local.Folder, error)
}

// value: the machine's `spwn` skill, one SKILL.md per agent skill folder
// of the user (`.agents/skills/spwn`, `.claude/skills/spwn`, under the
// home), owned whole by Machines: the `spwn` folder and its file are
// Machines' own, and what it makes there is given owner, the home's.

type Skill struct {
	fs        beneath
	home      string
	owner     local.Owner
	files     []string
	unclaimed string
}

var _ contract.Skill = Skill{}

func NewSkill(fsys beneath, home string, owner local.Owner, files ...string) Skill {
	return Skill{fs: fsys, home: home, owner: owner, files: files}
}

// value: Unclaimed is the same skill for a run under sudo that could not
// act for the account by that name (local.System.Unclaimed): it writes no
// copy, and its refusal names the path it would have written and why, so
// a skill never lands silently in root's home, nor root's in the owner's.

func (s Skill) Unclaimed(by string) Skill {
	s.unclaimed = by
	return s
}

// invariant: each copy is judged on its own, every one tried, and reached
// from the home one name at a time, never following a link
// (local.Beneath): a `spwn` folder that is a link is the owner's, left as
// it is and named `~/<its path> to <where it leads>`, no failure; a link
// at any other name from the home to SKILL.md, a SKILL.md with another name (a hard link),
// anything but a file there or one past local.MaxRead is refused and left
// as it is, that copy not written; a copy whose bytes are already the body
// is left untouched; every other one, a file written by hand there
// included, is replaced whole and durably through its folder's
// descriptor, a folder or a file made there given owner. The error is the
// first copy refused or failed, naming its own path, and after it, on the
// same line, each later copy failed for another reason.

func (s Skill) Write(_ context.Context, body []byte) (changed bool, left []string, failed error) {
	if s.unclaimed != "" && len(s.files) > 0 {
		return false, nil, &fs.PathError{Op: "write", Path: path.Join(s.home, s.files[0]), Err: fmt.Errorf("not written for %s: this run is root's, its %s is not %s's", s.unclaimed, catalog.SudoUID, s.unclaimed)}
	}
	reasons := make([]error, 0, len(s.files))
	for _, at := range s.files {
		wrote, err := s.write(at, body)
		changed = changed || wrote
		var refused *fs.PathError
		switch {
		case errors.As(err, &refused) && errors.Is(err, local.ErrLink) && refused.Path == path.Join(s.home, path.Dir(at)):
			left = append(left, "~/"+path.Dir(at)+" to "+s.target(path.Dir(at)))
		case err == nil:
		case failed == nil:
			failed, reasons = err, append(reasons, reasonOf(err))
		case !slices.ContainsFunc(reasons, func(r error) bool { return errors.Is(err, r) }):
			failed, reasons = fmt.Errorf("%w; %w", failed, err), append(reasons, reasonOf(err))
		}
	}
	return changed, left, failed
}

// value: where the link at rel, under the home, leads, read without
// following it, so a link planted there is seen by the owner; quoted when
// it holds a character that draws nothing, unreadable said so.
func (s Skill) target(rel string) string {
	folder, err := s.fs.Open(s.home, path.Dir(rel))
	if err != nil {
		return "unreadable"
	}
	defer folder.Close()
	to, err := folder.Readlink(path.Base(rel))
	switch {
	case err != nil:
		return "unreadable"
	case strings.ContainsFunc(to, func(r rune) bool { return !unicode.IsGraphic(r) }):
		return strconv.Quote(to)
	}
	return to
}

// value: what refused err, without the path it names.
func reasonOf(err error) error {
	var at *fs.PathError
	if errors.As(err, &at) {
		return at.Err
	}
	return err
}

func (s Skill) write(at string, body []byte) (bool, error) {
	if err := s.fs.Folders(s.home, path.Dir(at), 0o755, s.owner); err != nil {
		return false, err
	}
	folder, err := s.fs.Open(s.home, path.Dir(at))
	if err != nil {
		return false, err
	}
	defer folder.Close()
	name := path.Base(at)
	there, _, err := folder.ReadFile(name)
	seen := local.Seen{Data: there, There: err == nil}
	switch {
	case seen.There && bytes.Equal(there, body):
		return false, nil
	case err != nil && !errors.Is(err, fs.ErrNotExist):
		return false, err
	}
	if err := folder.Replace(name, seen, body, 0o644, s.owner); err != nil {
		return false, err
	}
	return true, nil
}

func (s Skill) Read(context.Context) (body []byte, ok bool, err error) {
	if len(s.files) == 0 {
		return nil, false, nil
	}
	folder, err := s.fs.Open(s.home, path.Dir(s.files[0]))
	if err == nil {
		defer folder.Close()
		body, _, err = folder.ReadFile(path.Base(s.files[0]))
	}
	if errors.Is(err, fs.ErrNotExist) {
		return nil, false, nil
	}
	return body, err == nil, err
}
