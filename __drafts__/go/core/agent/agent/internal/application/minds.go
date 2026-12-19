package application

import (
	"context"
	"errors"
	"path"
	"slices"
	"strings"

	"spwn.sh/core/agent/agent/contract"
	"spwn.sh/core/agent/agent/internal/application/gateway"
	"spwn.sh/core/agent/agent/internal/domain"
	system "spwn.sh/core/engine/system/contract"
	"spwn.sh/core/kernel/failure"
)

// value: the most an agent's file and an agent's archive may weigh, and the most entries an archive may hold.
const (
	mostFile    = 16 << 20
	mostArchive = 64 << 20
	mostEntries = 10_000
)

// value: the agents of one project, kept as files below its folder, reached through the door alone.
type Minds struct {
	// value: the folder of the project, an absolute path, whose `agents` folder holds one folder per agent.
	Project string
	// value: the door's files below a folder; the project's, the folder an archive is written in or read from.
	Open func(root string) (system.Files, error)
	// value: how an agent's file is read and written.
	Manifests gateway.Manifests
	// value: the Library's one read of an entry as a tree, by a Library name: its file and every file of the folder
	// beside it, by their paths in its source, which an agent made from another is read through; not found when its
	// source holds no file of that name, or is no source.
	Library func(ctx context.Context, name string) (entry map[string][]byte, found bool, err error)
	// value: the project of a name, the one the folder is for an empty name: its name and its folder below the folder,
	// not found outside one, where the agents are the owner's own Library's, or when no project has that name.
	Whose func(ctx context.Context, project string) (name, folder string, found bool, err error)
}

func (m Minds) project() (system.Files, error) {
	files, err := m.Open(m.Project)
	if err != nil {
		return nil, said(m.Project, err)
	}
	return files, nil
}

// invariant: what the door refuses is said in the words of the agents: a link, a second name, another owner or an
// open folder is unsafe, and anything else failed.
func said(subject string, err error) error {
	var known *failure.Error
	if errors.As(err, &known) && strings.HasPrefix(string(known.Mode.Code), "agent.") {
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

// invariant: the agents of a project named are read in its folder, which the project brick says; this brick asks it,
// and the project brick never asks for agents.
func (m Minds) List(ctx context.Context, in contract.ListInput) (contract.Agents, error) {
	files, err := m.project()
	if err != nil {
		return contract.Agents{}, err
	}
	project, folder, found, err := m.Whose(ctx, in.Project)
	switch {
	case err != nil:
		return contract.Agents{}, contract.FilesFailed.Because(m.Project, err)
	case !found && in.Project != "":
		return contract.Agents{}, contract.UnknownProject.Of(in.Project)
	case !found:
		project, folder = "", "."
	}
	kept := path.Join(folder, domain.Folder)
	listed, err := files.List(ctx, kept)
	switch {
	case is(err, system.NoFolder):
		return contract.Agents{Agents: []contract.Agent{}, Project: project}, nil
	case err != nil:
		return contract.Agents{}, said(kept, err)
	}
	agents := []contract.Agent{}
	for _, name := range domain.Entries(listed) {
		read, err := files.Read(ctx, path.Join(folder, domain.Entry(name)), mostFile)
		switch {
		case is(err, system.Link):
			agents = append(agents, contract.Agent{Name: name, Unreached: "a link, which is never followed"})
			continue
		case err != nil:
			continue
		case !domain.Named(name):
			agents = append(agents, contract.Agent{Name: name, Unreached: "a name no agent takes, which no command reaches"})
			continue
		}
		agent := contract.Agent{Name: name}
		if said, err := m.Manifests.Read(read.Bytes); err == nil {
			agent.Description, agent.Team, agent.Harness = said.Description, said.Team, said.Harness
		}
		agents = append(agents, agent)
	}
	slices.SortFunc(agents, func(a, b contract.Agent) int { return strings.Compare(a.Name, b.Name) })
	return contract.Agents{Agents: agents, Project: project}, nil
}

// invariant: the agents of the project in a folder below this one, `.` for this one, are the ones `List` reads, each
// with its prompt read through the same door; a prompt that is not there is none, and what the door refuses is said
// in its own words, for the brick that asked to say in its own.
func (m Minds) Kept(ctx context.Context, folder string) (contract.Kept, error) {
	files, err := m.Open(m.Project)
	if err != nil {
		return contract.Kept{}, err
	}
	kept := contract.Kept{Folder: domain.Folder, Prompts: []contract.Prompt{}}
	listed, err := files.List(ctx, path.Join(folder, domain.Folder))
	switch {
	case is(err, system.NoFolder):
		return kept, nil
	case err != nil:
		return contract.Kept{}, err
	}
	for _, name := range domain.Entries(listed) {
		prompt := contract.Prompt{Name: name, File: domain.Entry(name), Path: domain.Prompt(name)}
		read, err := files.Read(ctx, path.Join(folder, prompt.Path), mostFile)
		switch {
		case is(err, system.NoFile), is(err, system.NoFolder):
		case err != nil:
			return contract.Kept{}, err
		default:
			prompt.Bytes, prompt.Holds = read.Bytes, true
		}
		kept.Prompts = append(kept.Prompts, prompt)
	}
	return kept, nil
}

// value: the files a new agent's creation writes below the project's folder, its file and the files of its folder.
func Starting(name string) []string {
	made, _ := domain.Scaffold(name)
	writes := []string{domain.Entry(name)}
	for _, file := range made {
		writes = append(writes, domain.At(name)+"/"+file.Name)
	}
	return writes
}

// invariant: an agent is reached by a name the domain takes, and only once its file is one of the project's agents.
func (m Minds) reach(ctx context.Context, files system.Files, name string) (domain.Said, system.Read, error) {
	if !domain.Named(name) {
		return domain.Said{}, system.Read{}, contract.BadName.Of(name)
	}
	read, err := files.Read(ctx, domain.Entry(name), mostFile)
	switch {
	case is(err, system.NoFile), is(err, system.NoFolder):
		return domain.Said{}, system.Read{}, contract.NotFound.Of(name)
	case err != nil:
		return domain.Said{}, system.Read{}, said(name, err)
	}
	agent, err := m.Manifests.Read(read.Bytes)
	if err != nil {
		return domain.Said{}, system.Read{}, contract.FilesFailed.Because(name, err)
	}
	return agent, read, nil
}

// value: every folder and plain file of an agent's folder, by its path inside it, walked through the door; a link,
// a pipe or a device under it is refused, never followed, and an agent whose file has no folder beside it has none.
func (m Minds) walk(ctx context.Context, files system.Files, name string) ([]string, []domain.File, error) {
	folder := domain.At(name)
	if _, err := files.List(ctx, folder); is(err, system.NoFolder) {
		return nil, nil, nil
	}
	var folders []string
	var read []domain.File
	var down func(inside string) error
	down = func(inside string) error {
		at := folder
		if inside != "" {
			at += "/" + inside
		}
		listed, err := files.List(ctx, at)
		if err != nil {
			return said(name, err)
		}
		for _, each := range listed {
			below := path.Join(inside, each)
			_, err := files.List(ctx, folder+"/"+below)
			switch {
			case err == nil:
				folders = append(folders, below)
				if err := down(below); err != nil {
					return err
				}
				continue
			case is(err, system.Link):
				return contract.Unsafe.Of(name + "/" + below)
			case !is(err, system.NoFolder):
				return said(name, err)
			}
			file, err := files.Read(ctx, folder+"/"+below, mostFile)
			switch {
			case is(err, system.Link), is(err, system.NotAFile):
				return contract.Unsafe.Of(name + "/" + below)
			case err != nil:
				return said(name, err)
			}
			read = append(read, domain.File{Name: below, Bytes: file.Bytes})
		}
		return nil
	}
	if err := down(""); err != nil {
		return nil, nil, err
	}
	return folders, read, nil
}

func (m Minds) Show(ctx context.Context, in contract.AgentInput) (contract.Mind, error) {
	files, err := m.project()
	if err != nil {
		return contract.Mind{}, err
	}
	agent, _, err := m.reach(ctx, files, in.Agent)
	if err != nil {
		return contract.Mind{}, err
	}
	folders, read, err := m.walk(ctx, files, in.Agent)
	if err != nil {
		return contract.Mind{}, err
	}
	return m.mind(in.Agent, agent, folders, read), nil
}

func (m Minds) mind(name string, agent domain.Said, folders []string, read []domain.File) contract.Mind {
	var top, all []string
	for _, folder := range folders {
		if !strings.Contains(folder, "/") {
			top = append(top, folder)
		}
	}
	for _, file := range read {
		all = append(all, file.Name)
	}
	slices.Sort(top)
	slices.Sort(all)
	return contract.Mind{Name: name, Description: agent.Description, Team: agent.Team, Harness: agent.Harness, Folder: path.Join(m.Project, domain.At(name)), Layers: domain.Layers(top, all)}
}

// invariant: an agent lands whole or not at all: its folder through one archive the door unpacks where nothing is,
// then its file where nothing is, and a file that cannot land takes its folder back; a project with no agents folder
// yet has one made first, by the same door.
func (m Minds) land(ctx context.Context, files system.Files, name string, archive, manifest []byte) error {
	if err := files.Make(ctx, domain.Folder); err != nil {
		return said(domain.Folder, err)
	}
	if _, err := files.Read(ctx, domain.Entry(name), mostFile); !is(err, system.NoFile) {
		return contract.Exists.Of(name)
	}
	err := files.Unpack(ctx, archive, domain.At(name), system.Bounds{Most: mostArchive, MostEach: mostFile, Entries: mostEntries})
	switch {
	case is(err, system.Taken):
		return contract.Exists.Of(name)
	case is(err, system.Hostile), is(err, system.Overflowing):
		return contract.BadArchive.Because(name, err)
	case err != nil:
		return said(name, err)
	}
	if manifest == nil {
		return nil
	}
	return m.declare(ctx, files, name, manifest)
}

// invariant: an agent's file is written where nothing is; when it cannot be, the folder that landed for it goes.
func (m Minds) declare(ctx context.Context, files system.Files, name string, manifest []byte) error {
	err := files.Write(ctx, domain.Entry(name), manifest, 0o644, system.Seen{})
	if err == nil {
		return nil
	}
	_ = files.Discard(ctx, domain.At(name))
	if is(err, system.Changed) || is(err, system.NotAFile) {
		return contract.Exists.Of(name)
	}
	return said(name, err)
}

func (m Minds) Create(ctx context.Context, in contract.CreateInput) (contract.Mind, error) {
	if !domain.Named(in.Name) {
		return contract.Mind{}, contract.BadName.Of(in.Name)
	}
	files, err := m.project()
	if err != nil {
		return contract.Mind{}, err
	}
	agent := domain.Blank(in.Name)
	made, folders := domain.Scaffold(in.Name)
	if in.From != "" {
		agent, made, folders, err = m.offered(ctx, in.From)
		if err != nil {
			return contract.Mind{}, err
		}
	}
	if in.Team != "" || in.Harness != "" {
		edited, err := agent.Edited(given(in.Team), given(in.Harness))
		if err != nil {
			return contract.Mind{}, err
		}
		agent = edited
	}
	if err := m.land(ctx, files, in.Name, domain.Archive(made, folders), m.Manifests.Bytes(agent)); err != nil {
		return contract.Mind{}, err
	}
	return m.mind(in.Name, agent, folders, made), nil
}

// value: a flag of a creation, given when it is not empty.
func given(value string) *string {
	if value == "" {
		return nil
	}
	return &value
}

// invariant: an agent the Library offers is read through its one read of an entry, in the source its name says and
// no other: yours, `@spwn` or a shared source's; an entry of another kind is offered by no agent. What a new agent
// takes of it is what a fork takes, its journal left behind.
func (m Minds) offered(ctx context.Context, from string) (domain.Said, []domain.File, []string, error) {
	base, named := domain.Sourced(from)
	if !named {
		return domain.Said{}, nil, nil, contract.BadName.Of(from)
	}
	entry, found, err := m.Library(ctx, from)
	switch {
	case err != nil:
		return domain.Said{}, nil, nil, said(from, err)
	case !found:
		return domain.Said{}, nil, nil, contract.NotOffered.Of(from)
	}
	raw, copied, kept, isAgent := domain.Offered(entry, base)
	if !isAgent {
		return domain.Said{}, nil, nil, contract.NotOffered.Of(from)
	}
	agent, err := m.Manifests.Read(raw)
	if err != nil {
		return domain.Said{}, nil, nil, contract.FilesFailed.Because(from, err)
	}
	return agent, copied, kept, nil
}

func (m Minds) Edit(ctx context.Context, in contract.EditInput) (contract.Agent, error) {
	files, err := m.project()
	if err != nil {
		return contract.Agent{}, err
	}
	agent, read, err := m.reach(ctx, files, in.Agent)
	if err != nil {
		return contract.Agent{}, err
	}
	edited, err := agent.Edited(in.Team, in.Harness)
	if err != nil {
		return contract.Agent{}, err
	}
	if err := files.Write(ctx, domain.Entry(in.Agent), m.Manifests.Bytes(edited), 0o644, read.Seen); err != nil {
		return contract.Agent{}, said(in.Agent, err)
	}
	return contract.Agent{Name: in.Agent, Description: edited.Description, Team: edited.Team, Harness: edited.Harness}, nil
}

func (m Minds) Delete(ctx context.Context, in contract.AgentInput) (contract.Deleted, error) {
	files, err := m.project()
	if err != nil {
		return contract.Deleted{}, err
	}
	_, read, err := m.reach(ctx, files, in.Agent)
	if err != nil {
		return contract.Deleted{}, err
	}
	if err := files.Discard(ctx, domain.At(in.Agent)); err != nil && !is(err, system.NoFolder) {
		return contract.Deleted{}, said(in.Agent, err)
	}
	if err := files.Remove(ctx, domain.Entry(in.Agent), read.Seen); err != nil {
		if is(err, system.NoFile) {
			return contract.Deleted{}, contract.NotFound.Of(in.Agent)
		}
		return contract.Deleted{}, said(in.Agent, err)
	}
	return contract.Deleted{Name: in.Agent}, nil
}

func (m Minds) Fork(ctx context.Context, in contract.ForkInput) (contract.Forked, error) {
	if !domain.Named(in.As) {
		return contract.Forked{}, contract.BadName.Of(in.As)
	}
	files, err := m.project()
	if err != nil {
		return contract.Forked{}, err
	}
	agent, _, err := m.reach(ctx, files, in.Agent)
	if err != nil {
		return contract.Forked{}, err
	}
	folders, read, err := m.walk(ctx, files, in.Agent)
	if err != nil {
		return contract.Forked{}, err
	}
	var copied []domain.File
	var kept, layers []string
	for _, file := range read {
		if domain.Forked(file.Name) {
			copied = append(copied, file)
		}
	}
	for _, folder := range folders {
		if domain.Forked(folder) {
			kept = append(kept, folder)
			if !strings.Contains(folder, "/") {
				layers = append(layers, folder)
			}
		}
	}
	if err := m.land(ctx, files, in.As, domain.Archive(copied, kept), m.Manifests.Bytes(agent)); err != nil {
		return contract.Forked{}, err
	}
	if layers == nil {
		layers = []string{}
	}
	return contract.Forked{From: in.Agent, To: in.As, Layers: layers}, nil
}

func (m Minds) Export(ctx context.Context, in contract.ExportInput) (contract.Exported, error) {
	files, err := m.project()
	if err != nil {
		return contract.Exported{}, err
	}
	_, entry, err := m.reach(ctx, files, in.Agent)
	if err != nil {
		return contract.Exported{}, err
	}
	folders, read, err := m.walk(ctx, files, in.Agent)
	if err != nil {
		return contract.Exported{}, err
	}
	to := in.To
	switch {
	case to == "":
		to = m.Project
	case !path.IsAbs(to):
		to = path.Join(m.Project, to)
	}
	into, err := m.Open(to)
	if err != nil {
		return contract.Exported{}, said(to, err)
	}
	name := in.Agent + domain.Suffix
	if err := into.Write(ctx, name, domain.Archive(domain.Declared(read, entry.Bytes), folders), 0o600, system.Seen{}); err != nil {
		if is(err, system.Changed) || is(err, system.NotAFile) {
			return contract.Exported{}, contract.ArchiveExists.Of(path.Join(to, name))
		}
		return contract.Exported{}, said(path.Join(to, name), err)
	}
	return contract.Exported{Agent: in.Agent, Archive: path.Join(to, name)}, nil
}

// invariant: an archive carries its agent's file as `agent.yaml` at its root, so it lands under any name; once landed,
// that file leaves the folder and becomes the agent's own file beside it.
func (m Minds) declared(ctx context.Context, files system.Files, name string) (domain.Said, error) {
	inside := domain.At(name) + "/" + domain.Manifest
	read, err := files.Read(ctx, inside, mostFile)
	if is(err, system.NoFile) {
		return domain.Said{}, contract.NotFound.Of(name)
	}
	if err != nil {
		return domain.Said{}, err
	}
	agent, err := m.Manifests.Read(read.Bytes)
	if err != nil {
		return domain.Said{}, err
	}
	return agent, files.Remove(ctx, inside, read.Seen)
}

func (m Minds) Import(ctx context.Context, in contract.ImportInput) (contract.Mind, error) {
	archive := in.Archive
	if !path.IsAbs(archive) {
		archive = path.Join(m.Project, archive)
	}
	name := in.As
	if name == "" {
		name = domain.ArchiveName(archive)
	}
	if !domain.Named(name) {
		return contract.Mind{}, contract.BadName.Of(name)
	}
	from, err := m.Open(path.Dir(archive))
	if err != nil {
		return contract.Mind{}, said(archive, err)
	}
	read, err := from.Read(ctx, path.Base(archive), mostArchive)
	switch {
	case is(err, system.TooLarge):
		return contract.Mind{}, contract.BadArchive.Because(archive, err)
	case err != nil:
		return contract.Mind{}, said(archive, err)
	}
	files, err := m.project()
	if err != nil {
		return contract.Mind{}, err
	}
	if err := m.land(ctx, files, name, read.Bytes, nil); err != nil {
		return contract.Mind{}, err
	}
	agent, err := m.declared(ctx, files, name)
	if err != nil {
		_ = files.Discard(ctx, domain.At(name))
		return contract.Mind{}, contract.BadArchive.Because(archive, err)
	}
	if err := m.declare(ctx, files, name, m.Manifests.Bytes(agent)); err != nil {
		return contract.Mind{}, err
	}
	folders, landed, err := m.walk(ctx, files, name)
	if err != nil {
		return contract.Mind{}, err
	}
	return m.mind(name, agent, folders, landed), nil
}
