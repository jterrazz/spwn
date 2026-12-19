package application

import (
	"context"
	"errors"
	"slices"
	"strings"

	agents "spwn.sh/core/agent/agent/contract"
	"spwn.sh/core/agent/team/contract"
	"spwn.sh/core/agent/team/internal/application/gateway"
	"spwn.sh/core/agent/team/internal/domain"
	system "spwn.sh/core/engine/system/contract"
	"spwn.sh/core/kernel/call"
	"spwn.sh/core/kernel/failure"
)

// value: the most a team's file may weigh.
const mostFile = 1 << 20

// value: the teams of one project, kept as files below its folder, read through the door alone; who belongs to each
// is asked of the agents.
type Teams struct {
	// value: the folder of the project, an absolute path, whose `teams` folder holds one file per team.
	Project string
	// value: the door's files below a folder.
	Open func(root string) (system.Files, error)
	// value: how a team's file is read.
	Manifests gateway.Manifests
	// value: the calls the brick may ask, `agents.list` among them.
	Peers *call.Router
	// value: the name of the project the folder is, or empty outside one, where the teams are the owner's own
	// Library's.
	Whose func(ctx context.Context) (string, error)
}

// invariant: what the door refuses is said in the words of the teams: a link, a second name or another owner is
// unsafe, and anything else failed.
func said(subject string, err error) error {
	var known *failure.Error
	if errors.As(err, &known) && strings.HasPrefix(string(known.Mode.Code), "team.") {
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

// value: the agents of the project by the team each names, sorted.
func (t Teams) members(ctx context.Context) (map[string][]string, error) {
	listed, err := call.Ask(ctx, t.Peers, agents.List, agents.ListInput{})
	if err != nil {
		return nil, said("agents", err)
	}
	members := map[string][]string{}
	for _, agent := range listed.Agents {
		if agent.Team != "" {
			members[agent.Team] = append(members[agent.Team], agent.Name)
		}
	}
	for _, names := range members {
		slices.Sort(names)
	}
	return members, nil
}

func (t Teams) team(name string, said domain.Said, members map[string][]string) contract.Team {
	belong := members[name]
	if belong == nil {
		belong = []string{}
	}
	return contract.Team{Name: name, Title: said.Title, Description: said.Description, Colour: said.Colour, Agents: belong}
}

func (t Teams) List(ctx context.Context, _ contract.ListInput) (contract.Teams, error) {
	files, err := t.Open(t.Project)
	if err != nil {
		return contract.Teams{}, said(t.Project, err)
	}
	project, err := t.Whose(ctx)
	if err != nil {
		return contract.Teams{}, contract.FilesFailed.Because(t.Project, err)
	}
	listed, err := files.List(ctx, domain.Folder)
	switch {
	case is(err, system.NoFolder):
		return contract.Teams{Teams: []contract.Team{}, Project: project}, nil
	case err != nil:
		return contract.Teams{}, said(domain.Folder, err)
	}
	members, err := t.members(ctx)
	if err != nil {
		return contract.Teams{}, err
	}
	teams := []contract.Team{}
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
			teams = append(teams, contract.Team{Name: name, Agents: []string{}, Unreached: "a link, which is never followed"})
			continue
		case !domain.Named(name):
			teams = append(teams, contract.Team{Name: name, Agents: []string{}, Unreached: "a name no team takes, which no command reaches"})
			continue
		}
		if err != nil {
			teams = append(teams, contract.Team{Name: name, Agents: []string{}, Unreached: "a file the door does not read: a second name, another owner's, or past its bound"})
			continue
		}
		team, err := t.Manifests.Read(read.Bytes)
		if err != nil || !team.Is() {
			teams = append(teams, contract.Team{Name: name, Agents: []string{}, Unreached: "a file that is no team's"})
			continue
		}
		teams = append(teams, t.team(name, team, members))
	}
	slices.SortFunc(teams, func(a, b contract.Team) int { return strings.Compare(a.Name, b.Name) })
	return contract.Teams{Teams: teams, Project: project}, nil
}

func (t Teams) Show(ctx context.Context, in contract.TeamInput) (contract.Team, error) {
	if !domain.Named(in.Team) {
		return contract.Team{}, contract.BadName.Of(in.Team)
	}
	files, err := t.Open(t.Project)
	if err != nil {
		return contract.Team{}, said(t.Project, err)
	}
	read, err := files.Read(ctx, domain.At(in.Team), mostFile)
	switch {
	case is(err, system.NoFile), is(err, system.NoFolder):
		return contract.Team{}, contract.NotFound.Of(in.Team)
	case err != nil:
		return contract.Team{}, said(in.Team, err)
	}
	team, err := t.Manifests.Read(read.Bytes)
	if err != nil {
		return contract.Team{}, contract.FilesFailed.Because(in.Team, err)
	}
	if !team.Is() {
		return contract.Team{}, contract.NotFound.Of(in.Team)
	}
	members, err := t.members(ctx)
	if err != nil {
		return contract.Team{}, err
	}
	return t.team(in.Team, team, members), nil
}
