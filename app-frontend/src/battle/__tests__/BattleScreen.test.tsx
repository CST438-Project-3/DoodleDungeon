import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import * as Crypto from 'expo-crypto';
import * as battleModel from '../battle';
import BattleScreen from '../BattleScreen';
import { rosterClient } from '../../rosters/roster';
import { claimBattleWin } from '../../shop/shopApi';

jest.mock('../../shop/shopApi', () => ({
  claimBattleWin: jest.fn(),
}));

describe('BattleScreen coin rewards', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    jest.spyOn(Crypto, 'randomUUID').mockReturnValue('11111111-2222-4333-8444-555555555555');
    jest.spyOn(rosterClient, 'list').mockResolvedValue([]);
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
});
