import { MOVES, simulateBattle, takeBattleTurn, type Fighter } from '../battle';

function fighter(guardianClass: Fighter['guardianClass'], changes: Partial<Fighter> = {}): Fighter {
  return { id: guardianClass, name: guardianClass, guardianClass, hp: MOVES[guardianClass].hp,
    shield: null, specialUsed: false, guardUsed: false, ...changes };
}

const average = () => 0.5;

test('the attacking team starts, teams alternate, and only standing guardians act', () => {
  const battle = simulateBattle([fighter('Warrior'), fighter('Ranger'), fighter('Mage')],
    [fighter('Brawler'), fighter('Mage'), fighter('Ranger')], average);
  expect(battle.winner).not.toBe('draw');
  let teams = battle.startingTeams;
  battle.turns.forEach((turn, index) => {
    expect(turn.team).toBe(index % 2 === 0 ? 'attackers' : 'defenders');
    expect(teams[turn.team].find(guardian => guardian.id === turn.actorId)?.hp).toBeGreaterThan(0);
    teams = turn.teams;
  });
  expect(battle.startingTeams.defenders[0].hp).toBe(23);
  expect(battle.turns[0].teams.defenders[0].hp).toBe(18);
});

test('Warrior covers the most injured eligible ally once', () => {
  const warrior = fighter('Warrior');
  const atHalf = fighter('Ranger', { hp: 10 });
  const injured = fighter('Mage', { hp: 6 });
  const enemy = fighter('Brawler');
  const result = takeBattleTurn(warrior, [warrior, atHalf, injured], [enemy], average);
  expect(result.targetIds).toEqual([injured.id]);
  expect(result.allies[2].shield).toEqual({ kind: 'cover' });
  expect(result.allies[0].specialUsed).toBe(true);
  const next = takeBattleTurn(result.allies[0], result.allies, [enemy], average);
  expect(next.enemies[0].hp).toBe(18);
});

test('Cover blocks both Double Hit strikes and expires after the action', () => {
  const attacker = fighter('Brawler');
  const covered = fighter('Warrior', { shield: { kind: 'cover' } });
  const result = takeBattleTurn(attacker, [attacker], [covered], average);
  expect(result.enemies[0]).toMatchObject({ hp: covered.hp, shield: null });
  expect(result.text.match(/blocks the hit/g)).toHaveLength(2);
});

test('Double Hit consumes both Guard charges and halves each hit', () => {
  const attacker = fighter('Brawler');
  const guarded = fighter('Warrior', { shield: { kind: 'guard', hits: 2 } });
  const back = fighter('Mage');
  const result = takeBattleTurn(attacker, [attacker], [guarded, back], average);
  expect(result.enemies[0]).toMatchObject({ hp: guarded.hp - 4, shield: null });
  expect(result.enemies[1].hp).toBe(back.hp);
});

test('main moves spread early damage across the front, middle, and back', () => {
  const front = fighter('Warrior', { hp: 19 });
  const middle = fighter('Brawler');
  const back = fighter('Ranger');
  const enemies = [front, middle, back];
  for (const [guardianClass, targets] of [
    ['Warrior', [front.id]], ['Brawler', [front.id, back.id]],
    ['Ranger', [back.id]], ['Mage', [middle.id]],
  ] as const) {
    const actor = fighter(guardianClass);
    const turn = takeBattleTurn(actor, [actor], enemies, average);
    expect(turn.targetIds).toEqual(targets);
    expect(turn.hits.map(hit => hit.targetId)).toEqual(targets);
  }
});

test('Double Hit focuses both strikes when it has a chance to finish the front enemy', () => {
  const attacker = fighter('Brawler');
  const front = fighter('Warrior', { hp: 12 });
  const back = fighter('Mage');
  const result = takeBattleTurn(attacker, [attacker], [front, back], () => 0.99);
  expect(result.hits.map(hit => hit.targetId)).toEqual([front.id, front.id]);
  expect(result.enemies.map(enemy => enemy.hp)).toEqual([0, back.hp]);
});

test('Brawler finishes an unshielded target at 8 HP on the minimum roll', () => {
  const attacker = fighter('Brawler');
  const guarded = fighter('Mage', { hp: 5, shield: { kind: 'guard', hits: 2 } });
  const exposed = fighter('Ranger', { hp: 8 });
  const result = takeBattleTurn(attacker, [attacker], [guarded, exposed], () => 0);
  expect(result.targetIds).toEqual([exposed.id]);
  expect(result.enemies.map(enemy => enemy.hp)).toEqual([5, 0]);
  expect(result.allies[0].specialUsed).toBe(true);
});

test.each([{ kind: 'cover' } as const, { kind: 'guard', hits: 2 } as const])(
  'Piercing Shot deals full damage and removes $kind', shield => {
    const attacker = fighter('Ranger');
    const shielded = fighter('Warrior', { shield });
    const unshielded = fighter('Mage', { hp: 4 });
    const result = takeBattleTurn(attacker, [attacker], [unshielded, shielded], average);
    expect(result.targetIds).toEqual([shielded.id]);
    expect(result.enemies[1]).toMatchObject({ hp: shielded.hp - 8, shield: null });
    expect(result.allies[0].specialUsed).toBe(true);
  },
);

test('Chain Lightning hits only standing enemies below half, with Cover protecting its recipient', () => {
  const attacker = fighter('Mage');
  const covered = fighter('Warrior', { hp: 10, shield: { kind: 'cover' } });
  const injured = fighter('Brawler', { hp: 11 });
  const atHalf = fighter('Ranger', { hp: 10 });
  const result = takeBattleTurn(attacker, [attacker], [covered, injured, atHalf], average);
  expect(result.targetIds).toEqual([covered.id, injured.id]);
  expect(result.enemies.map(enemy => enemy.hp)).toEqual([10, 4, 10]);
  expect(result.enemies[0].shield).toBeNull();
  expect(result.allies[0].specialUsed).toBe(true);
});

test('Guard can trigger below half when a knockout is impossible, without spending the special', () => {
  const attacker = fighter('Ranger', { hp: 9 });
  const enemy = fighter('Mage');
  const result = takeBattleTurn(attacker, [attacker], [enemy], () => 0.39);
  expect(result.allies[0]).toMatchObject({ guardUsed: true, specialUsed: false, shield: { kind: 'guard', hits: 2 } });
  expect(result.enemies[0].hp).toBe(enemy.hp);
  const spent = { ...result.allies[0], shield: null };
  expect(takeBattleTurn(spent, [spent], [enemy], () => 0).allies[0].shield).toBeNull();
  expect(takeBattleTurn(attacker, [attacker], [enemy], () => 0.4).enemies[0].hp).toBe(12);
});

test('a possible knockout takes priority over Guard and damage rolls vary by two', () => {
  const attacker = fighter('Ranger', { hp: 9 });
  const enemy = fighter('Mage', { hp: 8 });
  const low = takeBattleTurn(attacker, [attacker], [enemy], () => 0);
  const high = takeBattleTurn(attacker, [attacker], [enemy], () => 0.99);
  expect(low.allies[0].guardUsed).toBe(false);
  expect([low.enemies[0].hp, high.enemies[0].hp]).toEqual([4, 0]);
});
