package com.cst438.doodledungeon.api.battle;

import java.util.ArrayList;
import java.util.List;
import java.util.UUID;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;

@Service
public class LeaderboardService {
    private static final int LIMIT = 10;
    private final JdbcTemplate jdbc;

    public record Entry(long rank, String displayName, long wins, long raidWins, long randomWins, boolean you) {}
    public record Leaderboard(List<Entry> leaders, Entry standing) {}

    public LeaderboardService(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    public Leaderboard get(UUID viewer) {
        return jdbc.query("""
                WITH wins AS (
                    SELECT attacker_id AS winner, defender_id AS opponent, reward_day, is_raid
                    FROM multiplayer_battles
                    WHERE replay #>> '{replay,winner}' = 'attackers'
                    UNION ALL
                    SELECT defender_id, attacker_id, reward_day, is_raid
                    FROM multiplayer_battles
                    WHERE replay #>> '{replay,winner}' = 'defenders'
                ), counts AS (
                    SELECT winner,
                           COUNT(DISTINCT (opponent, reward_day)) FILTER (WHERE is_raid) AS raid_wins,
                           COUNT(*) FILTER (WHERE NOT is_raid) AS random_wins
                    FROM wins GROUP BY winner
                ), totals AS (
                    SELECT winner, raid_wins, random_wins, raid_wins + random_wins AS win_count
                    FROM counts
                ), ranked AS (
                    SELECT winner, raid_wins, random_wins, win_count,
                           RANK() OVER (ORDER BY win_count DESC) AS place,
                           ROW_NUMBER() OVER (ORDER BY win_count DESC, winner) AS list_position
                    FROM totals
                )
                SELECT r.winner, r.win_count, r.raid_wins, r.random_wins, r.place, r.list_position, u.display_name
                FROM ranked r JOIN app_users u ON u.id = r.winner
                WHERE r.list_position <= ? OR r.winner = ?
                ORDER BY r.list_position
                """, rs -> {
            List<Entry> leaders = new ArrayList<>();
            Entry standing = null;
            while (rs.next()) {
                boolean you = viewer.equals(rs.getObject("winner", UUID.class));
                String name = rs.getString("display_name");
                if (name == null || name.isBlank() || name.contains("@")) name = "Dungeon player";
                Entry entry = new Entry(rs.getLong("place"), name.trim(), rs.getLong("win_count"),
                        rs.getLong("raid_wins"), rs.getLong("random_wins"), you);
                if (rs.getLong("list_position") <= LIMIT) leaders.add(entry);
                if (you) standing = entry;
            }
            return new Leaderboard(leaders, standing);
        }, LIMIT, viewer);
    }
}
