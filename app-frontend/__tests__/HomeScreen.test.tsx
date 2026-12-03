import { fireEvent, render, screen } from '@testing-library/react-native';
import HomeScreen from '../src/HomeScreen';
import { listGuardians } from '../src/guardians/guardianApi';

jest.mock('../src/guardians/guardianApi', () => ({
  listGuardians: jest.fn(),
  saveGuardian: jest.fn(),
}));

const mockedListGuardians = jest.mocked(listGuardians);

describe('HomeScreen roster navigation', () => {
  beforeEach(() => {
    mockedListGuardians.mockResolvedValue([]);
    jest.spyOn(global, 'fetch').mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => [],
    } as Response);
  });

  afterEach(() => jest.restoreAllMocks());

  it('opens the signed-in user roster screen and returns home', async () => {
    await render(<HomeScreen token="session-token" displayName="Roster Tester"
      onLogout={jest.fn()} onSessionExpired={jest.fn()} />);

    await screen.findByText('Your dungeon starts here');
    await fireEvent.press(screen.getByRole('button', { name: 'My rosters' }));

    expect(await screen.findByRole('header', { name: 'My rosters' })).toBeOnTheScreen();
    expect(await screen.findByText('You do not have any rosters yet.')).toBeOnTheScreen();
    expect(global.fetch).toHaveBeenCalledWith(
      expect.stringContaining('/api/user/rosters'),
      expect.objectContaining({
        method: 'GET',
        headers: expect.objectContaining({ Authorization: 'Bearer session-token' }),
      }),
    );

    await fireEvent.press(screen.getByRole('button', { name: 'Back' }));
    expect(screen.getByText('Welcome, Roster Tester!')).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'My rosters' })).toBeEnabled();
  });
});
