package com.cst438.doodledungeon.api.roster;

import java.util.List;

public record FriendDefense(String displayName, List<RosterMember> members) {
    public FriendDefense {
        members = List.copyOf(members);
    }
}
