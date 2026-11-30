package application

import (
	"context"
	"errors"
	"path"
	"slices"
	"strings"

	"spwn.sh/core/agent/skill/contract"
	"spwn.sh/core/agent/skill/internal/application/gateway"
	"spwn.sh/core/agent/skill/internal/domain"
	system "spwn.sh/core/engine/system/contract"
	"spwn.sh/core/kernel/failure"
)

// value: the most a skill's file may weigh.
const mostFile = 1 << 20

// value: the skills of one project, kept as files below its folder, reached through the door alone.
type Skills struct {
	// value: the folder of the project, an absolute path, whose `skills` folder holds one file per skill.
	Project string
	// value: the door's files below a folder.
	Open func(root string) (system.Files, error)
	// value: how a skill's file is read and written.
	Manifests gateway.Manifests
	// value: the name of the project the folder is, or empty outside one, where the skills are the owner's own
	// Library's.
	Whose func(ctx context.Context) (string, error)
}

func (s Skills) project() (system.Files, error) {
	files, err := s.Open(s.Project)
	if err != nil {
		return nil, said(s.Project, err)
	}
	return files, nil
}

// invariant: what the door refuses is said in the words of the skills: a link, a second name, another owner or an
// open folder is unsafe, and anything else failed.
func said(subject string, err error) error {
	var known *failure.Error
	if errors.As(err, &known) && strings.HasPrefix(string(known.Mode.Code), "skill.") {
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

func (s Skills) List(ctx context.Context, _ contract.ListInput) (contract.Skills, error) {
	files, err := s.project()
	if err != nil {
		return contract.Skills{}, err
	}
	project, err := s.Whose(ctx)
	if err != nil {
		return contract.Skills{}, contract.FilesFailed.Because(s.Project, err)
	}
	listed, err := files.List(ctx, domain.Folder)
	switch {
	case is(err, system.NoFolder):
		return contract.Skills{Skills: []contract.Skill{}, Project: project}, nil
	case err != nil:
		return contract.Skills{}, said(domain.Folder, err)
	}
	skills := []contract.Skill{}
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
			skills = append(skills, contract.Skill{Name: name, Unreached: "a link, which is never followed"})
		case !domain.Named(name):
			skills = append(skills, contract.Skill{Name: name, Unreached: "a name no skill takes, which no command reaches"})
		case err != nil:
			skills = append(skills, contract.Skill{Name: name, Unreached: "a file the door does not read: a second name, another owner's, or past its bound"})
		default:
			if said, err := s.Manifests.Read(read.Bytes); err == nil && said.Is() {
				skills = append(skills, contract.Skill{Name: name, Description: said.Description, File: s.file(name)})
			}
		}
	}
	slices.SortFunc(skills, func(a, b contract.Skill) int { return strings.Compare(a.Name, b.Name) })
	return contract.Skills{Skills: skills, Project: project}, nil
}

func (s Skills) file(name string) string { return path.Join(s.Project, domain.At(name)) }

// invariant: a skill is reached by a name the domain takes, and only once its file is a plain file of the project's
// skills that says `kind: skill`.
func (s Skills) reach(ctx context.Context, files system.Files, name string) (domain.Said, system.Read, error) {
	if !domain.Named(name) {
		return domain.Said{}, system.Read{}, contract.BadName.Of(name)
	}
	read, err := files.Read(ctx, domain.At(name), mostFile)
	switch {
	case is(err, system.NoFile), is(err, system.NoFolder):
		return domain.Said{}, system.Read{}, contract.NotFound.Of(name)
	case err != nil:
		return domain.Said{}, system.Read{}, said(name, err)
	}
	skill, err := s.Manifests.Read(read.Bytes)
	if err != nil || !skill.Is() {
		return domain.Said{}, system.Read{}, contract.NotFound.Of(name)
	}
	return skill, read, nil
}

func (s Skills) Show(ctx context.Context, in contract.SkillInput) (contract.Shown, error) {
	files, err := s.project()
	if err != nil {
		return contract.Shown{}, err
	}
	skill, read, err := s.reach(ctx, files, in.Skill)
	if err != nil {
		return contract.Shown{}, err
	}
	return contract.Shown{Name: in.Skill, Description: skill.Description, File: s.file(in.Skill), Text: string(read.Bytes)}, nil
}

// invariant: a skill's file is written where no name is, never over one; a project with no skills folder yet has an
// empty one land first, through the door's unpacking.
func (s Skills) Create(ctx context.Context, in contract.CreateInput) (contract.Shown, error) {
	if !domain.Named(in.Name) {
		return contract.Shown{}, contract.BadName.Of(in.Name)
	}
	files, err := s.project()
	if err != nil {
		return contract.Shown{}, err
	}
	bounds := system.Bounds{Most: 1 << 10, MostEach: 1 << 10, Entries: 1}
	if err := files.Unpack(ctx, domain.Empty(), domain.Folder, bounds); err != nil && !is(err, system.Taken) {
		return contract.Shown{}, said(domain.Folder, err)
	}
	skill := domain.Blank()
	text := s.Manifests.Bytes(skill)
	err = files.Write(ctx, domain.At(in.Name), text, 0o644, system.Seen{})
	switch {
	case is(err, system.Changed), is(err, system.NotAFile):
		return contract.Shown{}, contract.Exists.Of(in.Name)
	case err != nil:
		return contract.Shown{}, said(in.Name, err)
	}
	return contract.Shown{Name: in.Name, Description: skill.Description, File: s.file(in.Name), Text: string(text)}, nil
}

func (s Skills) Delete(ctx context.Context, in contract.SkillInput) (contract.Deleted, error) {
	files, err := s.project()
	if err != nil {
		return contract.Deleted{}, err
	}
	_, read, err := s.reach(ctx, files, in.Skill)
	if err != nil {
		return contract.Deleted{}, err
	}
	if err := files.Remove(ctx, domain.At(in.Skill), read.Seen); err != nil {
		if is(err, system.NoFile) {
			return contract.Deleted{}, contract.NotFound.Of(in.Skill)
		}
		return contract.Deleted{}, said(in.Skill, err)
	}
	return contract.Deleted{Name: in.Skill}, nil
}
