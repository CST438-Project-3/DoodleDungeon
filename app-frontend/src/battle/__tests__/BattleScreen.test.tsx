import { fireEvent, render, screen } from '@testing-library/react-native';
import * as Crypto from 'expo-crypto';
import * as battleModel from '../battle';
import * as rosterApi from '../../rosters/roster';
import { claimBattleWin } from '../../shop/shopApi';
import { playMultiplayerBattle } from '../battleApi';
import BattleScreen from '../BattleScreen';

jest.mock('../../shop/shopApi', () => ({ claimBattleWin: jest.fn() }));
jest.mock('../battleApi', () => ({ playMultiplayerBattle: jest.fn() }));

const requestId = '11111111-2222-4333-8444-555555555555';
const members = [{ id: 'guardian', name: 'Longbow', guardianClass: 'Ranger', artUrl: '' }];
const replay: ReturnType<typeof battleModel.simulateBattle> = {
  startingTeams: { attackers: [], defenders: [] }, turns: [], winner: 'attackers',
};

beforeEach(() => {
  jest.clearAllMocks();
  jest.spyOn(Crypto, 'randomUUID').mockReturnValue(requestId);
  jest.spyOn(rosterApi.rosterClient, 'list').mockResolvedValue([
    { rosterId: 'attack', userId: 'player', members },
  ]);
  jest.spyOn(battleModel, 'simulateBattle').mockReturnValue(replay);
  jest.mocked(claimBattleWin).mockResolvedValue({ coinsAwarded: 10, coinBalance: 10 });
  jest.mocked(playMultiplayerBattle).mockResolvedValue({
    attacker: { displayName: 'Player', avatarUrl: null, members },
    defender: { displayName: 'Rowan', avatarUrl: null, members },
    replay, attackerCoins: 10, defenderCoins: 0, rematchAt: null,
  });
});

test('a random battle uses the selected roster and shows the server reward', async () => {
  await render(<BattleScreen token="signed-in" guardians={[]} onSessionExpired={jest.fn()} />);
  await screen.findByRole('radio', { name: /Roster 1/ });
  await fireEvent.press(screen.getByRole('button', { name: 'Battle' }));
  expect(await screen.findByText('You earned 10 coins.')).toBeOnTheScreen();
  expect(playMultiplayerBattle).toHaveBeenCalledWith('signed-in', requestId, 'attack', undefined);
  expect(battleModel.simulateBattle).not.toHaveBeenCalled();
  expect(claimBattleWin).not.toHaveBeenCalled();
});

test('a friend battle uses the friend code and does not claim a practice reward', async () => {
  const lookup = jest.spyOn(rosterApi, 'getFriendDefense').mockResolvedValue({ displayName: 'Rowan', members });
  try {
    await render(<BattleScreen token="signed-in" guardians={[]} onSessionExpired={jest.fn()} />);
    await fireEvent.press(screen.getByRole('tab', { name: 'Raid a Friend' }));
    await fireEvent.changeText(screen.getByLabelText('Friend code'), '#0042');
    await fireEvent.press(screen.getByRole('button', { name: 'Find friend' }));
    expect(await screen.findByText('Opponent: Rowan')).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'Battle friend' }));
    expect(await screen.findByText('Winner!')).toBeOnTheScreen();
    expect(playMultiplayerBattle).toHaveBeenCalledWith('signed-in', requestId, 'attack', '0042');
    expect(claimBattleWin).not.toHaveBeenCalled();
  } finally {
    lookup.mockRestore();
  }
});

test('practice uses the saved attacking team against bots and claims its reward', async () => {
  await render(<BattleScreen token="signed-in" guardians={[]} onSessionExpired={jest.fn()} />);
  await fireEvent.press(screen.getByRole('tab', { name: 'Practice' }));
  expect(screen.getAllByRole('radio')).toHaveLength(1);
  await fireEvent.press(screen.getByRole('button', { name: 'Start battle' }));
  expect(await screen.findByText('You earned 10 coins! Balance: 10.')).toBeOnTheScreen();
  expect(battleModel.simulateBattle).toHaveBeenCalledWith(members, expect.arrayContaining([
    expect.objectContaining({ name: 'Boulder' }),
  ]));
  expect(claimBattleWin).toHaveBeenCalledWith('signed-in', requestId);
  expect(playMultiplayerBattle).not.toHaveBeenCalled();
});

test('practice requires a saved attacking team', async () => {
  jest.mocked(rosterApi.rosterClient.list).mockResolvedValue([]);
  await render(<BattleScreen token="signed-in" guardians={[]} onSessionExpired={jest.fn()} />);
  await fireEvent.press(screen.getByRole('tab', { name: 'Practice' }));
  expect(await screen.findByText('Create an attacking team in Rosters to start a battle.')).toBeOnTheScreen();
  expect(screen.queryAllByRole('radio')).toHaveLength(0);
  expect(screen.getByRole('button', { name: 'Start battle' })).toBeDisabled();
});
