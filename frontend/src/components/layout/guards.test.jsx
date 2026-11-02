import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { HomeGate, RequireAuth, RequireRole } from './guards';
import { RoleSwitcher } from './RoleSwitcher';

const auth = vi.hoisted(() => ({ current: {} }));
vi.mock('@/context/AuthContext', () => ({ useAuth: () => auth.current }));

function mockAuth({ status = 'authenticated', roles = ['member'], activeRole = 'member' } = {}) {
  const setActiveRole = vi.fn();
  auth.current = { status, roles, activeRole, hasRole: (r) => roles.includes(r), setActiveRole };
  return setActiveRole;
}

function renderAt(path) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/login" element={<p>Login page</p>} />
        <Route element={<RequireAuth />}>
          <Route path="/app" element={<p>Member home</p>} />
          <Route path="/app/trainer" element={<RequireRole role="trainer" />}>
            <Route index element={<p>Trainer home</p>} />
          </Route>
          <Route path="/app/admin" element={<RequireRole role="admin" />}>
            <Route index element={<p>Admin home</p>} />
          </Route>
        </Route>
      </Routes>
    </MemoryRouter>,
  );
}

describe('route guards', () => {
  beforeEach(() => mockAuth());

  it('redirects anonymous visitors to login', () => {
    mockAuth({ status: 'anonymous', roles: [] });
    renderAt('/app');
    expect(screen.getByText('Login page')).toBeInTheDocument();
  });

  it('shows a loader while the session is being restored', () => {
    mockAuth({ status: 'loading', roles: [] });
    renderAt('/app');
    expect(screen.queryByText('Member home')).not.toBeInTheDocument();
    expect(screen.queryByText('Login page')).not.toBeInTheDocument();
  });

  it('sends users without the role back to their home', () => {
    mockAuth({ roles: ['member'] });
    renderAt('/app/admin');
    expect(screen.getByText('Member home')).toBeInTheDocument();
    expect(screen.queryByText('Admin home')).not.toBeInTheDocument();
  });

  it('lets a multi-role account open the trainer area and activates that role', async () => {
    const setActiveRole = mockAuth({ roles: ['member', 'trainer'], activeRole: 'member' });
    renderAt('/app/trainer');
    expect(screen.getByText('Trainer home')).toBeInTheDocument();
    await waitFor(() => expect(setActiveRole).toHaveBeenCalledWith('trainer'));
  });
});

describe('HomeGate', () => {
  function renderHome() {
    return render(
      <MemoryRouter initialEntries={['/']}>
        <Routes>
          <Route element={<HomeGate />}>
            <Route path="/" element={<p>Landing page</p>} />
          </Route>
          <Route path="/app" element={<p>Dashboard</p>} />
        </Routes>
      </MemoryRouter>,
    );
  }

  it('sends a signed-in member to the dashboard', () => {
    mockAuth({ status: 'authenticated' });
    renderHome();
    expect(screen.getByText('Dashboard')).toBeInTheDocument();
    expect(screen.queryByText('Landing page')).not.toBeInTheDocument();
  });

  it('keeps the landing page for visitors', () => {
    mockAuth({ status: 'anonymous', roles: [] });
    renderHome();
    expect(screen.getByText('Landing page')).toBeInTheDocument();
  });

  it('shows the landing page while the session is still being checked', () => {
    mockAuth({ status: 'loading', roles: [] });
    renderHome();
    expect(screen.getByText('Landing page')).toBeInTheDocument();
    expect(screen.queryByText('Dashboard')).not.toBeInTheDocument();
  });
});

describe('RoleSwitcher', () => {
  it('shows a static label for single-role accounts', () => {
    mockAuth({ roles: ['member'] });
    render(
      <MemoryRouter>
        <RoleSwitcher />
      </MemoryRouter>,
    );
    expect(screen.getByText('Member')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /switch role/i })).not.toBeInTheDocument();
  });

  it('lists only the roles the account holds and switches on select', async () => {
    const setActiveRole = mockAuth({ roles: ['member', 'trainer'], activeRole: 'member' });
    render(
      <MemoryRouter initialEntries={['/app']}>
        <Routes>
          <Route path="/app" element={<RoleSwitcher />} />
          <Route path="/app/trainer" element={<p>Trainer home</p>} />
        </Routes>
      </MemoryRouter>,
    );
    await userEvent.click(screen.getByRole('button', { name: /switch role/i }));
    const items = await screen.findAllByRole('menuitem');
    expect(items.map((i) => i.textContent)).toEqual(['Member', 'Trainer']);
    await userEvent.click(screen.getByRole('menuitem', { name: 'Trainer' }));
    expect(setActiveRole).toHaveBeenCalledWith('trainer');
    expect(await screen.findByText('Trainer home')).toBeInTheDocument();
  });
});
