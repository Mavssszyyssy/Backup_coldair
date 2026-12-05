import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { existsSync } from 'node:fs';
import path from 'node:path';
import OrderSummary from './OrderSummary';

vi.mock('../../context/UserContext', () => ({ useUser: () => ({ currentLanguage: 'English' }) }));

afterEach(cleanup);
const item = { id: 'lg1', name: 'LG Premium Dual Inverter', imageUrl: '/catalog/ac/lg-hsn-ipx.jpg', horsepower: 2.5, price: 46499, quantity: 1 };
const view = (product, onPlaceOrder = vi.fn()) => <OrderSummary cart={[product]} totals={{ subtotal: 46499, vatAmount: 5579.88, deliveryFee: 350, discountAmount: 0, total: 52428.88 }} selectedPayment="cod" onPlaceOrder={onPlaceOrder} />;

it('uses the cart catalog image and keeps checkout totals and action intact', () => {
  const placeOrder = vi.fn();
  render(view(item, placeOrder));
  expect(screen.getByRole('img', { name: item.name })).toHaveAttribute('src', item.imageUrl);
  expect(existsSync(path.resolve('public', item.imageUrl.slice(1)))).toBe(true);
  expect(screen.getByText('Horsepower: 2.5 HP')).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Place order' }));
  expect(placeOrder).toHaveBeenCalledTimes(1);
});

it('renders an accessible AC icon for old carts without an image', () => {
  render(view({ ...item, imageUrl: '' }));
  expect(screen.getByRole('img', { name: /product image unavailable/ })).toBeInTheDocument();
  expect(document.querySelector('img')).toBeNull();
});

it('disables quantity controls at one item and at the available stock limit', () => {
  render(<OrderSummary cart={[{ ...item, quantity: 1, stock: 1 }]} totals={{ subtotal: 10, vatAmount: 0, deliveryFee: 0, discountAmount: 0, total: 10 }} selectedPayment="cod" onPlaceOrder={vi.fn()} onUpdateQuantity={vi.fn()} onRemoveItem={vi.fn()} />);
  expect(screen.getByRole('button', { name: `Decrease quantity of ${item.name}` })).toBeDisabled();
  expect(screen.getByRole('button', { name: `Increase quantity of ${item.name}` })).toBeDisabled();
});

it('handles failed images without a retry loop and loads a changed image source', () => {
  const { rerender } = render(view(item));
  fireEvent.error(screen.getByRole('img', { name: item.name }));
  expect(screen.getByRole('img', { name: /product image unavailable/ })).toBeInTheDocument();
  expect(document.querySelector('img')).toBeNull();
  rerender(view({ ...item, imageUrl: '/catalog/ac/tcl-uje-window.jpg' }));
  expect(screen.getByRole('img', { name: item.name })).toHaveAttribute('src', '/catalog/ac/tcl-uje-window-card.webp');
  expect(existsSync(path.resolve('public', 'catalog/ac/tcl-uje-window-card.webp'))).toBe(true);
  fireEvent.error(screen.getByRole('img', { name: item.name }));
  expect(screen.getByRole('img', { name: item.name })).toHaveAttribute('src', '/catalog/ac/tcl-uje-window.jpg');
});

it('lets a customer adjust or remove an item without leaving checkout', () => {
  const updateQuantity = vi.fn();
  const removeItem = vi.fn();
  render(<OrderSummary cart={[{ ...item, quantity: 2, stock: 3 }]} totals={{ subtotal: 10, vatAmount: 0, deliveryFee: 0, discountAmount: 0, total: 10 }} selectedPayment="cod" onPlaceOrder={vi.fn()} onUpdateQuantity={updateQuantity} onRemoveItem={removeItem} />);
  fireEvent.click(screen.getByRole('button', { name: `Increase quantity of ${item.name}` }));
  fireEvent.click(screen.getByRole('button', { name: `Decrease quantity of ${item.name}` }));
  fireEvent.click(screen.getByRole('button', { name: `Remove ${item.name}` }));
  expect(updateQuantity).toHaveBeenNthCalledWith(1, item.id, 3);
  expect(updateQuantity).toHaveBeenNthCalledWith(2, item.id, 1);
  expect(removeItem).toHaveBeenCalledWith(item.id);
});
