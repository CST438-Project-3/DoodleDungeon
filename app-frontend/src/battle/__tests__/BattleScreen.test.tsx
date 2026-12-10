import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import * as Crypto from 'expo-crypto';
import * as battleModel from '../battle';
import BattleScreen from '../BattleScreen';
import * as rosterApi from '../../rosters/roster';
import { claimBattleWin } from '../../shop/shopApi';

jest.mock('../../shop/shopApi', () => ({
  claimBattleWin: jest.fn(),
}));

describe('BattleScreen coin rewards', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    jest.spyOn(Crypto, 'randomUUID').mockReturnValue('11111111-2222-4333-8444-555555555555');
    jest.spyOn(rosterApi.rosterClient, 'list').mockResolvedValue([]);
    jest.spyOn(battleModel, 'simulateBattle').mockReturnValue({
      startingTeams: { attackers: [], defenders: [] },
      turns: [],
      winner: 'attackers',
    });
    jest.mocked(claimBattleWin).mockResolvedValue({ coinsAwarded: 10, coinBalance: 10 });
  });

  it('claims and displays coins after the practice team wins', async () => {
    await render(<BattleScreen token="signed-in" guardians={[]} onSessionExpired={jest.fn()} />);
    await fireEvent.press(screen.getByRole('button', { name: 'Start battle' }));

    expect(await screen.findByText('You earned 10 coins! Balance: 10.')).toBeOnTheScreen();
    await waitFor(() => expect(claimBattleWin).toHaveBeenCalledWith('signed-in', expect.any(String)));
    expect(claimBattleWin).toHaveBeenCalledTimes(1);
  });

  it('replays a friend battle without claiming a practice reward', async () => {
    const members = [{ id: 'guardian', name: 'Longbow', guardianClass: 'Ranger', artUrl: '' }];
    jest.mocked(rosterApi.rosterClient.list).mockResolvedValue([
      { rosterId: 'attack', userId: 'player', members },
    ]);
    const lookup = jest.spyOn(rosterApi, 'getFriendDefense')
      .mockResolvedValue({ displayName: 'Rowan', members });
    try {
      await render(<BattleScreen token="signed-in" guardians={[]} onSessionExpired={jest.fn()} />);
      await fireEvent.press(screen.getByRole('tab', { name: 'Attack a friend' }));
      await fireEvent.changeText(screen.getByLabelText('Friend code'), '#0042');
      await fireEvent.press(screen.getByRole('button', { name: 'Find friend' }));
      expect(await screen.findByText('Opponent: Rowan')).toBeOnTheScreen();
      expect(lookup).toHaveBeenCalledWith('signed-in', '0042');
      await fireEvent.press(screen.getByRole('button', { name: 'Start battle' }));
      expect(await screen.findByText('Winner!')).toBeOnTheScreen();
      expect(claimBattleWin).not.toHaveBeenCalled();
    } finally {
      lookup.mockRestore();
    }
  });
});
