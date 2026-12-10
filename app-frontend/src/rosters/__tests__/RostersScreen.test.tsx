import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import RostersScreen from '../RostersScreen';
import { Roster, RosterClient, RosterRequestError } from '../roster';

function makeClient(): jest.Mocked<RosterClient> {
  return {
    list: jest.fn().mockResolvedValue([]), create: jest.fn(), replace: jest.fn(),
    updateMembers: jest.fn(), activateDefense: jest.fn(), remove: jest.fn().mockResolvedValue(undefined),
  };
}

const oakId = '11111111-1111-4111-8111-111111111111';
const pineId = '22222222-2222-4222-8222-222222222222';
const guardians = [
  { id: oakId, name: 'Oak', guardianClass: 'Mage' },
  { id: pineId, name: 'Pine', guardianClass: 'Ranger' },
];
const oak = { ...guardians[0], artUrl: 'data:image/svg+xml;base64,oak' };

describe('RostersScreen', () => {
  // These are user-facing requirements: changing sessions, retrying failures, and confirming
  // a destructive action must work regardless of how the component stores its state internally.
  it('requires sign-in without fetching or inventing rosters', async () => {
    const client = makeClient();
    await render(<RostersScreen token={null} onClose={jest.fn()} client={client} />);
    expect(screen.getByText('Sign in to view and manage your rosters.')).toBeOnTheScreen();
    expect(client.list).not.toHaveBeenCalled();
  });

  it('loads the user’s rosters and displays saved guardian members', async () => {
    const client = makeClient();
    client.list.mockResolvedValue([{
      rosterId: 'r1', userId: 'u1',
      members: [oak, { id: '44444444-4444-4444-8444-444444444444', name: null, guardianClass: 'Ranger', artUrl: '' }],
    }]);
    await render(<RostersScreen token="test-session" guardians={guardians} onClose={jest.fn()} client={client} />);
    expect(await screen.findByText('Roster 1')).toBeOnTheScreen();
    expect(client.list).toHaveBeenCalledWith('test-session');
    expect(screen.getByText('Oak')).toBeOnTheScreen();
    expect(screen.getByText('Unnamed guardian')).toBeOnTheScreen();
  }, 15_000);

  it('shows a failed load and lets the user retry', async () => {
    const client = makeClient();
    client.list.mockRejectedValueOnce(new Error('Unable to reach the server.'));
    await render(<RostersScreen token="test-session" onClose={jest.fn()} client={client} />);
    expect(await screen.findByRole('alert')).toHaveTextContent('Unable to reach the server.');
    await fireEvent.press(screen.getByRole('button', { name: 'Refresh rosters' }));
    expect(await screen.findByText('No attacking teams yet')).toBeOnTheScreen();
    expect(client.list).toHaveBeenCalledTimes(2);
  });

  it('ends the app session when the roster API rejects its token', async () => {
    const client = makeClient();
    const onSessionExpired = jest.fn();
    client.list.mockRejectedValue(new RosterRequestError(401, 'Session expired.'));
    await render(<RostersScreen token="expired-session" onClose={jest.fn()}
      onSessionExpired={onSessionExpired} client={client} />);

    await waitFor(() => expect(onSessionExpired).toHaveBeenCalledTimes(1));
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('renders markup-looking guardian names as literal text', async () => {
    const client = makeClient();
    const name = '<script>alert("hello")</script>';
    client.list.mockResolvedValue([{
      rosterId: 'r1', userId: 'u1',
      members: [{ id: oakId, name, guardianClass: 'Mage', artUrl: '' }],
    }]);
    await render(<RostersScreen token="test-session" onClose={jest.fn()} client={client} />);
    await screen.findByText('Roster 1');
    expect(screen.getByText(name)).toBeOnTheScreen();
  });

  it('creates a roster with selected guardians and requires confirmation before deleting it', async () => {
    const client = makeClient();
    client.create.mockResolvedValue({ rosterId: 'r1', userId: 'u1', members: [oak] });
    await render(<RostersScreen token="test-session" guardians={guardians} onClose={jest.fn()} client={client} />);
    await screen.findByText('No attacking teams yet');
    await fireEvent.press(screen.getByRole('button', { name: '+ New attacking team' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Add Oak' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Save team' }));
    expect(await screen.findByText('Oak')).toBeOnTheScreen();
    expect(client.create).toHaveBeenCalledWith('test-session', [oakId], 'attacking');
    await fireEvent.press(screen.getByRole('button', { name: 'Delete team' }));
    expect(client.remove).not.toHaveBeenCalled();
    await fireEvent.press(screen.getByRole('button', { name: 'Confirm deletion' }));
    expect(await screen.findByText('No attacking teams yet')).toBeOnTheScreen();
    expect(client.remove).toHaveBeenCalledWith('test-session', 'r1');
  });

  it('persists guardian updates and uses the returned roster', async () => {
    const client = makeClient();
    client.list.mockResolvedValue([{ rosterId: 'r1', userId: 'u1', members: [oak] }]);
    client.updateMembers.mockResolvedValue({
      rosterId: 'r1', userId: 'u1',
      members: [{ ...guardians[1], artUrl: 'data:image/svg+xml;base64,pine' }],
    });
    await render(<RostersScreen token="test-session" guardians={guardians} onClose={jest.fn()} client={client} />);
    await screen.findByText('Roster 1');
    await fireEvent.press(screen.getByRole('button', { name: 'Edit team' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Remove Oak' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Add Pine' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Save team' }));
    expect(client.updateMembers).toHaveBeenCalledWith('test-session', 'r1', [pineId]);
    expect(await screen.findByText('Pine')).toBeOnTheScreen();
  });

  it('keeps the roster visible if deletion fails', async () => {
    const client = makeClient();
    client.list.mockResolvedValue([{ rosterId: 'r1', userId: 'u1', members: [] }]);
    client.remove.mockRejectedValue(new Error('Unable to delete roster.'));
    await render(<RostersScreen token="test-session" onClose={jest.fn()} client={client} />);
    await screen.findByText('Roster 1');
    await fireEvent.press(screen.getByRole('button', { name: 'Delete team' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Confirm deletion' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Unable to delete roster.');
    expect(screen.getByText('Roster 1')).toBeOnTheScreen();
    await waitFor(() => expect(screen.getByRole('button', { name: 'Confirm deletion' })).toBeEnabled());
  });

  it('cancels deletion without making a delete request or removing the roster', async () => {
    const client = makeClient();
    client.list.mockResolvedValue([{ rosterId: 'r1', userId: 'u1', members: [] }]);
    await render(<RostersScreen token="test-session" onClose={jest.fn()} client={client} />);
    await screen.findByText('Roster 1');
    await fireEvent.press(screen.getByRole('button', { name: 'Delete team' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Cancel deletion' }));
    expect(client.remove).not.toHaveBeenCalled();
    expect(screen.getByText('Roster 1')).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: 'Confirm deletion' })).toBeNull();
  });

  it('does not invent a roster on create failure and allows a successful retry', async () => {
    const client = makeClient();
    client.create.mockRejectedValueOnce(new Error('The server could not save this roster.'))
      .mockResolvedValueOnce({ rosterId: 'r1', userId: 'u1', members: [] });
    await render(<RostersScreen token="test-session" guardians={guardians} onClose={jest.fn()} client={client} />);
    await screen.findByText('No attacking teams yet');
    await fireEvent.press(screen.getByRole('button', { name: '+ New attacking team' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Add Oak' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Save team' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('The server could not save this roster.');
    expect(screen.queryByText('Roster 1')).toBeNull();
    await fireEvent.press(screen.getByRole('button', { name: 'Save team' }));
    expect(await screen.findByText('Roster 1')).toBeOnTheScreen();
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('never displays a previous user’s late response in the new session', async () => {
    const client = makeClient();
    let completeOldRequest!: (rosters: Roster[]) => void;
    client.list.mockImplementationOnce(() => new Promise(resolve => { completeOldRequest = resolve; }))
      .mockResolvedValueOnce([{ rosterId: 'new-roster', userId: 'new-user', members: [{ ...oak, name: 'New user guardian' }] }]);
    const view = await render(<RostersScreen token="old-session" onClose={jest.fn()} client={client} />);
    await view.rerender(<RostersScreen token="new-session" onClose={jest.fn()} client={client} />);
    expect(await screen.findByText('New user guardian')).toBeOnTheScreen();
    await act(async () => {
      completeOldRequest([{ rosterId: 'old-roster', userId: 'old-user', members: [{ ...oak, name: 'Old user guardian' }] }]);
    });
    expect(screen.queryByText('Old user guardian')).toBeNull();
    expect(screen.getByText('New user guardian')).toBeOnTheScreen();
    expect(client.list).toHaveBeenLastCalledWith('new-session');
  });

  it('prevents a second create while the first request is pending', async () => {
    const client = makeClient();
    let finishCreate!: (roster: Roster) => void;
    client.create.mockImplementation(() => new Promise(resolve => { finishCreate = resolve; }));
    await render(<RostersScreen token="test-session" guardians={guardians} onClose={jest.fn()} client={client} />);
    await screen.findByText('No attacking teams yet');
    await fireEvent.press(screen.getByRole('button', { name: '+ New attacking team' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Add Oak' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Save team' }));
    expect(screen.getByRole('button', { name: 'Saving…' })).toBeDisabled();
    await fireEvent.press(screen.getByRole('button', { name: 'Saving…' }));
    expect(client.create).toHaveBeenCalledTimes(1);
    await act(async () => { finishCreate({ rosterId: 'r1', userId: 'u1', members: [] }); });
    expect(screen.getByRole('button', { name: '+ New attacking team' })).toBeEnabled();
    expect(screen.getAllByText('Roster 1')).toHaveLength(1);
  });
  it('keeps defending teams separate and saves the purpose from the selected tab', async () => {
    const client = makeClient();
    const defender = { ...oak, id: '33333333-3333-4333-8333-333333333333', name: 'Lookout' };
    client.list.mockResolvedValue([
      { rosterId: 'a', userId: 'u1', members: [oak] },
      { rosterId: 'd', userId: 'u1', purpose: 'defending', members: [defender] },
    ]);
    client.create.mockResolvedValue({ rosterId: 'd2', userId: 'u1', purpose: 'defending', members: [oak] });
    await render(<RostersScreen token="test-session" guardians={guardians} client={client} />);
    expect(await screen.findByText('Oak')).toBeOnTheScreen();
    expect(screen.queryByText('Lookout')).toBeNull();
    await fireEvent.press(screen.getByRole('tab', { name: 'Defending' }));
    expect(await screen.findByText('Lookout')).toBeOnTheScreen();
    expect(screen.queryByText('Oak')).toBeNull();
    await fireEvent.press(screen.getByRole('button', { name: '+ New defending team' }));
    await fireEvent.changeText(screen.getByLabelText('Search guardians'), 'mage');
    expect(screen.queryByRole('button', { name: 'Add Pine' })).toBeNull();
    await fireEvent.press(screen.getByRole('button', { name: 'Add Oak' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Save team' }));
    expect(client.create).toHaveBeenCalledWith('test-session', [oakId], 'defending');
    expect(await screen.findByText('Oak')).toBeOnTheScreen();
  });

});
