package com.cst438.doodledungeon.api.roster;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

/** Boundary between HTTP routes and roster storage/business rules. */
public interface RosterService {

    List<Roster> findByOwner(UUID userId);

    boolean setActiveDefense(UUID userId, UUID rosterId);

    Optional<FriendDefense> findFriendDefense(UUID userId, String friendCode);

    Roster create(UUID userId, List<UUID> guardianIds, String purpose);

    // Empty means either the roster does not exist or it belongs to a different user.
    Optional<Roster> replace(UUID userId, UUID rosterId, List<UUID> guardianIds);

    Optional<Roster> updateMembers(UUID userId, UUID rosterId, List<UUID> guardianIds);

    // False also covers a roster owned by another user, so the API does not reveal it exists.
    boolean delete(UUID userId, UUID rosterId);
}
