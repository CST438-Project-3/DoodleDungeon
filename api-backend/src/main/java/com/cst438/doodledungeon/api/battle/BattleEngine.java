package com.cst438.doodledungeon.api.battle;

import com.cst438.doodledungeon.api.roster.RosterMember;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import java.util.UUID;
import java.util.concurrent.ThreadLocalRandom;
import java.util.random.RandomGenerator;
import org.springframework.stereotype.Component;

@Component
public class BattleEngine {
    private static final int TURN_LIMIT = 60;
    private static final int DAMAGE_VARIATION = 2;
    private static final double GUARD_CHANCE = 0.4;

    public record Shield(String kind, Integer hits) {}
    public record Fighter(UUID id, String name, String guardianClass, int hp, Shield shield,
                          boolean specialUsed, boolean guardUsed) {
        Fighter withShield(Shield next) {
            return new Fighter(id, name, guardianClass, hp, next, specialUsed, guardUsed);
        }

        Fighter useSpecial() {
            return new Fighter(id, name, guardianClass, hp, shield, true, guardUsed);
        }

        Fighter guard() {
            return new Fighter(id, name, guardianClass, hp, new Shield("guard", 2), specialUsed, true);
        }

        Fighter afterHit(int damage, Shield next) {
            return new Fighter(id, name, guardianClass, hp - damage, next, specialUsed, guardUsed);
        }

        double healthFraction() {
            return (double) hp / maxHealth(guardianClass);
        }
    }

    public record Teams(List<Fighter> attackers, List<Fighter> defenders) {}
    public record Hit(UUID targetId, String targetName, int damage, int blocked, boolean defeated) {}
    public record Turn(String team, UUID actorId, String targetTeam, List<UUID> targetIds,
                       List<Hit> hits, String intent, String text, Teams teams) {}
    public record Replay(Teams startingTeams, List<Turn> turns, String winner) {}

    private record Move(String name, int power, List<Fighter> targets, String reason, boolean piercing) {
        Move(String name, int power, List<Fighter> targets, String reason) {
            this(name, power, targets, reason, false);
        }
    }

    private record Damage(List<Fighter> defenders, List<Hit> hits) {}
    private record Action(List<Fighter> allies, List<Fighter> enemies, boolean targetsAllies,
                          List<UUID> targets, List<Hit> hits, String intent, String text) {}

    public Replay simulate(List<RosterMember> attackers, List<RosterMember> defenders) {
        return simulate(attackers, defenders, ThreadLocalRandom.current());
    }

    Replay simulate(List<RosterMember> attackers, List<RosterMember> defenders, RandomGenerator random) {
        Teams starting = new Teams(makeTeam(attackers), makeTeam(defenders));
        Teams current = starting;
        List<Turn> turns = new ArrayList<>();
        int[] nextSlot = {0, 0};

        for (int turn = 0; turn < TURN_LIMIT; turn++) {
            int side = turn % 2;
            List<Fighter> allies = side == 0 ? current.attackers() : current.defenders();
            List<Fighter> enemies = side == 0 ? current.defenders() : current.attackers();
            int slot = nextLivingSlot(allies, nextSlot[side]);
            if (slot < 0 || nextLivingSlot(enemies, 0) < 0) break;

            Fighter actor = allies.get(slot);
            Action action = play(actor, allies, enemies, random);
            current = side == 0 ? new Teams(action.allies(), action.enemies()) : new Teams(action.enemies(), action.allies());
            String acting = side == 0 ? "attackers" : "defenders";
            String opposing = side == 0 ? "defenders" : "attackers";
            turns.add(new Turn(acting, actor.id(), action.targetsAllies() ? acting : opposing,
                    action.targets(), action.hits(), action.intent(), action.text(), current));
            nextSlot[side] = (slot + 1) % allies.size();
        }

        boolean attackerAlive = nextLivingSlot(current.attackers(), 0) >= 0;
        boolean defenderAlive = nextLivingSlot(current.defenders(), 0) >= 0;
        String winner = attackerAlive == defenderAlive ? "draw" : attackerAlive ? "attackers" : "defenders";
        return new Replay(starting, List.copyOf(turns), winner);
    }

    private static List<Fighter> makeTeam(List<RosterMember> members) {
        return members.stream().limit(3)
                .map(member -> new Fighter(member.id(), member.name() == null || member.name().isBlank()
                        ? "Unnamed guardian" : member.name(), member.guardianClass(), maxHealth(member.guardianClass()),
                        null, false, false))
                .toList();
    }

    private static int maxHealth(String guardianClass) {
        return switch (guardianClass) {
            case "Warrior" -> 26;
            case "Brawler" -> 23;
            case "Ranger" -> 20;
            case "Mage" -> 18;
            default -> throw new IllegalArgumentException("Unknown guardian class");
        };
    }

    private int nextLivingSlot(List<Fighter> team, int start) {
        for (int offset = 0; offset < team.size(); offset++) {
            int slot = (start + offset) % team.size();
            if (team.get(slot).hp() > 0) return slot;
        }
        return -1;
    }

    private Action play(Fighter actor, List<Fighter> allies, List<Fighter> enemies, RandomGenerator random) {
        if (actor.guardianClass().equals("Warrior") && !actor.specialUsed()) {
            Fighter target = allies.stream()
                    .filter(ally -> !ally.id().equals(actor.id()) && ally.hp() > 0
                            && ally.shield() == null && ally.healthFraction() < 0.5)
                    .min(Comparator.comparingDouble(Fighter::healthFraction)).orElse(null);
            if (target != null) {
                List<Fighter> protectedAllies = allies.stream().map(ally -> {
                    if (ally.id().equals(actor.id())) return ally.useSpecial();
                    if (ally.id().equals(target.id())) return ally.withShield(new Shield("cover", null));
                    return ally;
                }).toList();
                return new Action(protectedAllies, enemies, true, List.of(target.id()), List.of(),
                        actor.name() + " prepares Cover for " + target.name() + ".",
                        actor.name() + " covers " + target.name() + ". Cover blocks the next damaging action.");
            }
        }

        Move move = chooseAttack(actor, enemies.stream().filter(enemy -> enemy.hp() > 0).toList());
        if (!actor.guardUsed() && actor.shield() == null && actor.healthFraction() < 0.5
                && damage(move, enemies, () -> DAMAGE_VARIATION).hits().stream().noneMatch(Hit::defeated)
                && random.nextDouble() < GUARD_CHANCE) {
            List<Fighter> guarding = allies.stream()
                    .map(ally -> ally.id().equals(actor.id()) ? ally.guard() : ally).toList();
            return new Action(guarding, enemies, true, List.of(actor.id()), List.of(),
                    actor.name() + " is below half HP and prepares to Guard.",
                    actor.name() + " guards. The next two hits deal half damage.");
        }

        Damage result = damage(move, enemies, () -> random.nextInt(-DAMAGE_VARIATION, DAMAGE_VARIATION + 1));
        List<Fighter> after = move.reason() == null ? allies : allies.stream()
                .map(ally -> ally.id().equals(actor.id()) ? ally.useSpecial() : ally).toList();
        List<Fighter> targets = move.targets().stream().distinct().toList();
        String names = String.join(", ", targets.stream().map(Fighter::name).toList());
        List<String> impacts = result.hits().stream().map(hit -> hit.targetName()
                + (hit.damage() == 0 ? " blocks the hit" : " takes " + hit.damage())
                + (hit.defeated() ? " and is knocked out" : "")).toList();
        String intent = (move.reason() == null ? "" : move.reason() + " ")
                + actor.name() + " aims " + move.name() + " at " + names + ".";
        String text = actor.name() + " uses " + move.name() + ". " + String.join("; ", impacts) + "."
                + (move.piercing() ? " The shield breaks." : "");
        return new Action(after, result.defenders(), false, targets.stream().map(Fighter::id).toList(),
                result.hits(), intent, text);
    }

    private Move chooseAttack(Fighter actor, List<Fighter> enemies) {
        if (!actor.specialUsed()) {
            switch (actor.guardianClass()) {
                case "Brawler" -> {
                    Fighter target = enemies.stream().filter(enemy -> enemy.hp() <= 8 && enemy.shield() == null)
                            .min(Comparator.comparingInt(Fighter::hp)).orElse(null);
                    if (target != null) return new Move("Finisher", 10, List.of(target), "An enemy is in finishing range.");
                }
                case "Ranger" -> {
                    Fighter target = enemies.stream().filter(enemy -> enemy.shield() != null)
                            .min(Comparator.comparingInt(Fighter::hp)).orElse(null);
                    if (target != null) return new Move("Piercing Shot", 8, List.of(target), "An enemy has a shield.", true);
                }
                case "Mage" -> {
                    List<Fighter> injured = enemies.stream().filter(enemy -> enemy.healthFraction() < 0.5).toList();
                    if (injured.size() >= 2) return new Move("Chain Lightning", 7, injured, "Multiple enemies are below half HP.");
                }
                default -> { }
            }
        }

        Fighter front = enemies.getFirst();
        Fighter back = enemies.getLast();
        return switch (actor.guardianClass()) {
            case "Warrior" -> new Move("Shield Bash", 5, List.of(front), null);
            case "Brawler" -> new Move("Double Hit", 4,
                    List.of(front, front.shield() != null || front.hp() <= 2 * (4 + DAMAGE_VARIATION) ? front : back), null);
            case "Ranger" -> new Move("Quick Shot", 6, List.of(back), null);
            case "Mage" -> new Move("Spark Bolt", 6, List.of(enemies.stream()
                    .reduce((first, second) -> second.hp() >= first.hp() ? second : first).orElseThrow()), null);
            default -> throw new IllegalArgumentException("Unknown guardian class");
        };
    }

    private Damage damage(Move move, List<Fighter> enemies, java.util.function.IntSupplier roll) {
        List<Hit> hits = new ArrayList<>();
        List<Fighter> updated = new ArrayList<>(enemies.size());
        for (Fighter enemy : enemies) {
            long strikes = move.targets().stream().filter(target -> target.id().equals(enemy.id())).count();
            boolean covered = enemy.shield() != null && enemy.shield().kind().equals("cover");
            Fighter fighter = enemy;
            for (int hit = 0; hit < strikes && fighter.hp() > 0; hit++) {
                int raw = move.power() + roll.getAsInt();
                Shield shield = fighter.shield();
                int dealt = raw;
                if (move.piercing()) shield = null;
                else if (covered) {
                    dealt = 0;
                    shield = null;
                } else if (shield != null) {
                    dealt = raw / 2;
                    shield = shield.hits() > 1 ? new Shield("guard", shield.hits() - 1) : null;
                }
                int actual = Math.min(fighter.hp(), dealt);
                fighter = fighter.afterHit(actual, shield);
                hits.add(new Hit(fighter.id(), fighter.name(), actual, raw - dealt, fighter.hp() == 0));
            }
            updated.add(fighter);
        }
        return new Damage(List.copyOf(updated), List.copyOf(hits));
    }
}
