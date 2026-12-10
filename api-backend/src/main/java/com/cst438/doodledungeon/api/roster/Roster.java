package com.cst438.doodledungeon.api.roster;

import java.util.List;
import java.util.UUID;

/** A saved roster and the guardian details needed to display its ordered members. */
public record Roster(UUID rosterId, UUID userId, String purpose, boolean activeDefense, List<RosterMember> members) {

    public Roster {
        members = List.copyOf(members);
    }
}
