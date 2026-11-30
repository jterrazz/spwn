package fake

import (
	"context"
	"path"
	"slices"
	"strings"
	"sync"

	"spwn.sh/core/engine/system/contract"
	"spwn.sh/core/engine/system/internal/domain"
)

// value: what a program of the fake does when it is run: what it says on each stream, how it ends, and what of its
// environment it says back.
type Program struct {
	Says, Fails string
	Exits       int
	// value: it says without end, and so past any bound.
	Floods bool
	// value: it ends by an interruption of its own, as a Ctrl-C ends it.
	Interrupted bool
	// value: the name of a variable it says back, or `unset` when its environment does not hold it.
	Echoes string
	// value: when it is given, what the program answers is computed from the command it is run with.
	Answers func(contract.Command) contract.Ran
}

// value: a computer whose programs are behaviours at absolute paths, which records every command it is asked.
type Runner struct {
	Programs map[string]Program
	mu       sync.Mutex
	asked    []contract.Command
}

func (r *Runner) Asked() []contract.Command {
	r.mu.Lock()
	defer r.mu.Unlock()
	return slices.Clone(r.asked)
}

func (r *Runner) Run(ctx context.Context, command contract.Command) (contract.Ran, error) {
	r.mu.Lock()
	r.asked = append(r.asked, command)
	r.mu.Unlock()
	program, found := r.find(command)
	if !found {
		return contract.Ran{}, contract.NoProgram.Of(command.Program)
	}
	most := command.Most
	if most <= 0 {
		most = 1 << 20
	}
	ran := contract.Ran{Output: program.Says, Errors: program.Fails, Exit: program.Exits}
	if program.Answers != nil {
		ran = program.Answers(command)
	}
	if program.Echoes != "" {
		ran.Output += echoed(command.Env, program.Echoes)
	}
	switch {
	case ctx.Err() != nil:
		return contract.Ran{}, contract.Interrupted.Because(command.Program, ctx.Err())
	case program.Floods || len(ran.Output)+len(ran.Errors) > most:
		return contract.Ran{}, contract.TooLoud.Of(command.Program)
	case program.Interrupted:
		return contract.Ran{}, contract.Interrupted.Of(command.Program)
	}
	return ran, nil
}

func (r *Runner) find(command contract.Command) (Program, bool) {
	if strings.HasPrefix(command.Program, "/") {
		program, found := r.Programs[command.Program]
		return program, found
	}
	if strings.Contains(command.Program, "/") {
		return Program{}, false
	}
	for _, variable := range command.Env {
		folders, isPath := strings.CutPrefix(variable, "PATH=")
		if !isPath {
			continue
		}
		for _, folder := range strings.Split(folders, ":") {
			if program, found := r.Programs[path.Join(folder, command.Program)]; found && strings.HasPrefix(folder, "/") {
				return program, true
			}
		}
	}
	return Program{}, false
}

func echoed(env []string, name string) string {
	for _, variable := range env {
		if value, found := strings.CutPrefix(variable, name+"="); found {
			return value
		}
	}
	return "unset"
}

// value: the programs installed on a computer, each as the door would read it at its path, links already followed.
type Installs map[string]contract.Installed

func (i Installs) Installed(_ context.Context, path string) (contract.Installed, bool, error) {
	installed, there := i[path]
	return installed, there, nil
}

type file struct {
	data []byte
	mode contract.Permissions
}

// value: the files of a computer held in memory, below a root: plain files and folders, with no link, owner or
// device, which only a real folder has.
type Files struct {
	mu      sync.Mutex
	files   map[string]file
	folders map[string]bool
}

func NewFiles() *Files {
	return &Files{files: map[string]file{}, folders: map[string]bool{}}
}

// value: lays a file, and every folder on its way.
func (f *Files) Lay(name string, data []byte, mode contract.Permissions) {
	f.mu.Lock()
	defer f.mu.Unlock()
	f.within(path.Dir(name))
	f.files[name] = file{data: slices.Clone(data), mode: mode}
}

func (f *Files) Folder(name string) {
	f.mu.Lock()
	defer f.mu.Unlock()
	f.within(name)
}

func (f *Files) within(name string) {
	for ; name != "." && name != "/"; name = path.Dir(name) {
		f.folders[name] = true
	}
}

// value: what a name holds: its bytes and mode, whether it is a file, whether it is a folder.
func (f *Files) Holds(name string) ([]byte, contract.Permissions, bool, bool) {
	f.mu.Lock()
	defer f.mu.Unlock()
	held, isFile := f.files[name]
	return slices.Clone(held.data), held.mode, isFile, f.folders[name]
}

// value: the names right under a folder, sorted; `.` is the root.
func (f *Files) Names(folder string) []string {
	f.mu.Lock()
	defer f.mu.Unlock()
	var names []string
	for _, all := range []map[string]bool{f.folders, keys(f.files)} {
		for name := range all {
			if path.Dir(name) == folder {
				names = append(names, path.Base(name))
			}
		}
	}
	slices.Sort(names)
	return names
}

func keys(files map[string]file) map[string]bool {
	set := map[string]bool{}
	for name := range files {
		set[name] = true
	}
	return set
}

// invariant: a name is judged by the same words the real door judges it by, then each folder on its way is there
// and is no file.
func (f *Files) reach(name string) (string, error) {
	parts, err := domain.Clean(name)
	if err != nil {
		return "", err
	}
	for i := 1; i < len(parts); i++ {
		if !f.folders[strings.Join(parts[:i], "/")] {
			return "", contract.NoFolder.Of(name)
		}
	}
	return strings.Join(parts, "/"), nil
}

func (f *Files) Read(_ context.Context, name string, most int) (contract.Read, error) {
	f.mu.Lock()
	defer f.mu.Unlock()
	clean, err := f.reach(name)
	if err != nil {
		return contract.Read{}, err
	}
	held, there := f.files[clean]
	switch {
	case f.folders[clean]:
		return contract.Read{}, contract.NotAFile.Of(name)
	case !there:
		return contract.Read{}, contract.NoFile.Of(name)
	case len(held.data) > most:
		return contract.Read{}, contract.TooLarge.Of(name)
	}
	return contract.Read{Bytes: slices.Clone(held.data), Seen: domain.Saw(held.data)}, nil
}

func (f *Files) Write(_ context.Context, name string, data []byte, mode contract.Permissions, seen contract.Seen) error {
	f.mu.Lock()
	defer f.mu.Unlock()
	clean, err := f.reach(name)
	if err != nil {
		return err
	}
	if f.folders[clean] {
		return contract.NotAFile.Of(name)
	}
	held, there := f.files[clean]
	if !domain.Same(seen, there, held.data) {
		return contract.Changed.Of(name)
	}
	f.files[clean] = file{data: slices.Clone(data), mode: domain.Kept(held.mode, there, mode)}
	return nil
}

func (f *Files) Remove(_ context.Context, name string, seen contract.Seen) error {
	f.mu.Lock()
	defer f.mu.Unlock()
	clean, err := f.reach(name)
	if err != nil {
		return err
	}
	held, there := f.files[clean]
	switch {
	case f.folders[clean]:
		return contract.NotAFile.Of(name)
	case !there:
		return contract.NoFile.Of(name)
	case !domain.Same(seen, there, held.data):
		return contract.Changed.Of(name)
	}
	delete(f.files, clean)
	return nil
}

func (f *Files) List(_ context.Context, folder string) ([]string, error) {
	if folder != "." {
		clean, err := f.folder(folder)
		if err != nil {
			return nil, err
		}
		folder = clean
	}
	return f.Names(folder), nil
}

func (f *Files) folder(name string) (string, error) {
	f.mu.Lock()
	defer f.mu.Unlock()
	clean, err := f.reach(name)
	if err == nil && !f.folders[clean] {
		err = contract.NoFolder.Of(name)
	}
	return clean, err
}

func (f *Files) Make(_ context.Context, folder string) error {
	parts, err := domain.Clean(folder)
	if err != nil {
		return err
	}
	f.mu.Lock()
	defer f.mu.Unlock()
	for i := 1; i <= len(parts); i++ {
		if _, isFile := f.files[strings.Join(parts[:i], "/")]; isFile {
			return contract.NotAFile.Of(folder)
		}
	}
	f.within(strings.Join(parts, "/"))
	return nil
}

func (f *Files) Erase(_ context.Context, folder string) error {
	clean, err := f.folder(folder)
	if err != nil {
		return err
	}
	f.mu.Lock()
	defer f.mu.Unlock()
	for _, name := range f.below(clean) {
		delete(f.files, name)
		delete(f.folders, name)
	}
	return nil
}

// invariant: the move of the fake lands whole or not at all, as the real one does: a context done before it lands
// leaves from whole and nothing at to.
func (f *Files) Move(ctx context.Context, from, to string) error {
	source, err := f.folder(from)
	if err != nil {
		return err
	}
	f.mu.Lock()
	defer f.mu.Unlock()
	target, err := f.reach(to)
	if err != nil {
		return err
	}
	if _, there := f.files[target]; there || f.folders[target] {
		return contract.Taken.Of(to)
	}
	if ctx.Err() != nil {
		return contract.Interrupted.Because(from, ctx.Err())
	}
	for _, name := range f.below(source) {
		landed := target + strings.TrimPrefix(name, source)
		if held, isFile := f.files[name]; isFile {
			f.files[landed] = held
			delete(f.files, name)
			continue
		}
		f.folders[landed] = true
		delete(f.folders, name)
	}
	return nil
}

// value: a folder and every name under it.
func (f *Files) below(folder string) []string {
	var names []string
	for _, all := range []map[string]bool{f.folders, keys(f.files)} {
		for name := range all {
			if name == folder || strings.HasPrefix(name, folder+"/") {
				names = append(names, name)
			}
		}
	}
	slices.Sort(names)
	return names
}

func (f *Files) Unpack(_ context.Context, archive []byte, into string, bounds contract.Bounds) error {
	entries, err := domain.Entries(archive, into, bounds)
	if err != nil {
		return err
	}
	f.mu.Lock()
	defer f.mu.Unlock()
	clean, err := f.reach(into)
	if err != nil {
		return err
	}
	if _, there := f.files[clean]; there || f.folders[clean] {
		return contract.Taken.Of(into)
	}
	files, folders := map[string]file{}, map[string]bool{clean: true}
	for _, entry := range entries {
		name := clean + "/" + entry.Name
		if entry.Folder {
			for at := name; at != clean; at = path.Dir(at) {
				folders[at] = true
			}
			continue
		}
		for at := path.Dir(name); at != clean; at = path.Dir(at) {
			folders[at] = true
		}
		mode := contract.Permissions(0o644)
		if entry.Runs {
			mode = 0o755
		}
		files[name] = file{data: entry.Bytes, mode: mode}
	}
	for name := range files {
		if folders[name] {
			return contract.Hostile.Of(into)
		}
	}
	for name, held := range files {
		f.files[name] = held
	}
	for name := range folders {
		f.folders[name] = true
	}
	return nil
}
