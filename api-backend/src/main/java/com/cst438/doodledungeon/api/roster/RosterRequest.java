package com.cst438.doodledungeon.api.roster;

import java.util.List;
import java.util.UUID;

/** Request body contains guardian IDs; ownership is derived from the authenticated user. */
public record RosterRequest(List<UUID> members, String purpose) {}
