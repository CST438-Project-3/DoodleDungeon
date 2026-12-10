import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { ApiError } from '../../api';
import ShopScreen from '../ShopScreen';
import { equipShopItem, getShopState, purchaseShopItem, ShopState } from '../shopApi';

jest.mock('../shopApi', () => ({
  equipShopItem: jest.fn(),
  getShopState: jest.fn(),
  purchaseShopItem: jest.fn(),
  unequipShopItem: jest.fn(),
}));

const initialState: ShopState = {
  coinBalance: 30,
  items: [{
    id: 'moss-frame',
    name: 'Moss Frame',
    description: 'A leafy guardian frame.',
    price: 25,
    frameColor: '#477b5c',
    owned: false,
    equipped: false,
  }],
};

describe('ShopScreen', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    jest.mocked(getShopState).mockResolvedValue(initialState);
  });

  it('loads the account balance and buys a frame using the server response', async () => {
    const updatedState: ShopState = {
      coinBalance: 5,
      items: [{ ...initialState.items[0], owned: true, equipped: false }],
    };
    jest.mocked(purchaseShopItem).mockResolvedValue(updatedState);
    const onStateChange = jest.fn();
    await render(<ShopScreen token="signed-in" onSessionExpired={jest.fn()} onStateChange={onStateChange} />);

    expect(await screen.findByText('30 coins')).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'Buy' }));

    await waitFor(() => expect(purchaseShopItem).toHaveBeenCalledWith('signed-in', 'moss-frame'));
    expect(await screen.findByText('5 coins')).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Equip' })).toBeOnTheScreen();
    expect(onStateChange).toHaveBeenLastCalledWith(updatedState);
  });

  it('shows purchase failures and preserves the current balance', async () => {
    jest.mocked(purchaseShopItem).mockRejectedValue(new ApiError('Not enough coins to buy this item.', 409));
    await render(<ShopScreen token="signed-in" onSessionExpired={jest.fn()} onStateChange={jest.fn()} />);
    await screen.findByText('30 coins');

    await fireEvent.press(screen.getByRole('button', { name: 'Buy' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('Not enough coins to buy this item.');
    expect(screen.getByText('30 coins')).toBeOnTheScreen();
  });

  it('equips an owned cosmetic and updates its button state', async () => {
    jest.mocked(getShopState).mockResolvedValue({
      coinBalance: 5,
      items: [{ ...initialState.items[0], owned: true, equipped: false }],
    });
    jest.mocked(equipShopItem).mockResolvedValue({
      coinBalance: 5,
      items: [{ ...initialState.items[0], owned: true, equipped: true }],
    });
    await render(<ShopScreen token="signed-in" onSessionExpired={jest.fn()} onStateChange={jest.fn()} />);
    await screen.findByRole('button', { name: 'Equip' });

    await fireEvent.press(screen.getByRole('button', { name: 'Equip' }));

    expect(await screen.findByRole('button', { name: 'Remove' })).toBeOnTheScreen();
    expect(equipShopItem).toHaveBeenCalledWith('signed-in', 'moss-frame');
  });
});
