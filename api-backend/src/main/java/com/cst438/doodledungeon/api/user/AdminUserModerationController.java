package com.cst438.doodledungeon.api.user;

import java.security.Principal;
import java.util.List;
import java.util.UUID;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/admin/users")
public class AdminUserModerationController {
    private final AdminUserModerationService service;

    public AdminUserModerationController(AdminUserModerationService service) {
        this.service = service;
    }

    @GetMapping("/access")
    public ResponseEntity<Void> checkAccess(Principal principal) {
        service.requireAdmin(UUID.fromString(principal.getName()));
        return ResponseEntity.noContent().build();
    }

    @GetMapping
    public List<UserProfile> listUsers(Principal principal) {
        UUID requestingUserId = UUID.fromString(principal.getName());
        return service.listUsers(requestingUserId);
    }

    @DeleteMapping("/{id}")
    public ResponseEntity<Void> deleteUser(
            Principal principal,
            @PathVariable UUID id) {
        UUID requestingUserId = UUID.fromString(principal.getName());
        service.deleteUser(requestingUserId, id);
        return ResponseEntity.noContent().build();
    }
}