import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import AuthPage from './AuthPage';

const login = vi.fn();
const auth = vi.hoisted(() => ({ login: null, register: null }));
vi.mock('@/context/AuthContext', () => ({ useAuth: () => auth }));
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
const platform = vi.hoisted(() => ({ data: { googleEnabled: false } }));
vi.mock('@/lib/hooks', async (importOriginal) => ({ ...(await importOriginal()), usePlatformConfig: () => platform }));

function renderLogin(url = '/login') {
  return render(
    <MemoryRouter initialEntries={[url]}>
      <Routes>
        <Route element={<AuthPage />}>
          <Route path="/login" element={null} />
          <Route path="/register" element={null} />
        </Route>
        <Route path="/app" element={<p>Dashboard</p>} />
        <Route path="/app/onboarding" element={<p>Onboarding</p>} />
      </Routes>
    </MemoryRouter>,
  );
}

describe('AuthPage tabs', () => {
  beforeEach(() => {
    platform.data = { googleEnabled: false };
  });

  it('selects the tab that matches the URL', () => {
    renderLogin('/register');
    expect(screen.getByRole('tab', { name: /create account/i })).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByRole('heading', { name: 'Create your account' })).toBeInTheDocument();
    expect(screen.getByLabelText('Full name')).toBeInTheDocument();
  });

  it('switches between sign in and create account on the same card', async () => {
    renderLogin();
    expect(screen.getByRole('tab', { name: /sign in/i })).toHaveAttribute('aria-selected', 'true');
    await userEvent.click(screen.getByRole('tab', { name: /create account/i }));
    expect(screen.getByRole('heading', { name: 'Create your account' })).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: /create account/i })).toHaveAttribute('aria-selected', 'true');
    await userEvent.keyboard('{ArrowLeft}');
    expect(screen.getByRole('heading', { name: 'Welcome back' })).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: /sign in/i })).toHaveFocus();
  });
});

describe('Sign in', () => {
  beforeEach(() => {
    login.mockReset();
    auth.login = login;
    platform.data = { googleEnabled: false };
  });

  it('offers Google sign-in only when the platform enables it', () => {
    const { unmount } = renderLogin();
    expect(screen.queryByRole('link', { name: /continue with google/i })).not.toBeInTheDocument();
    unmount();
    platform.data = { googleEnabled: true };
    renderLogin();
    expect(screen.getByRole('link', { name: /continue with google/i })).toHaveAttribute('href', '/api/v1/auth/google/start');
  });

  it('explains Google sign-in failures from the callback', async () => {
    const { toast } = await import('sonner');
    renderLogin('/login?error=google_not_allowed');
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith('Administrator accounts must sign in with their email and password.', { id: 'auth-google_not_allowed' }));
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
    await userEvent.type(screen.getByLabelText('Email'), 'aarav@wellstreak.dev');
    await userEvent.type(screen.getByLabelText('Password'), 'Demo@12345');
    await userEvent.click(screen.getByRole('button', { name: /sign in/i }));
    await waitFor(() => expect(login).toHaveBeenCalledWith({ email: 'aarav@wellstreak.dev', password: 'Demo@12345', rememberMe: false }));
    expect(await screen.findByText('Dashboard')).toBeInTheDocument();
  });

  it('sends members who have not onboarded to onboarding', async () => {
    login.mockResolvedValue({ user: { name: 'New User', roles: ['member'] }, profile: { onboardingCompleted: false } });
    renderLogin();
    await userEvent.type(screen.getByLabelText('Email'), 'new@wellstreak.dev');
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
    await userEvent.type(screen.getByLabelText('Email'), 'aarav@wellstreak.dev');
    await userEvent.type(screen.getByLabelText('Password'), 'wrong-pass1');
    await userEvent.click(screen.getByRole('button', { name: /sign in/i }));
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith('Invalid email or password'));
    expect(screen.queryByText('Dashboard')).not.toBeInTheDocument();
  });
});
