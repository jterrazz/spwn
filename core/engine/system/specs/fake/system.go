package fake

import (
	"context"
	"hash/fnv"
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
	// value: it says back what it read on its standard input, to its end.
	Reads bool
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

// value: the words of each command, its program first, for a proof to say what ran: a command holds its input as a
// secret, which is never formatted, so a proof formats these and never the commands.
func Words(commands []contract.Command) [][]string {
	words := make([][]string, len(commands))
	for i, command := range commands {
		words[i] = append([]string{command.Program}, command.Args...)
	}
	return words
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
	if program.Reads {
		ran.Output += string(command.Input.Reveal())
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

// value: where macOS keeps codesign, as the fake computer holds its model.
const Codesign = "/usr/bin/codesign"

// value: a model of codesign over the code at each path: signed by a team, signed with no team when the team is
// empty, and not signed when the path is not there. `--verify --strict` says nothing and ends 0 on signed code, and
// ends 1 with the sentence of codesign on code not signed; `--display --verbose=2` writes its lines on the stream of
// errors, `TeamIdentifier=not set` when no team signed it.
func Signed(teams map[string]string) Program {
	return Program{Answers: func(command contract.Command) contract.Ran {
		if len(command.Args) == 0 {
			return contract.Ran{Errors: "Usage: codesign -s identity [-fv*] [-o flags] [-r reqs] [-i ident] path ...\n", Exit: 2}
		}
		at := command.Args[len(command.Args)-1]
		team, signed := teams[at]
		if !signed {
			return contract.Ran{Errors: at + ": code object is not signed at all\n", Exit: 1}
		}
		switch {
		case slices.Equal(command.Args[:len(command.Args)-1], []string{"--verify", "--strict"}):
			return contract.Ran{}
		case slices.Equal(command.Args[:len(command.Args)-1], []string{"--display", "--verbose=2"}):
			if team == "" {
				team = "not set"
			}
			return contract.Ran{Errors: "Executable=" + at + "/Contents/MacOS/Spwn Next\nIdentifier=com.jterrazz.spwn.next\nFormat=app bundle with Mach-O thin (arm64)\nAuthority=Developer ID Application\nTeamIdentifier=" + team + "\n"}
		}
		return contract.Ran{Errors: "codesign: unrecognized option\n", Exit: 2}
	}}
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

// value: the files of a computer held in memory, below a root: plain files, folders, and links that only say what they
// hold, never followed; with no owner or device, which only a real folder has.
type Files struct {
	mu      sync.Mutex
	files   map[string]file
	folders map[string]bool
	links   map[string]string
}

func NewFiles() *Files {
	return &Files{files: map[string]file{}, folders: map[string]bool{}, links: map[string]string{}}
}

// value: lays a link that holds the target, and every folder on its way.
func (f *Files) Link(name, target string) {
	f.mu.Lock()
	defer f.mu.Unlock()
	f.within(path.Dir(name))
	f.links[name] = target
}

// value: what the link at a name holds, and whether a link is there.
func (f *Files) Linked(name string) (string, bool) {
	f.mu.Lock()
	defer f.mu.Unlock()
	target, there := f.links[name]
	return target, there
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
	linked := map[string]bool{}
	for name := range f.links {
		linked[name] = true
	}
	for _, all := range []map[string]bool{f.folders, keys(f.files), linked} {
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

// invariant: the fake has no device, so a folder's number is drawn from its clean name alone: one name, one number.
func (f *Files) Identity(_ context.Context, folder string) (contract.Identity, error) {
	clean := "."
	if folder != "." {
		reached, err := f.folder(folder)
		if err != nil {
			return contract.Identity{}, err
		}
		clean = reached
	}
	number := fnv.New64a()
	_, _ = number.Write([]byte(clean))
	return contract.Identity{Inode: number.Sum64()}, nil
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

func (f *Files) Private(ctx context.Context, folder string) error {
	return f.Make(ctx, folder)
}

func (f *Files) Erase(ctx context.Context, folder string) error {
	return f.Discard(ctx, folder)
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

func (f *Files) Exchange(_ context.Context, one, other string) error {
	f.mu.Lock()
	defer f.mu.Unlock()
	from, err := f.reach(one)
	if err != nil {
		return err
	}
	to, err := f.reach(other)
	if err != nil {
		return err
	}
	if path.Dir(from) != path.Dir(to) {
		return contract.Apart.Of(one + " and " + other)
	}
	for _, name := range []string{from, to} {
		if _, there := f.files[name]; !there && !f.folders[name] {
			return contract.NoFile.Of(name)
		}
	}
	files, folders := map[string]file{}, map[string]bool{}
	moved := func(name string) string {
		for _, pair := range [][2]string{{from, to}, {to, from}} {
			if name == pair[0] || strings.HasPrefix(name, pair[0]+"/") {
				return pair[1] + strings.TrimPrefix(name, pair[0])
			}
		}
		return name
	}
	for name, held := range f.files {
		files[moved(name)] = held
	}
	for name := range f.folders {
		folders[moved(name)] = true
	}
	links := map[string]string{}
	for name, target := range f.links {
		links[moved(name)] = target
	}
	f.files, f.folders, f.links = files, folders, links
	return nil
}

func (f *Files) Discard(_ context.Context, folder string) error {
	f.mu.Lock()
	defer f.mu.Unlock()
	clean, err := f.reach(folder)
	if err != nil {
		return err
	}
	if !f.folders[clean] {
		return contract.NoFolder.Of(folder)
	}
	for name := range f.files {
		if strings.HasPrefix(name, clean+"/") {
			delete(f.files, name)
		}
	}
	for name := range f.folders {
		if name == clean || strings.HasPrefix(name, clean+"/") {
			delete(f.folders, name)
		}
	}
	for name := range f.links {
		if strings.HasPrefix(name, clean+"/") {
			delete(f.links, name)
		}
	}
	return nil
}

// invariant: the fake knows a folder by its clean name alone, so a name is under a folder that is there when it is
// that folder or below it.
func (f *Files) Under(_ context.Context, name string, folders []string) (bool, error) {
	parts, err := domain.Clean(name)
	if err != nil {
		return false, err
	}
	clean := strings.Join(parts, "/")
	f.mu.Lock()
	defer f.mu.Unlock()
	for _, folder := range folders {
		named, err := domain.Clean(folder)
		if err != nil {
			return false, err
		}
		held := strings.Join(named, "/")
		if f.folders[held] && (clean == held || strings.HasPrefix(clean, held+"/")) {
			return true, nil
		}
	}
	return false, nil
}

func (f *Files) Unlink(_ context.Context, name, target string) error {
	f.mu.Lock()
	defer f.mu.Unlock()
	clean, err := f.reach(name)
	if err != nil {
		return err
	}
	held, linked := f.links[clean]
	_, isFile := f.files[clean]
	switch {
	case !linked && !isFile && !f.folders[clean]:
		return contract.NoFile.Of(name)
	case !linked || held != target:
		return contract.Elsewhere.Of(name)
	}
	delete(f.links, clean)
	return nil
}
