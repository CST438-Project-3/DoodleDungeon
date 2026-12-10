package com.cst438.doodledungeon.api.user;

import java.util.Arrays;
import java.util.List;
import java.util.Set;
import java.util.UUID;
import java.util.stream.Collectors;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

@Service
public class AdminUserModerationService {
    private final JdbcTemplate jdbc;
    private final UserService userService;
    private final Set<UUID> adminUserIds;

    public AdminUserModerationService(
            JdbcTemplate jdbc,
            UserService userService,
            @Value("${app.admin-user-ids:}") String configuredAdminUserIds) {
        this.jdbc = jdbc;
        this.userService = userService;
        this.adminUserIds = Arrays.stream(configuredAdminUserIds.split(","))
                .map(String::trim)
                .filter(value -> !value.isEmpty())
                .map(UUID::fromString)
                .collect(Collectors.toUnmodifiableSet());
    }

    @Transactional(readOnly = true)
    public List<UserProfile> listUsers(UUID requestingUserId) {
        requireAdmin(requestingUserId);

        return jdbc.query(
                """
                SELECT id, email, display_name, avatar_url, friend_code
                FROM app_users
                ORDER BY id
                """,
                (resultSet, row) -> new UserProfile(
                        resultSet.getObject("id", UUID.class),
                        resultSet.getString("email"),
                        resultSet.getString("display_name"),
                        resultSet.getString("avatar_url"),
                        resultSet.getString("friend_code")));
    }

    @Transactional
    public void deleteUser(UUID requestingUserId, UUID userId) {
        requireAdmin(requestingUserId);
        userService.deleteAccount(userId);
    }

    void requireAdmin(UUID requestingUserId) {
        boolean userExists = Boolean.TRUE.equals(jdbc.queryForObject(
                "SELECT EXISTS (SELECT 1 FROM app_users WHERE id = ?)",
                Boolean.class,
                requestingUserId));

        if (!userExists) {
            throw new ResponseStatusException(
                    HttpStatus.UNAUTHORIZED,
                    "Please sign in again.");
        }

        if (!adminUserIds.contains(requestingUserId)) {
            throw new ResponseStatusException(
                    HttpStatus.FORBIDDEN,
                    "Admin access is required.");
        }
    }
}