import { fireEvent, render, screen } from '@testing-library/react-native';
import { getLeaderboard } from '../src/battle/battleApi';
import LeaderboardScreen from '../src/stats/LeaderboardScreen';

jest.mock('../src/battle/battleApi', () => ({ getLeaderboard: jest.fn() }));

beforeEach(() => jest.resetAllMocks());

test('shows your standing even when you are outside the listed players', async () => {
  jest.mocked(getLeaderboard).mockResolvedValue({
    standing: { rank: 14, displayName: 'Bramble', wins: 2, you: true },
    leaders: [{ rank: 1, displayName: 'Rowan', wins: 12, you: false }],
  });
  await render(<LeaderboardScreen token="signed-in" onSessionExpired={jest.fn()} onOpenBattle={jest.fn()} />);
  expect(await screen.findByText('#14')).toBeOnTheScreen();
  expect(screen.getByText('2 ranked wins')).toBeOnTheScreen();
  expect(screen.getByText('Rowan')).toBeOnTheScreen();
});

test('can retry an unavailable leaderboard and open Battle when unranked', async () => {
  jest.mocked(getLeaderboard).mockRejectedValueOnce(new Error('Offline'))
    .mockResolvedValueOnce({ standing: null, leaders: [] });
  const onOpenBattle = jest.fn();
  await render(<LeaderboardScreen token="signed-in" onSessionExpired={jest.fn()} onOpenBattle={onOpenBattle} />);
  expect(await screen.findByRole('alert')).toBeOnTheScreen();
  await fireEvent.press(screen.getByRole('button', { name: 'Retry' }));
  expect(await screen.findByText('No ranked wins yet.')).toBeOnTheScreen();
  await fireEvent.press(screen.getByRole('button', { name: 'Find a battle' }));
  expect(onOpenBattle).toHaveBeenCalledTimes(1);
});
