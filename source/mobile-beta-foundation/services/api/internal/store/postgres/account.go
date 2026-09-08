package postgres

import (
	"context"
	"fmt"

	"athletica.ai/api/internal/ids"
	"athletica.ai/api/internal/store"
)

// DeleteAccount removes the person and everything that belongs to them.
//
// One statement erases the account. Every table carrying user_id declares
// `ON DELETE CASCADE`, which is a deliberate schema decision rather than a
// convenience: the day a domain is added, its rows disappear with the account
// without anyone remembering to write a cleanup, and the conformance suite
// checks the result by reading every domain afterwards.
//
// There is no "deleted" flag anywhere in the schema. A person asking to be
// forgotten is not asking to be hidden.
func (s *Store) DeleteAccount(ctx context.Context, userID string) error {
	if !ids.IsUUID(userID) {
		return store.ErrNotFound
	}
	tag, err := s.pool.Exec(ctx, `DELETE FROM users WHERE id = $1`, userID)
	if err != nil {
		return fmt.Errorf("postgres: delete account: %w", err)
	}
	if tag.RowsAffected() == 0 {
		// Второй запрос не имеет права отчитаться об успехе, которого не было.
		return store.ErrNotFound
	}
	return nil
}
