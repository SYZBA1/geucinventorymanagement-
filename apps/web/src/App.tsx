import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Navigate, NavLink, Route, Routes, useNavigate, useParams } from 'react-router-dom';
import type { ApiError, InventoryItem, LoginResponse } from '@geuc/shared';
import './App.css';

const API = import.meta.env.VITE_API_URL || (import.meta.env.PROD ? '' : 'http://localhost:4000');
const GOOGLE_CLIENT_ID = (import.meta.env.VITE_GOOGLE_CLIENT_ID as string | undefined)?.trim() || '';

interface GoogleCredentialResponse {
  credential?: string;
}

declare global {
  interface Window {
    google?: {
      accounts?: {
        id?: {
          initialize: (options: {
            client_id: string;
            callback: (response: GoogleCredentialResponse) => void;
          }) => void;
          renderButton: (
            parent: HTMLElement,
            options: { theme?: string; size?: string; width?: number; text?: string },
          ) => void;
        };
      };
    };
  }
}

interface LoginForm {
  email: string;
  password: string;
}

interface RegisterForm {
  name: string;
  email: string;
  password: string;
  confirmPassword: string;
}

function isApiError(value: unknown): value is ApiError {
  return typeof value === 'object' && value !== null && 'error' in value && typeof value.error === 'string';
}

function jsonArray(value: unknown): unknown[] {
  return Array.isArray(value) ? value : [];
}

function authHeaders(token: string): HeadersInit {
  return { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' };
}

function LoginPage({ onLogin }: { onLogin: (token: string) => void }) {
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [login, setLogin] = useState<LoginForm>({ email: '', password: '' });
  const [register, setRegister] = useState<RegisterForm>({
    name: '',
    email: '',
    password: '',
    confirmPassword: '',
  });
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [googleReady, setGoogleReady] = useState(false);
  const googleButtonRef = useRef<HTMLDivElement | null>(null);
  const navigate = useNavigate();

  function handleAuthSuccess(body: unknown): void {
    if (
      typeof body !== 'object' ||
      body === null ||
      !('token' in body) ||
      typeof body.token !== 'string'
    ) {
      throw new Error('The server returned an invalid login response');
    }
    const result = body as LoginResponse;
    onLogin(result.token);
    navigate('/', { replace: true });
  }

  useEffect(() => {
    if (!GOOGLE_CLIENT_ID) return;
    let cancelled = false;
    let attempts = 0;

    const tryInitGoogle = () => {
      if (cancelled) return;
      const gsi = window.google?.accounts?.id;
      const container = googleButtonRef.current;
      if (!gsi || !container) {
        if (attempts < 25) {
          attempts += 1;
          window.setTimeout(tryInitGoogle, 200);
        }
        return;
      }

      gsi.initialize({
        client_id: GOOGLE_CLIENT_ID,
        callback: (response: GoogleCredentialResponse) => {
          if (!response.credential) {
            setError('Google did not return a credential');
            return;
          }
          setError('');
          setSubmitting(true);
          void fetch(`${API}/api/auth/google`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ idToken: response.credential }),
          })
            .then(async (res) => {
              const body: unknown = await res.json();
              if (!res.ok) {
                throw new Error(isApiError(body) ? body.error : 'Unable to sign in with Google');
              }
              handleAuthSuccess(body);
            })
            .catch((failure: unknown) => {
              setError(failure instanceof Error ? failure.message : 'Unable to sign in with Google');
            })
            .finally(() => {
              if (!cancelled) setSubmitting(false);
            });
        },
      });

      container.innerHTML = '';
      gsi.renderButton(container, {
        theme: 'outline',
        size: 'large',
        width: 340,
        text: mode === 'register' ? 'signup_with' : 'continue_with',
      });
      setGoogleReady(true);
    };

    tryInitGoogle();
    return () => {
      cancelled = true;
    };
  }, [mode]);

  async function submit(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    setError('');

    if (mode === 'register') {
      if (register.password !== register.confirmPassword) {
        setError('Passwords do not match');
        return;
      }
      setSubmitting(true);
      try {
        const response = await fetch(`${API}/api/auth/register`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            name: register.name,
            email: register.email,
            password: register.password,
          }),
        });
        const body: unknown = await response.json();
        if (!response.ok) {
          throw new Error(isApiError(body) ? body.error : 'Unable to create account');
        }
        handleAuthSuccess(body);
      } catch (registerFailure: unknown) {
        setError(registerFailure instanceof Error ? registerFailure.message : 'Unable to create account');
      } finally {
        setSubmitting(false);
      }
      return;
    }

    setSubmitting(true);
    try {
      const response = await fetch(`${API}/api/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(login),
      });
      const body: unknown = await response.json();
      if (!response.ok) {
        throw new Error(isApiError(body) ? body.error : 'Unable to sign in');
      }
      handleAuthSuccess(body);
    } catch (loginFailure: unknown) {
      setError(loginFailure instanceof Error ? loginFailure.message : 'Unable to sign in');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <main className="login-page">
      <section className="login-card" aria-labelledby="login-title">
        <div className="login-brand-panel">
          <div className="login-brand-content">
            <img className="brand-logo brand-logo-login" src="/geuc-church-logo.png" alt="Gerji Emmanuel United Church" />
            <strong>GEUC Inventory</strong>
            <span>Gerji Emmanuel United Church</span>
          </div>
        </div>
        <div className="login-form-panel">
          <div className="auth-tabs" role="tablist" aria-label="Authentication mode">
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'login'}
              className={mode === 'login' ? 'auth-tab active' : 'auth-tab'}
              onClick={() => {
                setMode('login');
                setError('');
              }}
            >
              Login
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'register'}
              className={mode === 'register' ? 'auth-tab active' : 'auth-tab'}
              onClick={() => {
                setMode('register');
                setError('');
              }}
            >
              Create account
            </button>
          </div>
          <h1 id="login-title">{mode === 'login' ? 'Welcome back' : 'Create your account'}</h1>
          <p>{mode === 'login' ? 'Sign in to your inventory account' : 'Register to access the GEUC inventory system'}</p>
          <form onSubmit={(event) => void submit(event)} noValidate>
            {mode === 'register' ? (
              <>
                <label>Full Name*
                  <input
                    type="text"
                    autoComplete="name"
                    value={register.name}
                    onChange={(event) => setRegister({ ...register, name: event.target.value })}
                    required
                  />
                </label>
                <label>Email*
                  <input
                    type="email"
                    autoComplete="email"
                    value={register.email}
                    onChange={(event) => setRegister({ ...register, email: event.target.value })}
                    required
                  />
                </label>
                <label>Password*
                  <span className="password-field">
                    <input
                      type={showPassword ? 'text' : 'password'}
                      autoComplete="new-password"
                      value={register.password}
                      onChange={(event) => setRegister({ ...register, password: event.target.value })}
                      required
                    />
                    <button type="button" className="password-toggle" onClick={() => setShowPassword((visible) => !visible)} aria-label={showPassword ? 'Hide password' : 'Show password'}>{showPassword ? 'Hide' : 'Show'}</button>
                  </span>
                </label>
                <label>Confirm Password*
                  <input
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="new-password"
                    value={register.confirmPassword}
                    onChange={(event) => setRegister({ ...register, confirmPassword: event.target.value })}
                    required
                  />
                </label>
              </>
            ) : (
              <>
                <label>Email*
                  <input type="email" autoComplete="username" value={login.email} onChange={(event) => setLogin({ ...login, email: event.target.value })} required />
                </label>
                <label>Password*
                  <span className="password-field">
                    <input type={showPassword ? 'text' : 'password'} autoComplete="current-password" value={login.password} onChange={(event) => setLogin({ ...login, password: event.target.value })} required />
                    <button type="button" className="password-toggle" onClick={() => setShowPassword((visible) => !visible)} aria-label={showPassword ? 'Hide password' : 'Show password'}>{showPassword ? 'Hide' : 'Show'}</button>
                  </span>
                </label>
              </>
            )}
            {error && <div className="alert error" role="alert">{error}</div>}
            <button className="login-submit" type="submit" disabled={submitting}>
              {submitting
                ? mode === 'register'
                  ? 'Creating account…'
                  : 'Signing in…'
                : mode === 'register'
                  ? 'Create Account'
                  : 'Login'}
            </button>
            <div className="auth-divider"><span>or</span></div>
            <div className="google-signin-slot">
              <div ref={googleButtonRef} />
              {(!GOOGLE_CLIENT_ID || !googleReady) && (
                <button
                  type="button"
                  className="google-fallback-btn"
                  disabled={submitting}
                  onClick={() => {
                    if (!GOOGLE_CLIENT_ID) {
                      setError('Google Sign-In requires VITE_GOOGLE_CLIENT_ID and GOOGLE_CLIENT_ID to be configured.');
                    }
                  }}
                >
                  <svg width="18" height="18" viewBox="0 0 48 48" aria-hidden="true">
                    <path fill="#FFC107" d="M43.611 20.083H42V20H24v8h11.303c-1.649 4.657-6.08 8-11.303 8-6.627 0-12-5.373-12-12s5.373-12 12-12c3.059 0 5.842 1.154 7.961 3.039l5.657-5.657C34.046 6.053 29.268 4 24 4 12.955 4 4 12.955 4 24s8.955 20 20 20 20-8.955 20-20c0-1.341-.138-2.65-.389-3.917z" />
                    <path fill="#FF3D00" d="m6.306 14.691 6.571 4.819C14.655 15.108 18.961 12 24 12c3.059 0 5.842 1.154 7.961 3.039l5.657-5.657C34.046 6.053 29.268 4 24 4 16.318 4 9.656 8.337 6.306 14.691z" />
                    <path fill="#4CAF50" d="M24 44c5.166 0 9.86-1.977 13.409-5.192l-6.19-5.238A11.91 11.91 0 0 1 24 36c-5.202 0-9.619-3.317-11.283-7.946l-6.522 5.025C9.505 39.556 16.227 44 24 44z" />
                    <path fill="#1976D2" d="M43.611 20.083H42V20H24v8h11.303a12.04 12.04 0 0 1-4.087 5.571l.003-.002 6.19 5.238C36.971 39.205 44 34 44 24c0-1.341-.138-2.65-.389-3.917z" />
                  </svg>
                  <span>{mode === 'register' ? 'Sign up with Google' : 'Continue with Google'}</span>
                </button>
              )}
            </div>
            {mode === 'login' && (
              <button type="button" className="forgot-link" onClick={() => setError('Please contact the system administrator to reset your password.')}>↶ &nbsp; Forgot Password?</button>
            )}
          </form>
        </div>
      </section>
    </main>
  );
}

function ModulePage({ title }: { title: string }) {
  return <div className="module-page"><h1>{title}</h1><p>This protected module is ready for the next implementation phase.</p></div>;
}

interface DashboardData {
  users: number;
  roles: number;
  departments: number;
  inventoryItems: number;
}

function Dashboard({ token }: { token: string }) {
  const navigate = useNavigate();
  const [data, setData] = useState<DashboardData | null>(null);
  const [departments, setDepartments] = useState<DepartmentRecord[]>([]);
  const [recentItems, setRecentItems] = useState<CentralInventoryItem[]>([]);
  const [inventorySummary, setInventorySummary] = useState<{ items: number; quantity: number; estimated_value: number } | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    void Promise.all([
      fetch(`${API}/api/admin/dashboard`, { headers: authHeaders(token) }),
      fetch(`${API}/api/departments`, { headers: authHeaders(token) }),
      fetch(`${API}/api/inventory?page=1&pageSize=25&sort=created_at&direction=desc`, { headers: authHeaders(token) }),
    ])
      .then(async ([dashRes, deptRes, invRes]) => {
        if (dashRes.ok) {
          const dashBody: unknown = await dashRes.json();
          if (active) setData(dashBody as DashboardData);
        } else if (dashRes.status !== 403) {
          const dashBody: unknown = await dashRes.json();
          throw new Error(isApiError(dashBody) ? dashBody.error : 'Unable to load dashboard');
        }
        if (!active) return;

        if (deptRes.ok) {
          const deptBody: unknown = await deptRes.json();
          if (active) setDepartments(jsonArray(deptBody).map((row) => row as DepartmentRecord));
        }
        if (invRes.ok) {
          const invBody: unknown = await invRes.json();
          if (active && typeof invBody === 'object' && invBody !== null) {
            const payload = invBody as { items?: unknown[]; summary?: { items: number; quantity: number; estimated_value: number } };
            setRecentItems(jsonArray(payload.items).map((row) => row as CentralInventoryItem));
            setInventorySummary(payload.summary ?? null);
          }
        }
      })
      .catch((failure: unknown) => {
        if (active) setError(failure instanceof Error ? failure.message : 'Unable to load dashboard');
      });
    return () => { active = false; };
  }, [token]);

  const categoryGroups = groupItemsByCategory(recentItems);
  const inStockCount = recentItems.filter((item) => Number(item.quantity ?? 0) > 0).length;
  const outOfStockCount = recentItems.filter((item) => Number(item.quantity ?? 0) <= 0).length;

  return (
    <section className="dashboard-page">
      <div className="welcome-banner">
        <div className="welcome-icon">⌂</div>
        <div>
          <span>WELCOME BACK</span>
          <h1>GEUC INVENTORY ADMINISTRATOR</h1>
          <p>Gerji Emmanuel United Church · All Modules Overview</p>
        </div>
        <div className="welcome-actions">
          <button type="button" onClick={() => navigate('/')}>Central Inventory</button>
          <button type="button" onClick={() => navigate('/departments')}>Departments</button>
          <button type="button" onClick={() => navigate('/reports')}>Reports</button>
        </div>
      </div>
      {error && <div className="alert error" role="alert">{error}</div>}
      <div className="department-profile-strip">
        <div className="department-profile-item"><span>Users</span><strong>{data?.users ?? '—'}</strong></div>
        <div className="department-profile-item"><span>Roles</span><strong>{data?.roles ?? '—'}</strong></div>
        <div className="department-profile-item"><span>Departments</span><strong>{data?.departments ?? departments.length}</strong></div>
        <div className="department-profile-item"><span>Inventory Items</span><strong>{data?.inventoryItems ?? inventorySummary?.items ?? '—'}</strong></div>
        <div className="department-profile-item"><span>In Stock (Recent)</span><strong className="stock-ok">{inStockCount}</strong></div>
        <div className="department-profile-item"><span>Out of Stock (Recent)</span><strong className="stock-out">{outOfStockCount}</strong></div>
      </div>
      <div className="dashboard-panels">
        <article className="dashboard-panel">
          <div className="panel-heading">
            <h2>Departments Module</h2>
            <button type="button" onClick={() => navigate('/departments')}>View All</button>
          </div>
          {departments.length === 0 ? (
            <div className="panel-empty">No departments configured yet.</div>
          ) : (
            <div className="dashboard-list">
              {departments.map((dept) => (
                <button key={dept.id} type="button" className="dashboard-list-row" onClick={() => navigate(`/departments/${dept.id}`)}>
                  <div>
                    <strong>{dept.name.toUpperCase()}</strong>
                    <small>Code {dept.code} · {dept.description || 'Department inventory'}</small>
                  </div>
                  <span className={`status-pill ${dept.active ? 'is-active' : 'is-archived'}`}>{dept.active ? 'Permitted' : 'Archived'}</span>
                </button>
              ))}
            </div>
          )}
        </article>

        <article className="dashboard-panel">
          <div className="panel-heading">
            <h2>Inventory by Category</h2>
            <button type="button" onClick={() => navigate('/')}>View All</button>
          </div>
          {categoryGroups.length === 0 ? (
            <div className="panel-empty">Inventory categories will appear here.</div>
          ) : (
            <div className="dashboard-list">
              {categoryGroups.slice(0, 6).map((group) => {
                const ok = group.items.filter((i) => Number(i.quantity ?? 0) > 0).length;
                const out = group.items.length - ok;
                return (
                  <button key={group.key} type="button" className="dashboard-list-row" onClick={() => navigate('/')}>
                    <div className="dashboard-cat-row">
                      <img className="dashboard-cat-thumb" src={getCategoryImage(group.label)} alt={group.label} />
                      <div>
                        <strong>{group.label}</strong>
                        <small>{group.items.length} items · {ok} in stock · {out} out of stock</small>
                      </div>
                    </div>
                    <span className="dashboard-row-arrow">→</span>
                  </button>
                );
              })}
            </div>
          )}
        </article>
      </div>

      <article className="dashboard-panel dashboard-panel-wide">
        <div className="panel-heading">
          <h2>Recent Inventory &amp; Responsible Contacts</h2>
          <button type="button" onClick={() => navigate('/')}>Open Inventory</button>
        </div>
        {recentItems.length === 0 ? (
          <div className="panel-empty">No recent inventory activity.</div>
        ) : (
          <div className="category-table-wrap">
            <table>
              <thead><tr><th>Item</th><th>Department</th><th>Category</th><th>Responsible Person</th><th>Location / Contact</th><th>Stock</th></tr></thead>
              <tbody>
                {recentItems.slice(0, 6).map((item) => {
                  const qty = Number(item.quantity ?? 0);
                  return (
                    <tr key={item.id}>
                      <td><strong>{item.name}</strong></td>
                      <td>{item.department_name ?? '—'}</td>
                      <td>{item.category}</td>
                      <td>{item.responsible_person || '—'}</td>
                      <td>{item.physical_location || item.giver || '—'}</td>
                      <td><span className={`stock-pill ${qty > 0 ? 'in-stock' : 'out-of-stock'}`}>{qty > 0 ? 'In stock' : 'Out of stock'}</span></td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </article>
    </section>
  );
}

interface AdminUser {
  id: string;
  email: string;
  name: string;
  status: string;
  roles: string[];
  permissions?: string[];
}

function PowerToggleIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M12 2v10" />
      <path d="M18.4 6.6a9 9 0 1 1-12.77.04" />
    </svg>
  );
}

function UsersPage({ token }: { token: string }) {
  const [users, setUsers] = useState<AdminUser[]>([]);
  const [roles, setRoles] = useState<RoleRecord[]>([]);
  const [error, setError] = useState('');
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [form, setForm] = useState({ name: '', email: '', password: '', roleSelect: 'SUPER_ADMIN', customRole: '' });

  async function load(): Promise<void> {
    const [usersRes, rolesRes] = await Promise.all([
      fetch(`${API}/api/admin/users`, { headers: authHeaders(token) }),
      fetch(`${API}/api/admin/roles`, { headers: authHeaders(token) }),
    ]);
    const usersBody: unknown = await usersRes.json();
    if (!usersRes.ok) throw new Error(isApiError(usersBody) ? usersBody.error : 'Unable to load users');
    setUsers(jsonArray(usersBody).map((row) => row as AdminUser));
    if (rolesRes.ok) {
      const rolesBody: unknown = await rolesRes.json();
      setRoles(jsonArray(rolesBody).map((row) => row as RoleRecord));
    }
  }
  useEffect(() => { void load().catch((failure: unknown) => setError(failure instanceof Error ? failure.message : 'Unable to load users')); }, [token]);

  async function createUser(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    setError('');
    const chosenRole = (form.roleSelect === '__custom__' ? form.customRole : form.roleSelect).trim();
    const response = await fetch(`${API}/api/admin/users`, {
      method: 'POST',
      headers: authHeaders(token),
      body: JSON.stringify({
        name: form.name,
        email: form.email,
        password: form.password,
        roles: chosenRole ? [chosenRole] : ['SUPER_ADMIN'],
      }),
    });
    const body: unknown = await response.json();
    if (!response.ok) {
      setError(isApiError(body) ? body.error : 'Unable to create user');
      return;
    }
    setForm({ name: '', email: '', password: '', roleSelect: 'SUPER_ADMIN', customRole: '' });
    setDrawerOpen(false);
    await load();
  }

  async function setStatus(id: string, status: 'ACTIVE' | 'INACTIVE'): Promise<void> {
    await fetch(`${API}/api/admin/users/${id}/status`, { method: 'PATCH', headers: authHeaders(token), body: JSON.stringify({ status }) });
    await load();
  }

  return (
    <section>
      <div className="page-heading">
        <div>
          <h1 className="department-title-caps">USERS</h1>
          <p>Create and manage system access</p>
        </div>
        <button type="button" className="primary" onClick={() => { setError(''); setDrawerOpen(true); }}>+ Create user</button>
      </div>
      {error && <div className="alert error" role="alert">{error}</div>}
      <div className="table-card">
        <table>
          <thead><tr><th>Name</th><th>Email</th><th>Roles</th><th>Status</th><th>Action</th></tr></thead>
          <tbody>
            {users.map((user) => {
              const isActive = user.status === 'ACTIVE';
              return (
                <tr key={user.id}>
                  <td><strong>{user.name}</strong></td>
                  <td>{user.email}</td>
                  <td>{user.roles.join(', ') || '—'}</td>
                  <td><span className={`status-pill ${isActive ? 'is-active' : 'is-archived'}`}>{user.status}</span></td>
                  <td>
                    <button
                      type="button"
                      className={`icon-action-button${isActive ? ' is-danger' : ''}`}
                      onClick={() => void setStatus(user.id, isActive ? 'INACTIVE' : 'ACTIVE')}
                      aria-label={isActive ? `Deactivate ${user.name}` : `Activate ${user.name}`}
                      title={isActive ? 'Deactivate' : 'Activate'}
                    >
                      <PowerToggleIcon />
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      {drawerOpen && (
        <>
          <div className="drawer-backdrop" onClick={() => setDrawerOpen(false)} />
          <aside className="inventory-drawer" aria-label="Create user">
            <div className="drawer-heading">
              <h2>Create user</h2>
              <button type="button" onClick={() => setDrawerOpen(false)} aria-label="Close drawer">×</button>
            </div>
            <form className="drawer-form" onSubmit={(event) => void createUser(event)}>
              <label>Full name<input required minLength={2} placeholder="Full name" value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} /></label>
              <label>Email<input required type="email" placeholder="Email" value={form.email} onChange={(event) => setForm({ ...form, email: event.target.value })} /></label>
              <label>Temporary password<input required minLength={12} type="password" placeholder="12+ characters" value={form.password} onChange={(event) => setForm({ ...form, password: event.target.value })} /></label>
              <label>
                Role
                <select value={form.roleSelect} onChange={(event) => setForm({ ...form, roleSelect: event.target.value })}>
                  {roles.map((role) => (
                    <option key={role.id} value={role.code}>{role.name} ({role.code})</option>
                  ))}
                  {!roles.some((r) => r.code === 'SUPER_ADMIN') && <option value="SUPER_ADMIN">Super Admin (SUPER_ADMIN)</option>}
                  <option value="__custom__">+ Create new role...</option>
                </select>
              </label>
              {form.roleSelect === '__custom__' && (
                <label>
                  New role name
                  <input required placeholder="e.g. Department Head" value={form.customRole} onChange={(event) => setForm({ ...form, customRole: event.target.value })} />
                </label>
              )}
              <button type="submit">Create user</button>
            </form>
          </aside>
        </>
      )}
    </section>
  );
}

interface RoleRecord { id: string; code: string; name: string; permissions: string[] }
interface PermissionRecord { id: string; code: string }

function RolesPage({ token }: { token: string }) {
  const [roles, setRoles] = useState<RoleRecord[]>([]);
  const [users, setUsers] = useState<AdminUser[]>([]);
  const [permissions, setPermissions] = useState<PermissionRecord[]>([]);
  const [savingUserId, setSavingUserId] = useState<string | null>(null);
  const [error, setError] = useState('');

  async function loadAll(): Promise<void> {
    const [rolesRes, usersRes, permsRes] = await Promise.all([
      fetch(`${API}/api/admin/roles`, { headers: authHeaders(token) }),
      fetch(`${API}/api/admin/users`, { headers: authHeaders(token) }),
      fetch(`${API}/api/admin/permissions`, { headers: authHeaders(token) }),
    ]);
    const rolesBody: unknown = await rolesRes.json();
    if (!rolesRes.ok) throw new Error(isApiError(rolesBody) ? rolesBody.error : 'Unable to load roles');
    setRoles(jsonArray(rolesBody).map((row) => row as RoleRecord));

    if (usersRes.ok) {
      const usersBody: unknown = await usersRes.json();
      setUsers(jsonArray(usersBody).map((row) => row as AdminUser));
    }
    if (permsRes.ok) {
      const permsBody: unknown = await permsRes.json();
      setPermissions(jsonArray(permsBody).map((row) => row as PermissionRecord));
    }
  }

  useEffect(() => {
    void loadAll().catch((failure: unknown) => setError(failure instanceof Error ? failure.message : 'Unable to load roles'));
  }, [token]);

  async function toggleUserPermission(user: AdminUser, permCode: string): Promise<void> {
    setError('');
    setSavingUserId(user.id);
    const current = new Set(user.permissions ?? []);
    if (current.has(permCode)) {
      current.delete(permCode);
    } else {
      current.add(permCode);
    }
    const nextPermissions = Array.from(current);
    setUsers((prev) => prev.map((u) => (u.id === user.id ? { ...u, permissions: nextPermissions } : u)));
    try {
      const response = await fetch(`${API}/api/admin/users/${user.id}/permissions`, {
        method: 'PUT',
        headers: authHeaders(token),
        body: JSON.stringify({ permissions: nextPermissions }),
      });
      const body: unknown = await response.json();
      if (!response.ok) throw new Error(isApiError(body) ? body.error : 'Unable to update user permissions');
    } catch (failure: unknown) {
      setError(failure instanceof Error ? failure.message : 'Unable to update user permissions');
      await loadAll();
    } finally {
      setSavingUserId(null);
    }
  }

  return (
    <section>
      <div className="page-heading">
        <div>
          <h1 className="department-title-caps">ROLES AND PERMISSIONS</h1>
          <p>Manage roles and mark or unmark permissions per user</p>
        </div>
      </div>
      {error && <div className="alert error" role="alert">{error}</div>}

      <div className="table-card" style={{ marginBottom: 20 }}>
        <table>
          <thead><tr><th>Role</th><th>Code</th><th>Default Permissions</th></tr></thead>
          <tbody>
            {roles.map((role) => (
              <tr key={role.id}>
                <td><strong>{role.name}</strong></td>
                <td>{role.code}</td>
                <td>{role.permissions.join(', ') || '—'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="user-permissions-section">
        <h2 className="section-subtitle">User Permissions (Mark / Unmark)</h2>
        <div className="user-permissions-grid">
          {users.map((user) => {
            const granted = new Set(user.permissions ?? []);
            return (
              <article key={user.id} className="user-permission-card">
                <header className="user-permission-header">
                  <div>
                    <h3>{user.name}</h3>
                    <small>{user.email} · Roles: {user.roles.join(', ') || 'None'}</small>
                  </div>
                  <span className={`status-pill ${user.status === 'ACTIVE' ? 'is-active' : 'is-archived'}`}>
                    {savingUserId === user.id ? 'Saving…' : user.status}
                  </span>
                </header>
                <div className="permission-checklist">
                  {permissions.map((perm) => {
                    const checked = granted.has(perm.code);
                    return (
                      <label key={perm.id} className={`permission-check-item${checked ? ' is-checked' : ''}`}>
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => void toggleUserPermission(user, perm.code)}
                        />
                        <span>{perm.code}</span>
                      </label>
                    );
                  })}
                </div>
              </article>
            );
          })}
        </div>
      </div>
    </section>
  );
}

function EditIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M12 20h9" />
      <path d="M16.5 3.5a2.12 2.12 0 1 1 3 3L7 19l-4 1 1-4Z" />
    </svg>
  );
}

function ArchiveIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <rect x="3" y="4" width="18" height="4" rx="1" />
      <path d="M5 8v11a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8" />
      <path d="M10 12h4" />
    </svg>
  );
}

interface DepartmentRecord { id: string; code: string; name: string; description: string | null; active: boolean; archived_at: string | null }
function DepartmentsPage({ token, onChanged }: { token: string; onChanged: () => Promise<void> }) {
  const [departments, setDepartments] = useState<DepartmentRecord[]>([]);
  const [error, setError] = useState('');
  const [form, setForm] = useState({ code: '', name: '', description: '' });
  const [editingId, setEditingId] = useState<string | null>(null);
  const [drawerOpen, setDrawerOpen] = useState(false);

  async function load(): Promise<void> {
    const response = await fetch(`${API}/api/departments`, { headers: authHeaders(token) });
    const body: unknown = await response.json();
    if (!response.ok) throw new Error(isApiError(body) ? body.error : 'Unable to load departments');
    setDepartments(jsonArray(body).map((row) => row as DepartmentRecord));
  }
  useEffect(() => { void load().catch((failure: unknown) => setError(failure instanceof Error ? failure.message : 'Unable to load departments')); }, [token]);

  function openCreate(): void {
    setError('');
    setEditingId(null);
    setForm({ code: '', name: '', description: '' });
    setDrawerOpen(true);
  }

  async function createDepartment(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    setError('');
    const method = editingId ? 'PATCH' : 'POST';
    const url = editingId ? `${API}/api/departments/${editingId}` : `${API}/api/departments`;
    const response = await fetch(url, { method, headers: authHeaders(token), body: JSON.stringify(form) });
    const body: unknown = await response.json();
    if (!response.ok) { setError(isApiError(body) ? body.error : 'Unable to create department'); return; }
    setForm({ code: '', name: '', description: '' });
    setEditingId(null);
    setDrawerOpen(false);
    await load();
    await onChanged();
  }

  async function editDepartment(department: DepartmentRecord): Promise<void> {
    setError('');
    setEditingId(department.id);
    setForm({ code: department.code, name: department.name, description: department.description ?? '' });
    setDrawerOpen(true);
  }

  async function archiveDepartment(department: DepartmentRecord): Promise<void> {
    let response = await fetch(`${API}/api/departments/${department.id}`, {
      method: 'DELETE',
      headers: authHeaders(token),
      body: JSON.stringify({ reason: 'Archived from department management' }),
    });
    let body: unknown = await response.json();
    if (response.status === 409) {
      const reassignmentId = window.prompt('This department has inventory or transactions. Enter the target department ID to reassign inventory, or cancel.');
      if (!reassignmentId) {
        setError(isApiError(body) ? body.error : 'Department archive cancelled');
        return;
      }
      response = await fetch(`${API}/api/departments/${department.id}`, {
        method: 'DELETE',
        headers: authHeaders(token),
        body: JSON.stringify({ reassignment_department_id: reassignmentId, reason: 'Archived after inventory reassignment' }),
      });
      body = await response.json();
    }
    if (!response.ok) {
      setError(isApiError(body) ? body.error : 'Department could not be archived');
      return;
    }
    await load();
    await onChanged();
  }

  return (
    <section>
      <div className="page-heading">
        <div>
          <h1>Departments</h1>
          <p>Church organizational units</p>
        </div>
        <button type="button" className="primary" onClick={openCreate}>+ Create department</button>
      </div>
      {error && <div className="alert error" role="alert">{error}</div>}
      <div className="table-card">
        <table>
          <thead><tr><th>Code</th><th>Name</th><th>Description</th><th>Status</th><th>Actions</th></tr></thead>
          <tbody>
            {departments.map((department) => (
              <tr key={department.id}>
                <td>{department.code}</td>
                <td><strong>{department.name}</strong></td>
                <td>{department.description ?? '—'}</td>
                <td><span className={`status-pill ${department.active ? 'is-active' : 'is-archived'}`}>{department.active ? 'Active' : 'Archived'}</span></td>
                <td>
                  <div className="icon-actions">
                    <button type="button" className="icon-action-button" onClick={() => void editDepartment(department)} aria-label={`Edit ${department.name}`} title="Edit">
                      <EditIcon />
                    </button>
                    <button type="button" className="icon-action-button is-danger" onClick={() => void archiveDepartment(department)} aria-label={`Archive ${department.name}`} title="Archive">
                      <ArchiveIcon />
                    </button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {drawerOpen && (
        <>
          <div className="drawer-backdrop" onClick={() => setDrawerOpen(false)} />
          <aside className="inventory-drawer" aria-label={editingId ? 'Edit department' : 'Create department'}>
            <div className="drawer-heading">
              <h2>{editingId ? 'Edit department' : 'Create department'}</h2>
              <button type="button" onClick={() => setDrawerOpen(false)} aria-label="Close drawer">×</button>
            </div>
            <form className="drawer-form" onSubmit={(event) => void createDepartment(event)}>
              <label>Code<input required placeholder="Code" value={form.code} onChange={(event) => setForm({ ...form, code: event.target.value })} /></label>
              <label>Department name<input required placeholder="Department name" value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} /></label>
              <label>Description<textarea placeholder="Description" value={form.description} onChange={(event) => setForm({ ...form, description: event.target.value })} /></label>
              <button type="submit">{editingId ? 'Save department' : 'Create department'}</button>
            </form>
          </aside>
        </>
      )}
    </section>
  );
}

interface CentralInventoryItem extends InventoryItem {
  department_name: string | null;
  department_code: string | null;
}

const emptyInventoryForm: InventoryFormState = {
  name: '', department_id: '', category: '', subcategory: '', tracking_type: 'QUANTITY_STOCK',
  quantity: '', quantity_unit: '', condition: '', physical_location: '', responsible_person: '',
  description: '', barcode: '', serial_number: '', current_inventory_code: '', current_value: '',
  purchase_cost: '', acquisition_type: '', acquisition_date: '', giver: '', years_in_service: '',
};

interface InventoryFormState {
  name: string;
  department_id: string;
  category: string;
  subcategory: string;
  tracking_type: 'QUANTITY_STOCK' | 'INDIVIDUAL_ASSET';
  quantity: string;
  quantity_unit: string;
  condition: string;
  physical_location: string;
  responsible_person: string;
  description: string;
  barcode: string;
  serial_number: string;
  current_inventory_code: string;
  current_value: string;
  purchase_cost: string;
  acquisition_type: string;
  acquisition_date: string;
  giver: string;
  years_in_service: string;
}

function InventoryDrawer({
  drawer, selected, departments, form, setForm, onClose, onSave, onArchive,
}: {
  drawer: 'add' | 'view' | 'edit';
  selected: CentralInventoryItem | null;
  departments: DepartmentRecord[];
  form: InventoryFormState;
  setForm: (form: InventoryFormState) => void;
  onClose: () => void;
  onSave: (event: FormEvent<HTMLFormElement>) => void;
  onArchive?: () => void;
}) {
  if (drawer === 'view' && selected) {
    return (
      <>
        <div className="drawer-backdrop" onClick={onClose} />
        <aside className="inventory-drawer"><div className="drawer-heading"><h2>{selected.name}</h2><button type="button" onClick={onClose} aria-label="Close drawer">×</button></div><dl>
          <dt>Department</dt><dd>{selected.department_name ?? '—'}</dd><dt>Category</dt><dd>{selected.category}</dd><dt>Type</dt><dd>{selected.tracking_type}</dd><dt>Condition</dt><dd>{selected.condition || '—'}</dd><dt>Location</dt><dd>{selected.physical_location || '—'}</dd><dt>Responsible</dt><dd>{selected.responsible_person || '—'}</dd><dt>Description</dt><dd>{selected.description || '—'}</dd>
        </dl>{onArchive && <button type="button" onClick={onArchive}>Archive item</button>}</aside>
      </>
    );
  }
  return (
    <>
      <div className="drawer-backdrop" onClick={onClose} />
      <aside className="inventory-drawer">
        <div className="drawer-heading"><h2>{drawer === 'add' ? 'Add inventory item' : 'Edit inventory item'}</h2><button type="button" onClick={onClose} aria-label="Close drawer">×</button></div>
        <form className="drawer-form" onSubmit={onSave}>
          <label>Item name<input required value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} /></label>
          <label>Department<select required value={form.department_id} onChange={(event) => setForm({ ...form, department_id: event.target.value })}><option value="">Select department</option>{departments.map((department) => <option key={department.id} value={department.id}>{department.name}</option>)}</select></label>
          <label>Category<input required value={form.category} onChange={(event) => setForm({ ...form, category: event.target.value })} /></label>
          <label>Subcategory<input value={form.subcategory} onChange={(event) => setForm({ ...form, subcategory: event.target.value })} /></label>
          <label>Type<select value={form.tracking_type} onChange={(event) => setForm({ ...form, tracking_type: event.target.value as InventoryFormState['tracking_type'] })}><option value="QUANTITY_STOCK">Quantity stock</option><option value="INDIVIDUAL_ASSET">Individual asset</option></select></label>
          <label>Quantity<input type="number" value={form.quantity} onChange={(event) => setForm({ ...form, quantity: event.target.value })} /></label>
          <label>Unit<input value={form.quantity_unit} onChange={(event) => setForm({ ...form, quantity_unit: event.target.value })} /></label>
          <label>Condition<input value={form.condition} onChange={(event) => setForm({ ...form, condition: event.target.value })} /></label>
          <label>Location<input value={form.physical_location} onChange={(event) => setForm({ ...form, physical_location: event.target.value })} /></label>
          <label>Responsible<input value={form.responsible_person} onChange={(event) => setForm({ ...form, responsible_person: event.target.value })} /></label>
          <label>Item code<input value={form.current_inventory_code} onChange={(event) => setForm({ ...form, current_inventory_code: event.target.value })} /></label>
          <label>Acquisition type<select value={form.acquisition_type} onChange={(event) => setForm({ ...form, acquisition_type: event.target.value })}><option value="">Select type</option><option value="purchase">Purchase</option><option value="donation">Donation</option><option value="gift">Gift</option></select></label>
          <label>Acquisition date<input type="date" value={form.acquisition_date} onChange={(event) => setForm({ ...form, acquisition_date: event.target.value })} /></label>
          <label>Purchase cost (ETB)<input type="number" value={form.purchase_cost} onChange={(event) => setForm({ ...form, purchase_cost: event.target.value })} /></label>
          <label>Giver/donor<input value={form.giver} onChange={(event) => setForm({ ...form, giver: event.target.value })} /></label>
          <label>Value (ETB)<input type="number" value={form.current_value} onChange={(event) => setForm({ ...form, current_value: event.target.value })} /></label>
          <label>Years in service<input type="number" step="0.1" value={form.years_in_service} onChange={(event) => setForm({ ...form, years_in_service: event.target.value })} /></label>
          <label>Description<textarea value={form.description} onChange={(event) => setForm({ ...form, description: event.target.value })} /></label>
          <label>Barcode<input value={form.barcode} onChange={(event) => setForm({ ...form, barcode: event.target.value })} /></label>
          <label>Serial number<input value={form.serial_number} onChange={(event) => setForm({ ...form, serial_number: event.target.value })} /></label>
          <button type="submit">Save item</button>
        </form>
      </aside>
    </>
  );
}

function InventoryPage({ token, onUnauthorized }: { token: string; onUnauthorized: () => void }) {
  const [items, setItems] = useState<CentralInventoryItem[]>([]);
  const [departments, setDepartments] = useState<DepartmentRecord[]>([]);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [departmentFilter, setDepartmentFilter] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('');
  const [conditionFilter, setConditionFilter] = useState('');
  const [itemTypeFilter, setItemTypeFilter] = useState('');
  const [sort, setSort] = useState('created_at');
  const [direction, setDirection] = useState<'asc' | 'desc'>('desc');
  const [page, setPage] = useState(1);
  const [pages, setPages] = useState(1);
  const [summary, setSummary] = useState<{ items: number; quantity: number; estimated_value: number; departments: number; damaged: number; maintenance: number } | null>(null);
  const [drawer, setDrawer] = useState<'add' | 'view' | 'edit' | null>(null);
  const [selected, setSelected] = useState<CentralInventoryItem | null>(null);
  const [form, setForm] = useState<InventoryFormState>(emptyInventoryForm);
  const [excelRows, setExcelRows] = useState<Record<string, unknown>[]>([]);
  const [excelCount, setExcelCount] = useState<number | null>(null);

  async function loadInventory(): Promise<void> {
    setError('');
    const params = new URLSearchParams({ page: String(page), pageSize: '25', sort, direction });
    if (search) params.set('search', search);
    if (departmentFilter) params.set('department', departmentFilter);
    if (categoryFilter) params.set('category', categoryFilter);
    if (conditionFilter) params.set('condition', conditionFilter);
    if (itemTypeFilter) params.set('itemType', itemTypeFilter);
    try {
      const response = await fetch(`${API}/api/inventory?${params}`, { headers: authHeaders(token) });
      if (response.status === 401) { onUnauthorized(); return; }
      const body: unknown = await response.json();
      if (!response.ok) throw new Error(isApiError(body) ? body.error : 'Unable to load inventory');
      if (typeof body !== 'object' || body === null) return;
      const payload = body as { items?: unknown[]; pages?: number; summary?: { items: number; quantity: number; estimated_value: number; departments: number; damaged: number; maintenance: number } };
      setItems(jsonArray(payload.items).map((row) => row as CentralInventoryItem));
      setPages(payload.pages ?? 1);
      setSummary(payload.summary ?? null);
    } catch (loadError: unknown) {
      setError(loadError instanceof Error ? loadError.message : 'Unable to load inventory');
    }
  }

  async function loadDepartments(): Promise<void> {
    const response = await fetch(`${API}/api/departments`, { headers: authHeaders(token) });
    const body: unknown = await response.json();
    if (response.ok) setDepartments(jsonArray(body).map((row) => row as DepartmentRecord));
  }

  useEffect(() => { void loadInventory(); }, [token, page, sort, direction, departmentFilter, categoryFilter, conditionFilter, itemTypeFilter]);
  useEffect(() => { void loadDepartments(); }, [token]);

  function openAdd(): void {
    setSelected(null);
    setForm(emptyInventoryForm);
    setDrawer('add');
  }
  function openView(item: CentralInventoryItem): void {
    setSelected(item);
    setDrawer('view');
  }
  function openEdit(item: CentralInventoryItem): void {
    setSelected(item);
    setForm({
      name: item.name, department_id: item.department_id ?? '', category: item.category,
      subcategory: item.subcategory ?? '', tracking_type: item.tracking_type,
      quantity: item.quantity?.toString() ?? '', quantity_unit: item.quantity_unit ?? '',
      condition: item.condition ?? '', physical_location: item.physical_location ?? '',
      responsible_person: item.responsible_person ?? '', description: item.description ?? '',
      barcode: item.barcode ?? '', serial_number: item.serial_number ?? '',
      current_value: item.current_value?.toString() ?? '',
      current_inventory_code: item.current_inventory_code ?? '', purchase_cost: item.purchase_cost?.toString() ?? '',
      acquisition_type: item.acquisition_type ?? '', acquisition_date: item.acquisition_date ?? '', giver: item.giver ?? '',
      years_in_service: item.years_in_service?.toString() ?? '',
    });
    setDrawer('edit');
  }

  async function saveItem(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    if (!form.department_id) { setError('Select a department'); return; }
    const payload = {
      name: form.name, department_id: form.department_id, category: form.category,
      subcategory: form.subcategory || null, tracking_type: form.tracking_type,
      quantity: form.quantity ? Number(form.quantity) : null, quantity_unit: form.quantity_unit || null,
      condition: form.condition || null, physical_location: form.physical_location || null,
      responsible_person: form.responsible_person || null, description: form.description || null,
      barcode: form.barcode || null, serial_number: form.serial_number || null,
      current_value: form.current_value ? Number(form.current_value) : null,
      current_inventory_code: form.current_inventory_code || null, purchase_cost: form.purchase_cost ? Number(form.purchase_cost) : null,
      acquisition_type: form.acquisition_type || null, acquisition_date: form.acquisition_date || null,
      giver: form.giver || null, years_in_service: form.years_in_service ? Number(form.years_in_service) : null,
    };
    const editing = drawer === 'edit' && selected;
    const response = await fetch(editing ? `${API}/api/inventory/${selected.id}` : `${API}/api/inventory`, {
      method: editing ? 'PATCH' : 'POST', headers: authHeaders(token), body: JSON.stringify(payload),
    });
    const body: unknown = await response.json();
    if (!response.ok) { setError(isApiError(body) ? body.error : 'Unable to save inventory item'); return; }
    setDrawer(null);
    await loadInventory();
  }

  async function previewExcel(): Promise<void> {
    setError('');
    const response = await fetch(`${API}/api/inventory/excel-preview`, { headers: authHeaders(token) });
    const body: unknown = await response.json();
    if (!response.ok) { setError(isApiError(body) ? body.error : 'Unable to read workbook'); return; }
    if (typeof body !== 'object' || body === null) return;
    setExcelRows('preview' in body && Array.isArray(body.preview) ? body.preview as Record<string, unknown>[] : []);
    setExcelCount('rowCount' in body && typeof body.rowCount === 'number' ? body.rowCount : 0);
  }

  async function archiveItem(item: CentralInventoryItem): Promise<void> {
    if (!window.confirm(`Archive "${item.name}"? Linked records will be retained.`)) return;
    const response = await fetch(`${API}/api/inventory/${item.id}`, {
      method: 'DELETE', headers: authHeaders(token), body: JSON.stringify({ reason: 'Archived from central inventory' }),
    });
    const body: unknown = await response.json();
    if (!response.ok) { setError(isApiError(body) ? body.error : 'Unable to archive item'); return; }
    setDrawer(null);
    await loadInventory();
  }

  const soundAndMusic = departments.find((department) => /sound.*music/i.test(department.name));
  const [expandedCategories, setExpandedCategories] = useState<Record<string, boolean>>({});
  const groupedCategories = groupItemsByCategory(items);
  const inStockTotal = items.filter((item) => Number(item.quantity ?? 0) > 0).length;
  const outOfStockTotal = items.filter((item) => Number(item.quantity ?? 0) <= 0).length;

  function toggleCategory(key: string): void {
    setExpandedCategories((prev) => ({ ...prev, [key]: !prev[key] }));
  }

  return (
    <section className="central-inventory">
      <div className="page-heading">
        <div>
          <h1 className="department-title-caps">CENTRAL INVENTORY</h1>
          <p>Inventory across all departments</p>
        </div>
        <button type="button" className="primary" onClick={openAdd}>+ Add Item</button>
      </div>
      {error && <div className="alert error" role="alert">{error}</div>}
      <div className="department-profile-strip">
        <div className="department-profile-item"><span>Total Items</span><strong>{summary?.items ?? '—'}</strong></div>
        <div className="department-profile-item"><span>In Stock</span><strong className="stock-ok">{inStockTotal}</strong></div>
        <div className="department-profile-item"><span>Out of Stock</span><strong className="stock-out">{outOfStockTotal}</strong></div>
        <div className="department-profile-item"><span>Total Quantities</span><strong>{summary?.quantity ?? '—'}</strong></div>
        <div className="department-profile-item"><span>Departments</span><strong>{summary?.departments ?? '—'}</strong></div>
        <div className="department-profile-item"><span>Estimated Value (ETB)</span><strong>{summary?.estimated_value ?? '—'}</strong></div>
      </div>
      <div className="central-toolbar">
        <input aria-label="Search inventory" placeholder="Search inventory" value={search} onChange={(event) => setSearch(event.target.value)} onKeyDown={(event) => { if (event.key === 'Enter') { setPage(1); void loadInventory(); } }} />
        <select aria-label="Department filter" value={departmentFilter} onChange={(event) => { setDepartmentFilter(event.target.value); setPage(1); }}><option value="">All departments</option>{departments.map((department) => <option key={department.id} value={department.id}>{department.name}</option>)}</select>
        <input aria-label="Category filter" placeholder="Category" value={categoryFilter} onChange={(event) => setCategoryFilter(event.target.value)} />
        <input aria-label="Condition filter" placeholder="Condition" value={conditionFilter} onChange={(event) => setConditionFilter(event.target.value)} />
        <select aria-label="Item type filter" value={itemTypeFilter} onChange={(event) => { setItemTypeFilter(event.target.value); setPage(1); }}><option value="">All item types</option><option value="INDIVIDUAL_ASSET">Individual</option><option value="QUANTITY_STOCK">Bulk quantity</option></select>
        <select aria-label="Sort" value={sort} onChange={(event) => setSort(event.target.value)}><option value="created_at">Newest</option><option value="name">Name</option><option value="department">Department</option><option value="category">Category</option><option value="condition">Condition</option></select>
        <button type="button" onClick={() => setDirection((value) => value === 'asc' ? 'desc' : 'asc')}>{direction === 'asc' ? '↑' : '↓'}</button>
        {departmentFilter === soundAndMusic?.id && <button type="button" className="secondary-button" onClick={() => void previewExcel()}>Preview workbook</button>}
      </div>
      {excelCount !== null && <div className="excel-preview"><strong>Sound &amp; Music workbook: {excelCount} populated records</strong><p>Preview only; rows are not imported automatically.</p><div className="preview-list">{excelRows.slice(0, 10).map((row, index) => <span key={index}>{String(row['Item Name'] ?? row.name ?? 'Unnamed record')}</span>)}</div></div>}
      {groupedCategories.length === 0 ? (
        <div className="table-card"><p className="empty-state">No inventory records returned.</p></div>
      ) : (
        <div className="category-ref-grid">
          {groupedCategories.map((group, index) => {
            const isOpen = Boolean(expandedCategories[group.key]);
            const inStock = group.items.filter((item) => Number(item.quantity ?? 0) > 0).length;
            const outOfStock = group.items.filter((item) => Number(item.quantity ?? 0) <= 0).length;
            const isFeatured = index % 3 === 0;
            const leadResponsible = group.items.find((i) => i.responsible_person)?.responsible_person || 'Unassigned';
            return (
              <div key={group.key} className={`category-ref-block${isOpen ? ' is-open' : ''}`}>
                <button
                  type="button"
                  className={`category-ref-card ${isFeatured ? 'is-featured' : 'is-light'}`}
                  onClick={() => toggleCategory(group.key)}
                  aria-expanded={isOpen}
                >
                  <div className="category-ref-copy">
                    <div className="category-ref-titles">
                      <h3>{group.label}</h3>
                      <p>{group.items.length} {group.items.length === 1 ? 'item' : 'items'} · {inStock} in stock · {outOfStock} out of stock</p>
                      <small>Responsible: {leadResponsible}</small>
                    </div>
                    <div className="category-ref-cta">
                      <span className="category-cta-circle" aria-hidden="true">{isOpen ? '⌃' : '↗'}</span>
                      <span>{isOpen ? 'HIDE ITEMS' : 'VIEW ITEMS'}</span>
                      <span className="category-chevron" aria-hidden="true">{isOpen ? '▲' : '▼'}</span>
                    </div>
                  </div>
                  <img className="category-ref-image" src={getCategoryImage(group.label)} alt={group.label} />
                </button>

                {isOpen && (
                  <div className="category-dropdown-panel">
                    <table>
                      <thead><tr><th>Item</th><th>Department</th><th>Code</th><th>Quantity</th><th>Stock</th><th>Responsible Person</th><th>Contact / Location</th><th>Actions</th></tr></thead>
                      <tbody>
                        {group.items.map((item) => {
                          const qty = Number(item.quantity ?? 0);
                          return (
                            <tr key={item.id}>
                              <td><strong>{item.name}</strong></td>
                              <td>{item.department_name ?? '—'}</td>
                              <td>{item.current_inventory_code || item.legacy_code || '—'}</td>
                              <td>{item.quantity ?? '—'} {item.quantity_unit || ''}</td>
                              <td><span className={`stock-pill ${qty > 0 ? 'in-stock' : 'out-of-stock'}`}>{qty > 0 ? 'In stock' : 'Out of stock'}</span></td>
                              <td>{item.responsible_person || '—'}</td>
                              <td>{item.physical_location || item.giver || '—'}</td>
                              <td>
                                <div className="icon-actions">
                                  <button type="button" className="text-button" onClick={() => openView(item)}>View</button>
                                  <button type="button" className="icon-action-button" onClick={() => openEdit(item)} aria-label={`Edit ${item.name}`} title="Edit"><EditIcon /></button>
                                  <button type="button" className="icon-action-button is-danger" onClick={() => void archiveItem(item)} aria-label={`Archive ${item.name}`} title="Archive"><ArchiveIcon /></button>
                                </div>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
      <div className="pagination"><button type="button" disabled={page <= 1} onClick={() => setPage((value) => value - 1)}>Previous</button><span>Page {page} of {pages}</span><button type="button" disabled={page >= pages} onClick={() => setPage((value) => value + 1)}>Next</button></div>
      {drawer && <InventoryDrawer drawer={drawer} selected={selected} departments={departments} form={form} setForm={setForm} onClose={() => setDrawer(null)} onSave={(event) => void saveItem(event)} onArchive={selected ? () => void archiveItem(selected) : undefined} />}
    </section>
  );
}

function groupItemsByCategory<T extends { category?: string | null }>(items: T[]): Array<{ key: string; label: string; items: T[] }> {
  return Array.from(
    items.reduce((map, item) => {
      const label = item.category?.trim() || 'Uncategorized';
      const key = label.toLowerCase();
      const existing = map.get(key);
      if (existing) {
        existing.items.push(item);
      } else {
        map.set(key, { key, label, items: [item] });
      }
      return map;
    }, new Map<string, { key: string; label: string; items: T[] }>()).values(),
  ).sort((a, b) => a.label.localeCompare(b.label));
}

function getCategoryImage(category: string): string {
  const key = category.trim().toLowerCase();
  let bg = '#e6f2f2';
  let accent = '#026564';
  let fg = '#014948';
  let graphic =
    `<rect x="26" y="34" width="68" height="52" rx="10" fill="${fg}" opacity="0.92"/><rect x="26" y="34" width="68" height="18" rx="6" fill="${accent}"/><rect x="48" y="24" width="24" height="10" rx="4" fill="none" stroke="${fg}" stroke-width="4"/><circle cx="60" cy="60" r="8" fill="#f7a400"/>`;

  if (/sound|music|audio|mic|speaker|amp|mixer/.test(key)) {
    bg = '#e6f4f1';
    fg = '#014948';
    graphic =
      `<path d="M30 62l48-24v44L30 68Z" fill="${fg}"/><rect x="22" y="56" width="12" height="18" rx="4" fill="#f7a400"/><path d="M40 72l8 22h10l-7-20" fill="${accent}"/><ellipse cx="78" cy="60" rx="7" ry="22" fill="#0f172a" stroke="#fff" stroke-width="2.5"/>`;
  } else if (/cable|wire|cord|plug|adapter/.test(key)) {
    bg = '#fef3c7';
    fg = '#014948';
    graphic =
      `<path d="M34 32v28a14 14 0 0 0 28 0V48a10 10 0 0 1 20 0v38" fill="none" stroke="${fg}" stroke-width="8" stroke-linecap="round"/><rect x="25" y="22" width="18" height="14" rx="4" fill="#f7a400"/><rect x="73" y="82" width="18" height="14" rx="4" fill="#026564"/>`;
  } else if (/light|lamp|stage|led/.test(key)) {
    bg = '#fff7ed';
    fg = '#014948';
    graphic =
      `<circle cx="60" cy="50" r="20" fill="#f7a400"/><rect x="50" y="70" width="20" height="14" rx="4" fill="${fg}"/><path d="M60 18v8M28 50h8M84 50h8M37 27l6 6M83 27l-6 6" stroke="${fg}" stroke-width="4.5" stroke-linecap="round"/>`;
  } else if (/chair|table|desk|furniture|bench|podium/.test(key)) {
    bg = '#eef2ff';
    fg = '#014948';
    graphic =
      `<rect x="36" y="24" width="48" height="28" rx="6" fill="${fg}"/><rect x="30" y="54" width="60" height="12" rx="4" fill="#f7a400"/><rect x="36" y="66" width="8" height="26" rx="3" fill="${accent}"/><rect x="76" y="66" width="8" height="26" rx="3" fill="${accent}"/>`;
  } else if (/camera|video|screen|projector|tv|display|electronics/.test(key)) {
    bg = '#ecfeff';
    fg = '#014948';
    graphic =
      `<rect x="22" y="30" width="76" height="48" rx="10" fill="${fg}"/><rect x="30" y="38" width="60" height="32" rx="5" fill="#026564"/><circle cx="60" cy="54" r="10" fill="#f7a400"/><rect x="48" y="80" width="24" height="8" rx="4" fill="${fg}"/>`;
  }

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="120" height="120" viewBox="0 0 120 120"><rect width="120" height="120" rx="18" fill="${bg}" fill-opacity="0.18"/>${graphic}</svg>`;
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}

function DepartmentInventoryPage({ token }: { token: string }) {
  const { departmentId } = useParams();
  const [department, setDepartment] = useState<DepartmentRecord | null>(null);
  const [items, setItems] = useState<InventoryItem[]>([]);
  const [summary, setSummary] = useState<{ items: number; quantity: number; estimated_value: number } | null>(null);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [expandedCategories, setExpandedCategories] = useState<Record<string, boolean>>({});
  const [form, setForm] = useState({
    name: '', category: '', subcategory: '', tracking_type: 'QUANTITY_STOCK',
    quantity: '', quantity_unit: '', description: '', barcode: '', serial_number: '',
    condition: '', physical_location: '', responsible_person: '', current_value: '',
  });

  async function load(searchText = search): Promise<void> {
    if (!departmentId) return;
    const response = await fetch(`${API}/api/departments/${departmentId}/inventory?search=${encodeURIComponent(searchText)}`, { headers: authHeaders(token) });
    const body: unknown = await response.json();
    if (!response.ok) {
      setError(isApiError(body) ? body.error : 'Unable to load department inventory');
      return;
    }
    if (typeof body !== 'object' || body === null) return;
    const payload = body as Record<string, unknown>;
    setDepartment(payload.department as DepartmentRecord);
    setItems(jsonArray(payload.items).map((row) => row as InventoryItem));
    setSummary(payload.summary as { items: number; quantity: number; estimated_value: number });
  }
  useEffect(() => {
    setExpandedCategories({});
    void load();
  }, [departmentId, token]);

  async function createItem(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    if (!departmentId) return;
    setError('');
    const payload = {
      ...form,
      tracking_type: form.tracking_type as 'INDIVIDUAL_ASSET' | 'QUANTITY_STOCK',
      quantity: form.quantity ? Number(form.quantity) : undefined,
      current_value: form.current_value ? Number(form.current_value) : undefined,
      currency: 'ETB',
    };
    const response = await fetch(`${API}/api/departments/${departmentId}/inventory`, {
      method: 'POST',
      headers: authHeaders(token),
      body: JSON.stringify(payload),
    });
    const body: unknown = await response.json();
    if (!response.ok) {
      setError(isApiError(body) ? body.error : 'Unable to create inventory item');
      return;
    }
    setForm({ name: '', category: '', subcategory: '', tracking_type: 'QUANTITY_STOCK', quantity: '', quantity_unit: '', description: '', barcode: '', serial_number: '', condition: '', physical_location: '', responsible_person: '', current_value: '' });
    setDrawerOpen(false);
    await load();
  }

  function toggleCategory(key: string): void {
    setExpandedCategories((prev) => ({ ...prev, [key]: !prev[key] }));
  }

  const headCounts = items.reduce((counts, item) => {
    const person = item.responsible_person?.trim();
    if (person) counts.set(person, (counts.get(person) ?? 0) + 1);
    return counts;
  }, new Map<string, number>());
  const departmentHead =
    Array.from(headCounts.entries()).sort((a, b) => b[1] - a[1])[0]?.[0] ?? 'Department Head';
  const permitState = department?.active === false ? 'Archived' : 'Permitted · Active';
  const inStockTotal = items.filter((item) => Number(item.quantity ?? 0) > 0).length;
  const outOfStockTotal = items.filter((item) => Number(item.quantity ?? 0) <= 0).length;

  const groupedCategories = groupItemsByCategory(items);

  return (
    <section className="department-inventory">
      <div className="page-heading">
        <div>
          <h1 className="department-title-caps">{(department?.name ?? 'Department Inventory').toUpperCase()}</h1>
          <p>{department?.description ?? 'Department-specific inventory management'}</p>
        </div>
        <button type="button" className="primary" onClick={() => setDrawerOpen(true)}>+ Add inventory</button>
      </div>

      <div className="department-profile-strip">
        <div className="department-profile-item">
          <span>Department Head</span>
          <strong>{departmentHead}</strong>
        </div>
        <div className="department-profile-item">
          <span>Permit Status</span>
          <strong className={`permit-badge ${department?.active === false ? 'is-archived' : 'is-permitted'}`}>{permitState}</strong>
        </div>
        <div className="department-profile-item">
          <span>Items</span>
          <strong>{summary?.items ?? items.length}</strong>
        </div>
        <div className="department-profile-item">
          <span>In Stock</span>
          <strong className="stock-ok">{inStockTotal}</strong>
        </div>
        <div className="department-profile-item">
          <span>Out of Stock</span>
          <strong className="stock-out">{outOfStockTotal}</strong>
        </div>
        <div className="department-profile-item">
          <span>Total Quantity</span>
          <strong>{summary?.quantity ?? 0}</strong>
        </div>
      </div>

      {error && <div className="alert error" role="alert">{error}</div>}
      <div className="department-toolbar"><input aria-label="Search department inventory" placeholder="Search department inventory" value={search} onChange={(event) => setSearch(event.target.value)} onKeyDown={(event) => { if (event.key === 'Enter') void load(); }} /><button type="button" onClick={() => void load()}>Search</button></div>

      {groupedCategories.length === 0 ? (
        <div className="table-card"><p className="empty-state">No inventory items yet. Click &ldquo;+ Add inventory&rdquo; to add one.</p></div>
      ) : (
        <div className="category-ref-grid">
          {groupedCategories.map((group, index) => {
            const isOpen = Boolean(expandedCategories[group.key]);
            const inStock = group.items.filter((item) => Number(item.quantity ?? 0) > 0).length;
            const outOfStock = group.items.filter((item) => Number(item.quantity ?? 0) <= 0).length;
            const isFeatured = index % 3 === 0;
            return (
              <div key={group.key} className={`category-ref-block${isOpen ? ' is-open' : ''}`}>
                <button
                  type="button"
                  className={`category-ref-card ${isFeatured ? 'is-featured' : 'is-light'}`}
                  onClick={() => toggleCategory(group.key)}
                  aria-expanded={isOpen}
                >
                  <div className="category-ref-copy">
                    <div className="category-ref-titles">
                      <h3>{group.label}</h3>
                      <p>{group.items.length} {group.items.length === 1 ? 'item' : 'items'} · {inStock} in stock · {outOfStock} out of stock</p>
                      <small>Head: {departmentHead} · {permitState}</small>
                    </div>
                    <div className="category-ref-cta">
                      <span className="category-cta-circle" aria-hidden="true">{isOpen ? '⌃' : '↗'}</span>
                      <span>{isOpen ? 'HIDE ITEMS' : 'VIEW ITEMS'}</span>
                      <span className="category-chevron" aria-hidden="true">{isOpen ? '▲' : '▼'}</span>
                    </div>
                  </div>
                  <img className="category-ref-image" src={getCategoryImage(group.label)} alt={group.label} />
                </button>

                {isOpen && (
                  <div className="category-dropdown-panel">
                    <table>
                      <thead><tr><th>Item</th><th>Code</th><th>Quantity</th><th>Stock</th><th>Condition</th><th>Location</th><th>Responsible</th></tr></thead>
                      <tbody>
                        {group.items.map((item) => {
                          const qty = Number(item.quantity ?? 0);
                          return (
                            <tr key={item.id}>
                              <td><strong>{item.name}</strong></td>
                              <td>{item.current_inventory_code || item.legacy_code || '—'}</td>
                              <td>{item.quantity ?? '—'} {item.quantity_unit || ''}</td>
                              <td><span className={`stock-pill ${qty > 0 ? 'in-stock' : 'out-of-stock'}`}>{qty > 0 ? 'In stock' : 'Out of stock'}</span></td>
                              <td>{item.condition || '—'}</td>
                              <td>{item.physical_location || '—'}</td>
                              <td>{item.responsible_person || '—'}</td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {drawerOpen && (
        <>
          <div className="drawer-backdrop" onClick={() => setDrawerOpen(false)} />
          <aside className="inventory-drawer" aria-label="Add inventory">
            <div className="drawer-heading">
              <h2>Add inventory</h2>
              <button type="button" onClick={() => setDrawerOpen(false)} aria-label="Close drawer">×</button>
            </div>
            <form className="drawer-form" onSubmit={(event) => void createItem(event)}>
              <label>Item name<input required placeholder="Item name" value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} /></label>
              <label>Category<input required placeholder="Category" value={form.category} onChange={(event) => setForm({ ...form, category: event.target.value })} /></label>
              <label>Subcategory<input placeholder="Subcategory" value={form.subcategory} onChange={(event) => setForm({ ...form, subcategory: event.target.value })} /></label>
              <label>Type<select value={form.tracking_type} onChange={(event) => setForm({ ...form, tracking_type: event.target.value })}><option value="QUANTITY_STOCK">Bulk quantity</option><option value="INDIVIDUAL_ASSET">Individual asset</option></select></label>
              <label>Quantity<input placeholder="Quantity" type="number" value={form.quantity} onChange={(event) => setForm({ ...form, quantity: event.target.value })} /></label>
              <label>Unit<input placeholder="Unit" value={form.quantity_unit} onChange={(event) => setForm({ ...form, quantity_unit: event.target.value })} /></label>
              <label>Barcode<input placeholder="Barcode" value={form.barcode} onChange={(event) => setForm({ ...form, barcode: event.target.value })} /></label>
              <label>Serial number<input placeholder="Serial number" value={form.serial_number} onChange={(event) => setForm({ ...form, serial_number: event.target.value })} /></label>
              <label>Condition<input placeholder="Condition" value={form.condition} onChange={(event) => setForm({ ...form, condition: event.target.value })} /></label>
              <label>Physical location<input placeholder="Physical location" value={form.physical_location} onChange={(event) => setForm({ ...form, physical_location: event.target.value })} /></label>
              <label>Responsible person<input placeholder="Responsible person" value={form.responsible_person} onChange={(event) => setForm({ ...form, responsible_person: event.target.value })} /></label>
              <label>Current value (ETB)<input placeholder="Current value (ETB)" type="number" value={form.current_value} onChange={(event) => setForm({ ...form, current_value: event.target.value })} /></label>
              <label>Description<textarea placeholder="Description" value={form.description} onChange={(event) => setForm({ ...form, description: event.target.value })} /></label>
              <button type="submit">Add inventory</button>
            </form>
          </aside>
        </>
      )}
    </section>
  );
}

function AppShell({
  token,
  onLogout,
}: {
  token: string;
  onLogout: () => void;
}) {
  const [departments, setDepartments] = useState<DepartmentRecord[]>([]);
  const [departmentsOpen, setDepartmentsOpen] = useState(true);
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [darkMode, setDarkMode] = useState(false);
  const [now, setNow] = useState(() => new Date());
  async function loadDepartments(): Promise<void> {
    try {
      const response = await fetch(`${API}/api/departments`, { headers: authHeaders(token) });
      if (!response.ok) return;
      const body: unknown = await response.json();
      setDepartments(jsonArray(body).map((row) => row as DepartmentRecord));
    } catch {
      // Sidebar departments are retried on the next load/change.
    }
  }
  useEffect(() => {
    void loadDepartments();
    const timer = window.setInterval(() => setNow(new Date()), 30_000);
    return () => window.clearInterval(timer);
  }, [token]);
  async function logout(): Promise<void> {
    try {
      await fetch(`${API}/api/auth/logout`, { method: 'POST', headers: { Authorization: `Bearer ${token}` } });
    } finally {
      onLogout();
    }
  }

  return (
    <div className={`app-shell${darkMode ? ' dark-theme' : ''}${sidebarOpen ? '' : ' sidebar-collapsed'}`}>
      <aside className="app-sidebar" aria-hidden={!sidebarOpen}>
        <div className="sidebar-brand">
          <img className="brand-logo brand-logo-sidebar" src="/geuc-church-logo.png" alt="Gerji Emmanuel United Church" />
          <div><strong>GEUC Inventory</strong><small>GERJI EMMANUEL UNITED CHURCH</small></div>
        </div>
        <nav className="sidebar-nav">
          <div className="nav-section-label">NAVIGATION</div>
          <NavLink to="/dashboard" end><span className="nav-icon">▦</span><span>Dashboard</span></NavLink>
          <NavLink to="/" end><span className="nav-icon">▤</span><span>Inventory</span></NavLink>
          <NavLink to="/users"><span className="nav-icon">♙</span><span>Users</span></NavLink>
          <NavLink to="/roles"><span className="nav-icon">◈</span><span>Roles</span></NavLink>
          <div className="department-menu">
            <button type="button" className="department-menu-trigger" onClick={() => setDepartmentsOpen((open) => !open)} aria-expanded={departmentsOpen}>
              <span><span className="nav-icon">▥</span> Departments</span><span>{departmentsOpen ? '⌃' : '⌄'}</span>
            </button>
            {departmentsOpen && (
              <div className="department-submenu">
                <NavLink to="/departments" end>Departments Overview</NavLink>
                {departments.map((department) => (
                  <NavLink key={department.id} to={`/departments/${department.id}`}>{department.name}</NavLink>
                ))}
              </div>
            )}
          </div>
          <div className="nav-section-label">OPERATIONS</div>
          <NavLink to="/borrowing"><span className="nav-icon">↔</span><span>Borrowing</span></NavLink>
          <NavLink to="/maintenance"><span className="nav-icon">⚒</span><span>Maintenance</span></NavLink>
          <NavLink to="/reports"><span className="nav-icon">▥</span><span>Reports</span></NavLink>
        </nav>
        <button className="logout" onClick={() => void logout()}><span>↪</span> Logout</button>
      </aside>
      <main className="app-main">
        <header className="topbar">
          <div className="topbar-left">
            <button
              type="button"
              className="sidebar-toggle"
              onClick={() => setSidebarOpen((open) => !open)}
              aria-label="Toggle navigation menu"
              aria-expanded={sidebarOpen}
            >
              <span aria-hidden="true">☰</span>
            </button>
            <div className="app-header-brand">
              <img className="brand-logo brand-logo-header" src="/geuc-church-logo.png" alt="GEUC" />
              <div><strong>GEUC Inventory</strong><small>Gerji Emmanuel United Church</small></div>
            </div>
          </div>
          <div className="topbar-actions">
            <select aria-label="Language" defaultValue="EN"><option value="EN">🇬🇧 EN</option><option value="AM">AM</option></select>
            <button type="button" className="theme-toggle" onClick={() => setDarkMode((dark) => !dark)} aria-label="Toggle theme">{darkMode ? '☀' : '◐'}</button>
            <div className="topbar-clock"><strong>{now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</strong><small>{now.toLocaleDateString([], { weekday: 'short', day: '2-digit', month: 'short', year: 'numeric' })}</small></div>
            <div className="profile-chip"><span>SA</span><div><strong>Super Admin</strong><small>Administrator</small></div></div>
          </div>
        </header>
        <div className="app-content">
          <Routes>
            <Route path="/dashboard" element={<Dashboard token={token} />} />
            <Route path="/" element={<InventoryPage token={token} onUnauthorized={onLogout} />} />
            <Route path="/users" element={<UsersPage token={token} />} />
            <Route path="/roles" element={<RolesPage token={token} />} />
            <Route path="/departments" element={<DepartmentsPage token={token} onChanged={loadDepartments} />} />
            <Route path="/departments/:departmentId" element={<DepartmentInventoryPage token={token} />} />
            <Route path="/borrowing" element={<ModulePage title="Borrowing" />} />
            <Route path="/maintenance" element={<ModulePage title="Maintenance" />} />
            <Route path="/reports" element={<ModulePage title="Reports" />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </div>
      </main>
    </div>
  );
}

export default function App() {
  const [token, setToken] = useState(localStorage.getItem('geuc-token') || '');
  const [authChecked, setAuthChecked] = useState(false);

  useEffect(() => {
    if (!token) {
      setAuthChecked(true);
      return;
    }
    const controller = new AbortController();
    void fetch(`${API}/api/auth/me`, {
      headers: { Authorization: `Bearer ${token}` },
      signal: controller.signal,
    })
      .then((response) => {
        if (!response.ok) {
          localStorage.removeItem('geuc-token');
          setToken('');
        }
      })
      .catch(() => undefined)
      .finally(() => setAuthChecked(true));
    return () => controller.abort();
  }, [token]);

  function login(tokenValue: string): void {
    localStorage.setItem('geuc-token', tokenValue);
    setToken(tokenValue);
  }

  function logout(): void {
    localStorage.removeItem('geuc-token');
    setToken('');
  }

  if (!authChecked) return <main className="loading-page">Checking session…</main>;

  return (
    <Routes>
      <Route path="/login" element={token ? <Navigate to="/" replace /> : <LoginPage onLogin={login} />} />
      <Route
        path="*"
        element={token ? <AppShell token={token} onLogout={logout} /> : <Navigate to="/login" replace />}
      />
    </Routes>
  );
}
