package application

import (
	"context"
	"errors"
	"path"
	"slices"
	"strings"

	"spwn.sh/core/agent/sandbox/contract"
	"spwn.sh/core/agent/sandbox/internal/application/gateway"
	"spwn.sh/core/agent/sandbox/internal/domain"
	system "spwn.sh/core/engine/system/contract"
	"spwn.sh/core/kernel/failure"
)

// value: the most a sandbox's file may weigh.
const mostFile = 1 << 20

// value: the sandboxes of one project, kept as files below its folder, reached through the door alone.
type Sandboxes struct {
	// value: the folder of the project, an absolute path, whose `sandboxes` folder holds one file per sandbox.
	Project string
	// value: the door's files below a folder.
	Open func(root string) (system.Files, error)
	// value: how a sandbox's file is read and written.
	Manifests gateway.Manifests
	// value: the name of the project the folder is, or empty outside one.
	Whose func(ctx context.Context) (string, error)
	// value: whether the project has an agent of that name, asked of the brick that owns the agents.
	Known func(ctx context.Context, agent string) (bool, error)
	// value: whether this host has a machine of that name, asked of the brick that owns the machines.
	There func(ctx context.Context, machine string) (bool, error)
}

// invariant: This Mac, named by no machine, is always there; any other machine is asked before a file is read.
func (s Sandboxes) on(ctx context.Context, machine string) error {
	if machine == "" {
		return nil
	}
	there, err := s.There(ctx, machine)
	switch {
	case err != nil:
		return contract.FleetFailed.Because(machine, err)
	case !there:
		return contract.NoMachine.Of(machine)
	}
	return nil
}

func (s Sandboxes) project() (system.Files, error) {
	files, err := s.Open(s.Project)
	if err != nil {
		return nil, said(s.Project, err)
	}
	return files, nil
}

// invariant: what the door refuses is said in the words of the sandboxes: a link, a second name, another owner or an
// open folder is unsafe, and anything else failed.
func said(subject string, err error) error {
	var known *failure.Error
	if errors.As(err, &known) && strings.HasPrefix(string(known.Mode.Code), "sandbox.") {
		return err
	}
	if errors.As(err, &known) {
		switch known.Mode.Code {
		case system.Link.Code, system.TwoNames.Code, system.NotOwner.Code, system.OpenFolder.Code, system.NotAFile.Code:
			return contract.Unsafe.Because(subject, err)
		}
	}
	return contract.FilesFailed.Because(subject, err)
}

func is(err error, mode failure.Mode) bool {
	var known *failure.Error
	return errors.As(err, &known) && known.Mode.Code == mode.Code
}

func (s Sandboxes) file(name string) string { return path.Join(s.Project, domain.At(name)) }

func (s Sandboxes) List(ctx context.Context, in contract.ListInput) (contract.Sandboxes, error) {
	if err := s.on(ctx, in.Machine); err != nil {
		return contract.Sandboxes{}, err
	}
	files, err := s.project()
	if err != nil {
		return contract.Sandboxes{}, err
	}
	project, err := s.Whose(ctx)
	if err != nil {
		return contract.Sandboxes{}, contract.FilesFailed.Because(s.Project, err)
	}
	listed, err := files.List(ctx, domain.Folder)
	switch {
	case is(err, system.NoFolder):
		return contract.Sandboxes{Sandboxes: []contract.Sandbox{}, Project: project, Machine: in.Machine}, nil
	case err != nil:
		return contract.Sandboxes{}, said(domain.Folder, err)
	}
	sandboxes := []contract.Sandbox{}
	for _, each := range listed {
		name, found := domain.Of(each)
		if !found {
			continue
		}
		read, err := files.Read(ctx, domain.Folder+"/"+each, mostFile)
		switch {
		case is(err, system.NotAFile), is(err, system.NoFile):
			continue
		case is(err, system.Link):
			sandboxes = append(sandboxes, contract.Sandbox{Name: name, Unreached: "a link, which is never followed"})
		case !domain.Named(name):
			sandboxes = append(sandboxes, contract.Sandbox{Name: name, Unreached: "a name no sandbox takes, which no command reaches"})
		case err != nil:
			sandboxes = append(sandboxes, contract.Sandbox{Name: name, Unreached: "a file the door does not read: a second name, another owner's, or past its bound"})
		default:
			if said, err := s.Manifests.Read(read.Bytes); err == nil && said.Is() && said.On(in.Machine) {
				sandboxes = append(sandboxes, contract.Sandbox{Name: name, Agents: said.Agents, File: s.file(name)})
			}
		}
	}
	slices.SortFunc(sandboxes, func(a, b contract.Sandbox) int { return strings.Compare(a.Name, b.Name) })
	return contract.Sandboxes{Sandboxes: sandboxes, Project: project, Machine: in.Machine}, nil
}

// invariant: a sandbox is reached by a name the domain takes, on a machine this host has, and only once its file is a
// plain file of the project's sandboxes that says `kind: sandbox` and that machine.
func (s Sandboxes) reach(ctx context.Context, machine, name string) (system.Files, domain.Said, system.Read, error) {
	if !domain.Named(name) {
		return nil, domain.Said{}, system.Read{}, contract.BadName.Of(name)
	}
	if err := s.on(ctx, machine); err != nil {
		return nil, domain.Said{}, system.Read{}, err
	}
	files, err := s.project()
	if err != nil {
		return nil, domain.Said{}, system.Read{}, err
	}
	sandbox, read, err := s.read(ctx, files, name)
	if err == nil && !sandbox.On(machine) {
		err = contract.NotFound.Of(name)
	}
	return files, sandbox, read, err
}

func (s Sandboxes) read(ctx context.Context, files system.Files, name string) (domain.Said, system.Read, error) {
	read, err := files.Read(ctx, domain.At(name), mostFile)
	switch {
	case is(err, system.NoFile), is(err, system.NoFolder):
		return domain.Said{}, system.Read{}, contract.NotFound.Of(name)
	case err != nil:
		return domain.Said{}, system.Read{}, said(name, err)
	}
	sandbox, err := s.Manifests.Read(read.Bytes)
	if err != nil || !sandbox.Is() {
		return domain.Said{}, system.Read{}, contract.NotFound.Of(name)
	}
	return sandbox, read, nil
}

func (s Sandboxes) shown(name string, sandbox domain.Said) contract.Shown {
	shown := contract.Shown{Name: name, Machine: sandbox.Machine, Agents: []string{}, Lead: sandbox.Lead(), Workspaces: []contract.Workspace{}, File: s.file(name)}
	shown.Agents = append(shown.Agents, sandbox.Agents...)
	for _, w := range sandbox.Workspaces {
		shown.Workspaces = append(shown.Workspaces, contract.Workspace{Name: w.Name, Path: w.Path, ReadOnly: w.ReadOnly})
	}
	return shown
}

func (s Sandboxes) Show(ctx context.Context, in contract.SandboxInput) (contract.Shown, error) {
	_, sandbox, _, err := s.reach(ctx, in.Machine, in.Sandbox)
	if err != nil {
		return contract.Shown{}, err
	}
	return s.shown(in.Sandbox, sandbox), nil
}

// invariant: a sandbox's file is written where no name is, never over one, and only once every agent it names is one
// of the project and every folder it shares is an absolute clean path; a project with no sandboxes folder yet has an
// empty one land first, through the door's unpacking.
func (s Sandboxes) Create(ctx context.Context, in contract.CreateInput) (contract.Shown, error) {
	if !domain.Named(in.Name) {
		return contract.Shown{}, contract.BadName.Of(in.Name)
	}
	if err := s.on(ctx, in.Machine); err != nil {
		return contract.Shown{}, err
	}
	sandbox := domain.Said{Kind: domain.Word, Machine: in.Machine}
	for i, raw := range in.Workspace {
		shared, ok := domain.Shared(raw, i+1)
		if !ok {
			return contract.Shown{}, contract.BadWorkspace.Of(raw)
		}
		sandbox.Workspaces = append(sandbox.Workspaces, shared)
	}
	for _, agent := range in.Agent {
		known, err := s.Known(ctx, agent)
		if err != nil {
			return contract.Shown{}, contract.FilesFailed.Because(agent, err)
		}
		if !known {
			return contract.Shown{}, contract.NoAgent.Of(agent)
		}
		if !slices.Contains(sandbox.Agents, agent) {
			sandbox.Agents = append(sandbox.Agents, agent)
		}
	}
	files, err := s.project()
	if err != nil {
		return contract.Shown{}, err
	}
	if err := s.write(ctx, files, in.Name, sandbox); err != nil {
		return contract.Shown{}, err
	}
	return s.shown(in.Name, sandbox), nil
}

func (s Sandboxes) write(ctx context.Context, files system.Files, name string, sandbox domain.Said) error {
	bounds := system.Bounds{Most: 1 << 10, MostEach: 1 << 10, Entries: 1}
	if err := files.Unpack(ctx, domain.Empty(), domain.Folder, bounds); err != nil && !is(err, system.Taken) {
		return said(domain.Folder, err)
	}
	err := files.Write(ctx, domain.At(name), s.Manifests.Bytes(sandbox), 0o644, system.Seen{})
	switch {
	case is(err, system.Changed), is(err, system.NotAFile):
		return contract.Exists.Of(name)
	case err != nil:
		return said(name, err)
	}
	return nil
}

// invariant: nothing starts an agent in a sandbox yet, so none runs: a sandbox that is there is refused as not
// running, and nothing is opened.
func (s Sandboxes) Enter(ctx context.Context, in contract.SandboxInput) (contract.Entered, error) {
	if _, _, _, err := s.reach(ctx, in.Machine, in.Sandbox); err != nil {
		return contract.Entered{}, err
	}
	return contract.Entered{}, contract.NotRunning.Of(in.Sandbox)
}

func (s Sandboxes) Logs(ctx context.Context, in contract.LogsInput, _ func(contract.Logs)) error {
	if _, ok := domain.Lines(in.Lines); !ok {
		return contract.BadLines.Of(in.Lines)
	}
	if _, _, _, err := s.reach(ctx, in.Machine, in.Sandbox); err != nil {
		return err
	}
	return contract.NotRunning.Of(in.Sandbox)
}

// invariant: a rename writes the file under the new name where no name is, held to what was read, then removes the
// old one held to what was read; a new name that is taken changes nothing.
func (s Sandboxes) Edit(ctx context.Context, in contract.EditInput) (contract.Shown, error) {
	files, sandbox, read, err := s.reach(ctx, in.Machine, in.Sandbox)
	if err != nil {
		return contract.Shown{}, err
	}
	if !domain.Named(in.Name) {
		return contract.Shown{}, contract.BadName.Of(in.Name)
	}
	if in.Name == in.Sandbox {
		return s.shown(in.Name, sandbox), nil
	}
	err = files.Write(ctx, domain.At(in.Name), read.Bytes, 0o644, system.Seen{})
	switch {
	case is(err, system.Changed), is(err, system.NotAFile):
		return contract.Shown{}, contract.Exists.Of(in.Name)
	case err != nil:
		return contract.Shown{}, said(in.Name, err)
	}
	if err := files.Remove(ctx, domain.At(in.Sandbox), read.Seen); err != nil {
		return contract.Shown{}, said(in.Sandbox, err)
	}
	return s.shown(in.Name, sandbox), nil
}

func (s Sandboxes) Delete(ctx context.Context, in contract.SandboxInput) (contract.Deleted, error) {
	files, _, read, err := s.reach(ctx, in.Machine, in.Sandbox)
	if err != nil {
		return contract.Deleted{}, err
	}
	if err := files.Remove(ctx, domain.At(in.Sandbox), read.Seen); err != nil {
		if is(err, system.NoFile) {
			return contract.Deleted{}, contract.NotFound.Of(in.Sandbox)
		}
		return contract.Deleted{}, said(in.Sandbox, err)
	}
	return contract.Deleted{Name: in.Sandbox}, nil
}
