package com.cst438.doodledungeon.api.roster;

import java.sql.ResultSet;
import java.sql.SQLException;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import java.util.stream.Collectors;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

@Service
@ConditionalOnProperty(name = "features.rosters", havingValue = "true")
public class JdbcRosterService implements RosterService {
    private static final String SAVED_ROSTER_TYPE = "saved";
    private static final int MAX_MEMBERS = 3;

    private final JdbcTemplate jdbc;

    public JdbcRosterService(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    @Override
    @Transactional(readOnly = true)
    public List<Roster> findByOwner(UUID userId) {
        requireUser(userId);
        return jdbc.query("""
                SELECT id
                FROM rosters
                WHERE owner_user_id = ? AND roster_type = ?
                ORDER BY created_at DESC, id
                """, (rs, row) -> rs.getObject("id", UUID.class), userId, SAVED_ROSTER_TYPE)
                .stream()
                .map(rosterId -> findOwned(userId, rosterId).orElseThrow())
                .toList();
    }

    @Override
    @Transactional
    public Roster create(UUID userId, List<UUID> guardianIds, String purpose) {
        requireUser(userId);
        validateGuardianIds(userId, guardianIds);

        UUID rosterId = UUID.randomUUID();
        jdbc.update("""
                INSERT INTO rosters (id, owner_user_id, roster_type, roster_purpose)
                VALUES (?, ?, ?, ?)
                """, rosterId, userId, SAVED_ROSTER_TYPE, purpose);
        insertMembers(rosterId, userId, guardianIds);
        return findOwned(userId, rosterId).orElseThrow();
    }

    @Override
    @Transactional
    public Optional<Roster> replace(UUID userId, UUID rosterId, List<UUID> guardianIds) {
        requireUser(userId);
        if (findOwned(userId, rosterId).isEmpty()) {
            return Optional.empty();
        }
        validateGuardianIds(userId, guardianIds);

        jdbc.update("DELETE FROM roster_members WHERE roster_id = ? AND owner_user_id = ?", rosterId, userId);
        insertMembers(rosterId, userId, guardianIds);
        return findOwned(userId, rosterId);
    }

    @Override
    @Transactional
    public Optional<Roster> updateMembers(UUID userId, UUID rosterId, List<UUID> guardianIds) {
        return replace(userId, rosterId, guardianIds);
    }

    @Override
    @Transactional
    public boolean delete(UUID userId, UUID rosterId) {
        requireUser(userId);
        return jdbc.update("""
                DELETE FROM rosters
                WHERE id = ? AND owner_user_id = ? AND roster_type = ?
                """, rosterId, userId, SAVED_ROSTER_TYPE) == 1;
    }

    @Override
    @Transactional
    public boolean setActiveDefense(UUID userId, UUID rosterId) {
        requireUser(userId);
        Optional<Roster> roster = findOwned(userId, rosterId);
        if (roster.isEmpty() || !"defending".equals(roster.get().purpose())) {
            return false;
        }
        if (roster.get().members().isEmpty()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Add a guardian before activating this team.");
        }
        return jdbc.update("UPDATE app_users SET active_defense_roster_id = ? WHERE id = ?", rosterId, userId) == 1;
    }

    @Override
    @Transactional(readOnly = true)
    public Optional<FriendDefense> findFriendDefense(UUID userId, String friendCode) {
        requireUser(userId);
        return jdbc.query("""
                SELECT u.display_name, g.id, g.name, g.class_name, g.art_url
                FROM app_users u
                JOIN rosters r ON r.id = u.active_defense_roster_id AND r.owner_user_id = u.id
                JOIN roster_members rm ON rm.roster_id = r.id AND rm.owner_user_id = u.id
                JOIN guardians g ON g.id = rm.guardian_id AND g.owner_user_id = u.id
                WHERE u.friend_code = ? AND u.id <> ? AND r.roster_type = 'saved' AND r.roster_purpose = 'defending'
                ORDER BY rm.slot_number
                """, rs -> {
            if (!rs.next()) return Optional.empty();
            String displayName = rs.getString("display_name");
            List<RosterMember> members = new ArrayList<>();
            do {
                members.add(mapMember(rs, members.size()));
            } while (rs.next());
            return Optional.of(new FriendDefense(displayName, members));
        }, friendCode, userId);
    }

    private Optional<Roster> findOwned(UUID userId, UUID rosterId) {
        List<SavedRoster> rosters = jdbc.query("""
                SELECT r.roster_purpose, (u.active_defense_roster_id IS NOT DISTINCT FROM r.id) AS active_defense
                FROM rosters r JOIN app_users u ON u.id = r.owner_user_id
                WHERE r.id = ? AND r.owner_user_id = ? AND r.roster_type = ?
                """, (rs, row) -> new SavedRoster(rs.getString("roster_purpose"), rs.getBoolean("active_defense")),
                rosterId, userId, SAVED_ROSTER_TYPE);
        if (rosters.isEmpty()) {
            return Optional.empty();
        }
        List<RosterMember> members = jdbc.query("""
                SELECT g.id, g.name, g.class_name, g.art_url
                FROM roster_members rm
                JOIN guardians g ON g.id = rm.guardian_id
                WHERE rm.roster_id = ? AND rm.owner_user_id = ?
                ORDER BY rm.slot_number
                """, this::mapMember, rosterId, userId);
        SavedRoster saved = rosters.getFirst();
        return Optional.of(new Roster(rosterId, userId, saved.purpose(), saved.activeDefense(), members));
    }

    private void validateGuardianIds(UUID userId, List<UUID> guardianIds) {
        if (guardianIds == null || guardianIds.size() > MAX_MEMBERS
                || guardianIds.stream().anyMatch(id -> id == null)
                || new HashSet<>(guardianIds).size() != guardianIds.size()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST,
                    "Choose up to three different guardians.");
        }
        if (guardianIds.isEmpty()) {
            return;
        }

        String placeholders = guardianIds.stream().map(id -> "?").collect(Collectors.joining(", "));
        Object[] parameters = new Object[guardianIds.size() + 1];
        parameters[0] = userId;
        for (int index = 0; index < guardianIds.size(); index++) {
            parameters[index + 1] = guardianIds.get(index);
        }
        Integer ownedCount = jdbc.queryForObject(
                "SELECT count(*) FROM guardians WHERE owner_user_id = ? AND id IN (" + placeholders + ")",
                Integer.class,
                parameters);
        if (ownedCount == null || ownedCount != guardianIds.size()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST,
                    "Every selected guardian must belong to your account.");
        }
    }

    private void insertMembers(UUID rosterId, UUID userId, List<UUID> guardianIds) {
        for (int index = 0; index < guardianIds.size(); index++) {
            jdbc.update("""
                    INSERT INTO roster_members (roster_id, owner_user_id, slot_number, guardian_id)
                    VALUES (?, ?, ?, ?)
                    """, rosterId, userId, index + 1, guardianIds.get(index));
        }
    }

    private void requireUser(UUID userId) {
        if (!Boolean.TRUE.equals(jdbc.queryForObject(
                "SELECT EXISTS (SELECT 1 FROM app_users WHERE id = ?)",
                Boolean.class,
                userId))) {
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Please sign in again.");
        }
    }

    private record SavedRoster(String purpose, boolean activeDefense) {}

    private RosterMember mapMember(ResultSet rs, int row) throws SQLException {
        return new RosterMember(
                rs.getObject("id", UUID.class),
                rs.getString("name"),
                rs.getString("class_name"),
                rs.getString("art_url"));
    }
}
