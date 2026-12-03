package com.cst438.doodledungeon.api.roster;

import java.util.UUID;

public record RosterMember(UUID id, String name, String guardianClass, String artUrl) {}
