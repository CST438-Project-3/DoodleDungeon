import { GUARDIAN_CLASSES, type GuardianClass } from '../guardians/guardian';

export const MOVES = {
  Warrior: {
    hp: 26,
    main: { name: 'Shield Bash', damage: 5, description: 'Strike the front enemy.' },
    special: { name: 'Cover', description: 'Protect the most injured unshielded ally below half HP from the next damaging action.' },
  },
  Brawler: {
    hp: 23,
    main: { name: 'Double Hit', damage: 4, description: 'Hit the front and back enemies. Focus both hits on the front if it is shielded or close to a knockout.' },
    special: { name: 'Finisher', damage: 10, description: 'Finish the weakest unshielded enemy at 8 HP or less.' },
  },
  Ranger: {
    hp: 20,
    main: { name: 'Quick Shot', damage: 6, description: 'Shoot the rearmost standing enemy.' },
    special: { name: 'Piercing Shot', damage: 7, bypassesShield: true, description: 'Shoot the weakest shielded enemy and break its shield.' },
  },
  Mage: {
    hp: 18,
    main: { name: 'Spark Bolt', damage: 5, description: 'Strike the enemy with the most remaining HP.' },
    special: { name: 'Chain Lightning', damage: 6, description: 'If two or more enemies are below half HP, hit each of them.' },
  },
};

export const DAMAGE_VARIATION = 2;
export const GUARD_CHANCE = 0.4;
const TEAM_SIZE = 3;
const TURN_LIMIT = 60;

export type Team = 'attackers' | 'defenders';
export type Winner = Team | 'draw';

export type BattleGuardian = {
  id: string;
  name: string;
  guardianClass: GuardianClass;
  artUrl?: string;
};

type Shield = { kind: 'cover' } | { kind: 'guard'; hits: number };
export type Fighter = BattleGuardian & {
  hp: number;
  shield: Shield | null;
  specialUsed: boolean;
  guardUsed: boolean;
};

type DamageMove = { name: string; damage: number; bypassesShield?: boolean };
type Attack = { kind: 'attack'; move: DamageMove; targets: Fighter[]; special?: { reason: string } };
type Plan = Attack | { kind: 'cover'; target: Fighter };
type Hit = { targetId: string; targetName: string; damage: number; blocked: number; defeated: boolean };

export type BattleTurn = {
  team: Team;
  actorId: string;
  targetTeam: Team;
  targetIds: string[];
  hits: Hit[];
  intent: string;
  text: string;
  teams: Record<Team, Fighter[]>;
};

export function isBattleClass(value: string): value is GuardianClass {
  return GUARDIAN_CLASSES.some(guardianClass => guardianClass === value);
}

function makeTeam(guardians: BattleGuardian[]): Fighter[] {
  return guardians.slice(0, TEAM_SIZE).map(guardian => ({
    ...guardian,
    hp: MOVES[guardian.guardianClass].hp,
    shield: null,
    specialUsed: false,
    guardUsed: false,
  }));
}

function healthFraction(fighter: Fighter) {
  return fighter.hp / MOVES[fighter.guardianClass].hp;
}

function lowestHp(fighters: Fighter[]): Fighter | undefined {
  return fighters.slice().sort((a, b) => a.hp - b.hp)[0];
}

function chooseMove(actor: Fighter, allies: Fighter[], enemies: Fighter[]): Plan {
  const living = enemies.filter(enemy => enemy.hp > 0);
  const { main } = MOVES[actor.guardianClass];
  const front = living[0];

  if (!actor.specialUsed) {
    switch (actor.guardianClass) {
      case 'Warrior': {
        const injured = allies.filter(ally => ally.id !== actor.id && ally.hp > 0
          && healthFraction(ally) < 0.5 && !ally.shield);
        injured.sort((a, b) => healthFraction(a) - healthFraction(b));
        if (injured[0]) return { kind: 'cover', target: injured[0] };
        break;
      }
      case 'Brawler': {
        const target = lowestHp(living.filter(enemy => enemy.hp <= 8 && !enemy.shield));
        if (target) return { kind: 'attack', move: MOVES.Brawler.special, targets: [target], special: { reason: 'An enemy is in finishing range.' } };
        break;
      }
      case 'Ranger': {
        const target = lowestHp(living.filter(enemy => enemy.shield));
        if (target) return { kind: 'attack', move: MOVES.Ranger.special, targets: [target], special: { reason: 'An enemy has a shield.' } };
        break;
      }
      case 'Mage': {
        const injured = living.filter(enemy => healthFraction(enemy) < 0.5);
        if (injured.length >= 2) return { kind: 'attack', move: MOVES.Mage.special, targets: injured,
          special: { reason: 'Multiple enemies are below half HP.' } };
        break;
      }
    }
  }

  const back = living[living.length - 1];
  switch (actor.guardianClass) {
    case 'Warrior':
      return { kind: 'attack', move: main, targets: [front] };
    case 'Brawler': {
      const focus = front.shield || front.hp <= 2 * (main.damage + DAMAGE_VARIATION);
      return { kind: 'attack', move: main, targets: [front, focus ? front : back] };
    }
    case 'Ranger':
      return { kind: 'attack', move: main, targets: [back] };
    case 'Mage': {
      const healthiest = living.reduce((a, b) => b.hp >= a.hp ? b : a);
      return { kind: 'attack', move: main, targets: [healthiest] };
    }
  }
}

function resolveShield(raw: number, shield: Shield | null, bypassesShield: boolean, covered: boolean) {
  if (bypassesShield) return { damage: raw, shield: null };
  if (covered || shield?.kind === 'cover') return { damage: 0, shield: null };
  if (shield?.kind === 'guard') {
    return { damage: Math.floor(raw / 2), shield: shield.hits > 1 ? { ...shield, hits: shield.hits - 1 } : null };
  }
  return { damage: raw, shield: null };
}

function applyAttack(attack: Attack, enemies: Fighter[], roll: () => number) {
  const hits: Hit[] = [];
  const updated = enemies.map(enemy => {
    const strikes = attack.targets.filter(target => target.id === enemy.id).length;
    if (!strikes) return enemy;
    let { hp, shield } = enemy;
    const covered = shield?.kind === 'cover';
    for (let hit = 0; hit < strikes && hp > 0; hit++) {
      const raw = attack.move.damage + roll();
      const result = resolveShield(raw, shield, attack.move.bypassesShield ?? false, covered);
      const damage = Math.min(hp, result.damage);
      hp -= damage;
      shield = result.shield;
      hits.push({ targetId: enemy.id, targetName: enemy.name, damage, blocked: raw - result.damage, defeated: hp === 0 });
    }
    return { ...enemy, hp, shield };
  });
  return { updated, hits };
}

export function takeBattleTurn(actor: Fighter, allies: Fighter[], enemies: Fighter[], random: () => number) {
  const plan = chooseMove(actor, allies, enemies);
  if (plan.kind === 'cover') {
    const intent = `${actor.name} prepares Cover for ${plan.target.name}, who is below half HP.`;
    return {
      allies: allies.map(ally => {
        if (ally.id === actor.id) return { ...ally, specialUsed: true };
        if (ally.id === plan.target.id) return { ...ally, shield: { kind: 'cover' } as const };
        return ally;
      }),
      enemies, targetsAllies: true, targetIds: [plan.target.id], hits: [], intent,
      text: `${actor.name} covers ${plan.target.name}. Cover blocks the next damaging action.`,
    };
  }

  if (!actor.guardUsed && !actor.shield && healthFraction(actor) < 0.5
      && !applyAttack(plan, enemies, () => DAMAGE_VARIATION).hits.some(hit => hit.defeated)
      && random() < GUARD_CHANCE) {
    return {
      allies: allies.map(ally => ally.id === actor.id
        ? { ...ally, guardUsed: true, shield: { kind: 'guard', hits: 2 } as const } : ally),
      enemies, targetsAllies: true, targetIds: [actor.id], hits: [],
      intent: `${actor.name} is below half HP and prepares to Guard.`,
      text: `${actor.name} guards. The next two hits deal half damage.`,
    };
  }

  const { updated, hits } = applyAttack(plan, enemies,
    () => Math.floor(random() * (2 * DAMAGE_VARIATION + 1)) - DAMAGE_VARIATION);
  const summary = hits.map(hit => {
    const damage = hit.damage ? `takes ${hit.damage}` : 'blocks the hit';
    const blocked = hit.damage && hit.blocked ? ` (${hit.blocked} blocked)` : '';
    return `${hit.targetName} ${damage}${blocked}${hit.defeated ? ' and is knocked out' : ''}`;
  });
  const targets = [...new Set(plan.targets)];
  const targetNames = targets.map(target => target.name).join(', ');
  const move = plan.move.name;
  const shieldBroken = plan.move.bypassesShield ? ' The shield breaks.' : '';
  return {
    allies: plan.special ? allies.map(ally => ally.id === actor.id ? { ...ally, specialUsed: true } : ally) : allies,
    enemies: updated, targetsAllies: false, targetIds: targets.map(target => target.id), hits,
    intent: `${plan.special ? `${plan.special.reason} ` : ''}${actor.name} aims ${move} at ${targetNames}.`,
    text: `${actor.name} uses ${move}. ${summary.join('; ')}.${shieldBroken}`,
  };
}

export function simulateBattle(attackers: BattleGuardian[], defenders: BattleGuardian[], random = Math.random) {
  const startingTeams = { attackers: makeTeam(attackers), defenders: makeTeam(defenders) };
  let teams = startingTeams;
  const nextSlot = { attackers: 0, defenders: 0 };
  const turns: BattleTurn[] = [];
  let team: Team = 'attackers';

  for (let index = 0; index < TURN_LIMIT; index++) {
    const opponent: Team = team === 'attackers' ? 'defenders' : 'attackers';
    const allies = teams[team];
    const enemies = teams[opponent];
    const slots = allies.map((_, index) => (nextSlot[team] + index) % allies.length);
    const slot = slots.find(index => allies[index].hp > 0);
    if (slot === undefined || !enemies.some(enemy => enemy.hp > 0)) break;

    const actor = allies[slot];
    const result = takeBattleTurn(actor, allies, enemies, random);
    teams = { ...teams, [team]: result.allies, [opponent]: result.enemies };
    turns.push({ team, actorId: actor.id, targetTeam: result.targetsAllies ? team : opponent,
      targetIds: result.targetIds, hits: result.hits, intent: result.intent, text: result.text, teams });
    nextSlot[team] = (slot + 1) % allies.length;
    team = opponent;
  }

  const attackerAlive = teams.attackers.some(fighter => fighter.hp > 0);
  const defenderAlive = teams.defenders.some(fighter => fighter.hp > 0);
  const winner: Winner = attackerAlive === defenderAlive ? 'draw' : attackerAlive ? 'attackers' : 'defenders';
  return { startingTeams, turns, winner };
}
