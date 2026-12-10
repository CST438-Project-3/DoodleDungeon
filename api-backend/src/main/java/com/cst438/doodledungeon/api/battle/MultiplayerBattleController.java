package com.cst438.doodledungeon.api.battle;

import java.security.Principal;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;

@RestController
@RequestMapping("/api/battles")
public class MultiplayerBattleController {
    private final MultiplayerBattleService battles;
    private final LeaderboardService leaderboard;

    public MultiplayerBattleController(MultiplayerBattleService battles, LeaderboardService leaderboard) {
        this.battles = battles;
        this.leaderboard = leaderboard;
    }

    @PostMapping
    public MultiplayerBattleService.Match play(Principal principal, @RequestBody MultiplayerBattleService.Request request) {
        return battles.play(userId(principal), request);
    }

    @GetMapping("/defense")
    public MultiplayerBattleService.DefenseSummary defense(Principal principal) {
        return battles.defenseSummary(userId(principal));
    }

    @GetMapping("/leaderboard")
    public LeaderboardService.Leaderboard leaderboard(Principal principal) {
        return leaderboard.get(userId(principal));
    }

    private UUID userId(Principal principal) {
        if (principal == null) throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Please sign in again.");
        try {
            return UUID.fromString(principal.getName());
        } catch (IllegalArgumentException exception) {
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Invalid authenticated user ID.");
        }
    }
}
