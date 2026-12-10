package com.cst438.doodledungeon.api.shop;

import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;

import java.security.Principal;
import java.util.UUID;

@RestController
@RequestMapping("/api/shop")
public class ShopController {
    private final ShopService shopService;

    public ShopController(ShopService shopService) {
        this.shopService = shopService;
    }

    @GetMapping
    public ShopState getState(Principal principal) {
        return shopService.getState(userId(principal));
    }

    @PostMapping("/rewards")
    public BattleReward rewardWin(Principal principal, @RequestBody BattleRewardRequest request) {
        return shopService.rewardWin(userId(principal), request == null ? null : request.battleId());
    }

    @PostMapping("/items/{itemId}/purchase")
    public ShopState purchase(Principal principal, @PathVariable String itemId) {
        return shopService.purchase(userId(principal), itemId);
    }

    @PostMapping("/items/{itemId}/equip")
    public ShopState equip(Principal principal, @PathVariable String itemId) {
        return shopService.equip(userId(principal), itemId);
    }

    @PostMapping("/items/{itemId}/unequip")
    public ShopState unequip(Principal principal, @PathVariable String itemId) {
        return shopService.unequip(userId(principal), itemId);
    }

    private UUID userId(Principal principal) {
        if (principal == null) {
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Sign-in is required.");
        }
        try {
            return UUID.fromString(principal.getName());
        } catch (IllegalArgumentException exception) {
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Invalid user identity.", exception);
        }
    }
}
