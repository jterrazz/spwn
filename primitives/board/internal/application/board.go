package application

import (
	"context"
	"errors"

	"spwn.sh/primitives/board/contract"
	"spwn.sh/primitives/board/internal/application/gateway"
	"spwn.sh/primitives/board/internal/domain"
)

// value: the use cases of the board, one method per call of the contract.
type Board struct {
	Messages gateway.Messages
}

func (b Board) Post(ctx context.Context, in contract.PostInput) (contract.Posted, error) {
	channel, err := domain.NamedChannel(in.Channel)
	if err != nil {
		return contract.Posted{}, err
	}
	text, err := domain.Text(in.Text)
	if err != nil {
		return contract.Posted{}, err
	}
	project := folder(in.Project)
	if err := b.Messages.Append(ctx, project, channel, text); err != nil {
		return contract.Posted{}, stored(project, err)
	}
	return contract.Posted{Channel: string(channel), Text: text}, nil
}

func (b Board) Read(ctx context.Context, in contract.ReadInput) (contract.Thread, error) {
	channel, err := domain.NamedChannel(in.Channel)
	if err != nil {
		return contract.Thread{}, err
	}
	project := folder(in.Project)
	texts, found, err := b.Messages.Texts(ctx, project, channel)
	if err != nil {
		return contract.Thread{}, stored(project, err)
	}
	if !found {
		return contract.Thread{}, contract.NoChannel.Of(string(channel))
	}
	return contract.Thread{Channel: string(channel), Messages: domain.Numbered(texts)}, nil
}

func folder(project string) string {
	if project == "" {
		return "."
	}
	return project
}

func stored(project string, err error) error {
	if errors.Is(err, gateway.ErrNoProject) {
		return contract.NoProject.Of(project)
	}
	return contract.StoreFailed.Because(project, err)
}
