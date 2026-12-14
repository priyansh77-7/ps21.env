import { useState, type FormEvent } from 'react';
import type { AuthSessionResult, PublicUser, UserRole } from '../../services/auth-service/types';
import { AuthService } from '../lib/graftClient';
import { formatShortDate, getRoleLabel } from '../utils/format';

interface UsersAuthViewProps {
  currentUser: PublicUser | null;
  hasActiveToken: boolean;
  users: PublicUser[];
  onSessionChanged: (session: AuthSessionResult | null) => Promise<void> | void;
  onUsersMutated: () => Promise<void> | void;
}

export function UsersAuthView({
  currentUser,
  hasActiveToken,
  users,
  onSessionChanged,
  onUsersMutated,
}: UsersAuthViewProps) {
  const [authTab, setAuthTab] = useState<'register' | 'signin'>('register');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [organization, setOrganization] = useState('');
  const [role, setRole] = useState<UserRole>('operator');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [formSuccess, setFormSuccess] = useState<string | null>(null);
  const [roleUpdateError, setRoleUpdateError] = useState<string | null>(null);
  const [updatingUserId, setUpdatingUserId] = useState<string | null>(null);

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setFormError(null);
    setFormSuccess(null);

    if (authTab === 'register') {
      if (name.trim().length < 2) {
        setFormError('Enter your full name (at least 2 characters).');
        return;
      }
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
        setFormError('Enter a valid work email address.');
        return;
      }
      if (organization.trim().length < 2) {
        setFormError('Enter an organization name.');
        return;
      }
      if (password.length < 8) {
        setFormError('Password must be at least 8 characters.');
        return;
      }

      setSubmitting(true);
      try {
        const session = await AuthService.registerUser({
          name: name.trim(),
          email: email.trim(),
          organization: organization.trim(),
          role,
          password,
        });
        await onSessionChanged(session);
        await onUsersMutated();
        setName('');
        setEmail('');
        setOrganization('');
        setPassword('');
        setFormSuccess(`Account created and signed in as ${session.user.name}.`);
      } catch (err) {
        setFormError(err instanceof Error ? err.message : 'Unable to register account.');
      } finally {
        setSubmitting(false);
      }
    } else {
      if (!email.trim() || !password) {
        setFormError('Enter both email and password to sign in.');
        return;
      }

      setSubmitting(true);
      try {
        const session = await AuthService.authenticate({
          email: email.trim(),
          password,
        });
        await onSessionChanged(session);
        setPassword('');
        setFormSuccess(`Signed in as ${session.user.name}.`);
      } catch (err) {
        setFormError(err instanceof Error ? err.message : 'Unable to sign in.');
      } finally {
        setSubmitting(false);
      }
    }
  };

  const handleSignOut = async () => {
    setFormError(null);
    setFormSuccess(null);
    await onSessionChanged(null);
  };

  const handleRestoreOperatorSession = async () => {
    setFormError(null);
    setFormSuccess(null);
    setSubmitting(true);
    try {
      const session = await AuthService.getWorkspaceSession();
      await onSessionChanged(session);
      setFormSuccess(`Restored workspace admin session for ${session.user.name}.`);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Unable to restore session.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleRoleChange = async (userId: string, nextRole: UserRole) => {
    setRoleUpdateError(null);
    setUpdatingUserId(userId);
    try {
      await AuthService.updateUserRole(userId, nextRole);
      await onUsersMutated();
    } catch (err) {
      setRoleUpdateError(err instanceof Error ? err.message : 'Unable to update user role.');
    } finally {
      setUpdatingUserId(null);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
          Users & Identity Service
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          Backed by AuthService with salted scrypt password hashing and HMAC-signed session tokens held in memory via GraftConfig.setHeaders().
        </p>
      </div>

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12 items-start">
        {/* Left Column: Session State + Register / Sign In */}
        <div className="min-w-0 space-y-6 xl:col-span-5">
          <section className="rounded-xl border border-slate-200 bg-white p-6 space-y-4">
            <div className="flex items-start justify-between gap-4">
              <div>
                <h2 className="text-base font-semibold text-slate-900">Active Graft Session</h2>
                <p className="mt-0.5 text-xs text-slate-500">
                  Sent automatically on Gateway WebSocket headers for BE-BE verification
                </p>
              </div>
              <span className={`text-xs font-medium ${hasActiveToken ? 'text-emerald-700' : 'text-amber-700'}`}>
                {hasActiveToken ? 'Authenticated' : 'Signed Out'}
              </span>
            </div>

            {currentUser ? (
              <div className="rounded-lg bg-slate-50 border border-slate-200 p-4 text-sm space-y-1">
                <p className="font-semibold text-slate-900">{currentUser.name}</p>
                <p className="text-slate-600">{currentUser.email}</p>
                <p className="text-xs text-slate-500">
                  {getRoleLabel(currentUser.role)} · {currentUser.organization} · {currentUser.id}
                </p>
              </div>
            ) : (
              <p className="text-sm text-slate-600">
                No active Bearer token attached. Sign in, register an account, or restore the workspace admin session to mutate orders.
              </p>
            )}

            <div className="flex flex-wrap items-center gap-2">
              {currentUser ? (
                <button
                  type="button"
                  onClick={handleSignOut}
                  className="rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 transition-colors"
                >
                  Sign Out
                </button>
              ) : (
                <button
                  type="button"
                  disabled={submitting}
                  onClick={handleRestoreOperatorSession}
                  className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-50 transition-colors"
                >
                  Restore Admin Session
                </button>
              )}
              {currentUser && currentUser.role !== 'admin' && (
                <button
                  type="button"
                  disabled={submitting}
                  onClick={handleRestoreOperatorSession}
                  className="rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 transition-colors"
                >
                  Switch to Workspace Admin
                </button>
              )}
            </div>
          </section>

          <section className="rounded-xl border border-slate-200 bg-white p-6 space-y-5">
            <div className="inline-flex items-center gap-1 rounded-lg bg-slate-100 p-1" role="tablist" aria-label="Authentication form mode">
              <button
                type="button"
                role="tab"
                aria-selected={authTab === 'register'}
                onClick={() => {
                  setAuthTab('register');
                  setFormError(null);
                  setFormSuccess(null);
                }}
                className={`px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors ${
                  authTab === 'register'
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Register Account
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={authTab === 'signin'}
                onClick={() => {
                  setAuthTab('signin');
                  setFormError(null);
                  setFormSuccess(null);
                }}
                className={`px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors ${
                  authTab === 'signin'
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Sign In
              </button>
            </div>

            {formError && (
              <div role="alert" className="rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-800">
                {formError}
              </div>
            )}
            {formSuccess && (
              <div role="status" className="rounded-lg border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-sm text-emerald-800">
                {formSuccess}
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-4">
              {authTab === 'register' && (
                <div>
                  <label htmlFor="auth-name" className="block text-sm font-medium text-slate-800">
                    Full Name
                  </label>
                  <input
                    id="auth-name"
                    type="text"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Jordan Alvarez"
                    className="mt-1.5 block w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                  />
                </div>
              )}

              <div>
                <label htmlFor="auth-email" className="block text-sm font-medium text-slate-800">
                  Work Email
                </label>
                <input
                  id="auth-email"
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="jordan@acme-infra.io"
                  className="mt-1.5 block w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                />
              </div>

              {authTab === 'register' && (
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <label htmlFor="auth-org" className="block text-sm font-medium text-slate-800">
                      Organization
                    </label>
                    <input
                      id="auth-org"
                      type="text"
                      value={organization}
                      onChange={(e) => setOrganization(e.target.value)}
                      placeholder="Acme Infra Corp"
                      className="mt-1.5 block w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                    />
                  </div>
                  <div>
                    <label htmlFor="auth-role" className="block text-sm font-medium text-slate-800">
                      Role
                    </label>
                    <select
                      id="auth-role"
                      value={role}
                      onChange={(e) => setRole(e.target.value as UserRole)}
                      className="mt-1.5 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                    >
                      <option value="operator">Operator</option>
                      <option value="customer">Customer</option>
                    </select>
                  </div>
                </div>
              )}

              <div>
                <label htmlFor="auth-password" className="block text-sm font-medium text-slate-800">
                  Password
                </label>
                <input
                  id="auth-password"
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Minimum 8 characters"
                  className="mt-1.5 block w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                />
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="w-full rounded-lg bg-blue-600 px-4 py-2.5 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-50 transition-colors"
              >
                {submitting
                  ? authTab === 'register'
                    ? 'Creating Account...'
                    : 'Signing In...'
                  : authTab === 'register'
                    ? 'Create Account via AuthService'
                    : 'Sign In via AuthService'}
              </button>
            </form>
          </section>
        </div>

        {/* Right Column: User Directory */}
        <section className="min-w-0 rounded-xl border border-slate-200 bg-white xl:col-span-7 overflow-hidden">
          <div className="px-6 py-5 border-b border-slate-200 flex items-center justify-between gap-4">
            <div>
              <h2 className="text-base font-semibold text-slate-900">Registered Accounts</h2>
              <p className="mt-0.5 text-xs text-slate-500">
                Loaded directly from AuthService.listUsers() — administrators can adjust account roles
              </p>
            </div>
            <span className="font-mono text-xs text-slate-500 tabular-nums">
              {users.length} accounts
            </span>
          </div>

          {roleUpdateError && (
            <div role="alert" className="mx-6 mt-4 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-800">
              {roleUpdateError}
            </div>
          )}

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500">
                  <th className="px-6 py-3.5">Account</th>
                  <th className="px-4 py-3.5">Organization</th>
                  <th className="px-4 py-3.5">Joined</th>
                  <th className="px-6 py-3.5 text-right">Role</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 text-sm">
                {users.map((user) => (
                  <tr key={user.id} className="hover:bg-slate-50/80 transition-colors">
                    <td className="px-6 py-3.5">
                      <p className="font-medium text-slate-900">
                        {user.name}
                        {currentUser?.id === user.id && (
                          <span className="ml-2 text-xs font-normal text-blue-700">Current</span>
                        )}
                      </p>
                      <p className="text-xs text-slate-500">{user.email}</p>
                    </td>
                    <td className="px-4 py-3.5 text-slate-700">{user.organization}</td>
                    <td className="px-4 py-3.5 text-slate-600 whitespace-nowrap">
                      {formatShortDate(user.createdAt)}
                    </td>
                    <td className="px-6 py-3.5 text-right">
                      <select
                        aria-label={`Role for ${user.name}`}
                        value={user.role}
                        disabled={updatingUserId === user.id}
                        onChange={(e) => handleRoleChange(user.id, e.target.value as UserRole)}
                        className="rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-800 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20 disabled:opacity-50"
                      >
                        <option value="admin">Administrator</option>
                        <option value="operator">Operator</option>
                        <option value="customer">Customer</option>
                      </select>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    </div>
  );
}
