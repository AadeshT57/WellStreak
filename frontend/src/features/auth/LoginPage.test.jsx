import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import LoginPage from './LoginPage';

const login = vi.fn();
const auth = vi.hoisted(() => ({ login: null }));
vi.mock('@/context/AuthContext', () => ({ useAuth: () => auth }));
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

function renderLogin() {
  return render(
    <MemoryRouter initialEntries={['/login']}>
      <Routes>
        <Route path="/login" element={<LoginPage />} />
        <Route path="/app" element={<p>Dashboard</p>} />
        <Route path="/app/onboarding" element={<p>Onboarding</p>} />
      </Routes>
    </MemoryRouter>,
  );
}

describe('LoginPage', () => {
  beforeEach(() => {
    login.mockReset();
    auth.login = login;
  });

  it('shows validation errors and does not submit an empty form', async () => {
    renderLogin();
    await userEvent.click(screen.getByRole('button', { name: /sign in/i }));
    expect(await screen.findByText('Email is required')).toBeInTheDocument();
    expect(screen.getByText('Password is required')).toBeInTheDocument();
    expect(login).not.toHaveBeenCalled();
  });

  it('rejects a malformed email address', async () => {
    renderLogin();
    await userEvent.type(screen.getByLabelText('Email'), 'not-an-email');
    await userEvent.type(screen.getByLabelText('Password'), 'whatever1');
    await userEvent.click(screen.getByRole('button', { name: /sign in/i }));
    expect(await screen.findByText('Enter a valid email address')).toBeInTheDocument();
    expect(login).not.toHaveBeenCalled();
  });

  it('signs in and sends onboarded members to the dashboard', async () => {
    login.mockResolvedValue({ user: { name: 'Aarav Shah', roles: ['member'] }, profile: { onboardingCompleted: true } });
    renderLogin();
    await userEvent.type(screen.getByLabelText('Email'), 'aarav@fitsphere.dev');
    await userEvent.type(screen.getByLabelText('Password'), 'Demo@12345');
    await userEvent.click(screen.getByRole('button', { name: /sign in/i }));
    await waitFor(() => expect(login).toHaveBeenCalledWith({ email: 'aarav@fitsphere.dev', password: 'Demo@12345' }));
    expect(await screen.findByText('Dashboard')).toBeInTheDocument();
  });

  it('sends members who have not onboarded to onboarding', async () => {
    login.mockResolvedValue({ user: { name: 'New User', roles: ['member'] }, profile: { onboardingCompleted: false } });
    renderLogin();
    await userEvent.type(screen.getByLabelText('Email'), 'new@fitsphere.dev');
    await userEvent.type(screen.getByLabelText('Password'), 'Demo@12345');
    await userEvent.click(screen.getByRole('button', { name: /sign in/i }));
    expect(await screen.findByText('Onboarding')).toBeInTheDocument();
  });

  it('shows the server error and stays on the login page', async () => {
    // A plain function: Vitest reports errors thrown by vi.fn implementations as test failures.
    auth.login = async () => {
      throw Object.assign(new Error('Request failed with status code 401'), { response: { status: 401, data: { message: 'Invalid email or password', errors: [] } } });
    };
    const { toast } = await import('sonner');
    renderLogin();
    await userEvent.type(screen.getByLabelText('Email'), 'aarav@fitsphere.dev');
    await userEvent.type(screen.getByLabelText('Password'), 'wrong-pass1');
    await userEvent.click(screen.getByRole('button', { name: /sign in/i }));
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith('Invalid email or password'));
    expect(screen.queryByText('Dashboard')).not.toBeInTheDocument();
  });
});
