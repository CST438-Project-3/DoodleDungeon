package com.cst438.doodledungeon.api.shop;

public record ShopItem(
        String id,
        String name,
        String description,
        int price,
        String frameColor,
        boolean owned,
        boolean equipped,
        String slot,
        String mark
) {
}
