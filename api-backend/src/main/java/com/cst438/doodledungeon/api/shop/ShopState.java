package com.cst438.doodledungeon.api.shop;

import java.util.List;

public record ShopState(int coinBalance, List<ShopItem> items) {
}
