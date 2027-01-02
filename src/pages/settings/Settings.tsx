import { useState, useEffect, useCallback } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Cloud, RefreshCw, LogOut, User, UserPlus, Users } from 'lucide-react';
import { ChevronRight, QrCode, Trash2, Moon, Sun, Palette } from 'lucide-react';
import { useQRMapping } from '../../hooks/useQRMapping';
import { mappingSummary } from '../../lib/qr';
import {
  ACCENT_PRESETS,
  getAccent,
  getThemeMode,
  setAccent,
  setThemeMode,
  type ThemeMode,
} from '../../store/themeStore';
import {
  isGasEnabled,
  isD1Enabled,
  getGasWebAppUrl,
  ensureTenant,
} from '../../lib/gasApi';
import { getSession, clearSession } from '../../lib/syncConfig';
import { d1ListUsers, d1RegisterUser } from '../../lib/d1Api';
import { getLocations, getCategories, getPartners } from '../../store/mastersStore';
import { getLocalProductCount } from '../../store/inventoryStore';
import { toast } from '../../components/ui/Toast';

export function Settings() {
  const navigate = useNavigate();
  const { config } = useQRMapping();
  const session = getSession();
  const [mode, setMode] = useState<ThemeMode>(() => getThemeMode());
  const [accent, setAccentState] = useState(() => getAccent());
  const [customHex, setCustomHex] = useState(() => getAccent());
  const [syncing, setSyncing] = useState(false);
  const [people, setPeople] = useState<
    { id: string; username: string; displayName?: string; active?: boolean }[]
  >([]);
  const [peopleLoading, setPeopleLoading] = useState(false);
  const [peopleError, setPeopleError] = useState<string | null>(null);
  const [newUser, setNewUser] = useState({
    username: '',
    pin: '',
    displayName: '',
  });

  const loadPeople = useCallback(async () => {
    if (!isD1Enabled() || !session) return;
    setPeopleLoading(true);
    setPeopleError(null);
    try {
      const list = await d1ListUsers();
      setPeople(Array.isArray(list) ? list : []);
    } catch (e) {
      setPeopleError(e instanceof Error ? e.message : String(e));
    } finally {
      setPeopleLoading(false);
    }
  }, [session]);

  useEffect(() => {
    loadPeople();
  }, [loadPeople]);

  function onMode(next: ThemeMode) {
    setThemeMode(next);
    setMode(next);
  }

  function onAccent(hex: string) {
    const v = setAccent(hex);
    setAccentState(v);
    setCustomHex(v);
  }

  async function onRegister(e: React.FormEvent) {
    e.preventDefault();
    try {
      await d1RegisterUser({
        username: newUser.username.trim(),
        pin: newUser.pin,
        displayName: newUser.displayName.trim() || undefined,
      });
      setNewUser({ username: '', pin: '', displayName: '' });
      toast('User registered', 'success');
      loadPeople();
    } catch (err) {
      toast(err instanceof Error ? err.message : String(err), 'error');
    }
  }

  function onLogout() {
    clearSession();
    navigate('/login');
  }

  return (
    <div className="mx-auto max-w-lg px-4 pb-24 pt-4">
      <h1 className="mb-4 text-xl font-bold" style={{ color: 'var(--st-text)' }}>
        Settings
      </h1>

      <section className="mb-8">
        <p
          className="mb-2 px-1 text-[11px] font-bold uppercase tracking-wider"
          style={{ color: 'var(--st-muted)' }}
        >
          Appearance
        </p>
        <div
          className="rounded-2xl p-4"
          style={{ background: 'var(--st-surface)' }}
        >
          <div className="mb-4">
            <div
              className="mb-2 flex items-center gap-2 text-sm font-semibold"
              style={{ color: 'var(--st-text)' }}
            >
              {mode === 'night' ? (
                <Moon className="h-4 w-4" style={{ color: 'var(--st-primary)' }} />
              ) : (
                <Sun className="h-4 w-4" style={{ color: 'var(--st-primary)' }} />
              )}
              Theme
            </div>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => onMode('day')}
                className="flex-1 rounded-xl py-2 text-sm font-semibold"
                style={{
                  background: mode === 'day' ? 'var(--st-primary)' : 'var(--st-bg)',
                  color: mode === 'day' ? '#fff' : 'var(--st-text)',
                }}
              >
                <Sun className="mr-1 inline h-4 w-4" /> Day
              </button>
              <button
                type="button"
                onClick={() => onMode('night')}
                className="flex-1 rounded-xl py-2 text-sm font-semibold"
                style={{
                  background: mode === 'night' ? 'var(--st-primary)' : 'var(--st-bg)',
                  color: mode === 'night' ? '#fff' : 'var(--st-text)',
                }}
              >
                <Moon className="mr-1 inline h-4 w-4" /> Night
              </button>
            </div>
          </div>
          <div>
            <div
              className="mb-2 flex items-center gap-2 text-sm font-semibold"
              style={{ color: 'var(--st-text)' }}
            >
              <Palette className="h-4 w-4" style={{ color: 'var(--st-primary)' }} />
              Accent
            </div>
            <div className="flex flex-wrap gap-2">
              {ACCENT_PRESETS.map((hex) => (
                <button
                  key={hex}
                  type="button"
                  onClick={() => onAccent(hex)}
                  className="h-9 w-9 rounded-full border-2"
                  style={{
                    background: hex,
                    borderColor: accent === hex ? 'var(--st-text)' : 'transparent',
                  }}
                  aria-label={hex}
                />
              ))}
            </div>
            <input
              type="color"
              value={customHex}
              onChange={(e) => onAccent(e.target.value)}
              className="mt-2 h-10 w-full cursor-pointer rounded-xl"
            />
          </div>
        </div>
      </section>

      <section className="mb-8">
        <p
          className="mb-2 px-1 text-[11px] font-bold uppercase tracking-wider"
          style={{ color: 'var(--st-muted)' }}
        >
          Account
        </p>
        <div
          className="rounded-2xl p-4"
          style={{ background: 'var(--st-surface)' }}
        >
          {session ? (
            <>
              <div className="mb-3 flex items-center gap-2 text-sm" style={{ color: 'var(--st-text)' }}>
                <User className="h-4 w-4" style={{ color: 'var(--st-primary)' }} />
                {session.username}
                <span style={{ color: 'var(--st-muted)' }}>· {session.tenantId}</span>
              </div>
              <button
                type="button"
                onClick={onLogout}
                className="inline-flex items-center gap-2 rounded-xl px-3 py-2 text-sm font-semibold"
                style={{ background: 'var(--st-primary-soft)', color: 'var(--st-primary)' }}
              >
                <LogOut className="h-4 w-4" /> Log out
              </button>
            </>
          ) : (
            <Link
              to="/login"
              className="inline-flex items-center gap-2 text-sm font-semibold"
              style={{ color: 'var(--st-primary)' }}
            >
              <User className="h-4 w-4" /> Sign in
              <ChevronRight className="h-4 w-4" />
            </Link>
          )}
        </div>
      </section>

      <section className="mb-8">
        <p
          className="mb-2 px-1 text-[11px] font-bold uppercase tracking-wider"
          style={{ color: 'var(--st-muted)' }}
        >
          QR mapping
        </p>
        <Link
          to="/settings/qr"
          className="flex items-center gap-3 rounded-2xl p-4"
          style={{ background: 'var(--st-surface)' }}
        >
          <QrCode className="h-5 w-5" style={{ color: 'var(--st-primary)' }} />
          <div className="flex-1">
            <div className="text-sm font-semibold" style={{ color: 'var(--st-text)' }}>
              Scan field mapping
            </div>
            <div className="text-xs" style={{ color: 'var(--st-muted)' }}>
              {mappingSummary(config)}
            </div>
          </div>
          <ChevronRight className="h-4 w-4" style={{ color: 'var(--st-muted)' }} />
        </Link>
      </section>

      {isD1Enabled() && session && (
        <section className="mb-8">
          <p
            className="mb-2 px-1 text-[11px] font-bold uppercase tracking-wider"
            style={{ color: 'var(--st-muted)' }}
          >
            People
          </p>
          <div className="rounded-2xl p-4" style={{ background: 'var(--st-surface)' }}>
            <div className="mb-3 flex items-center gap-2 text-sm font-semibold" style={{ color: 'var(--st-text)' }}>
              <Users className="h-4 w-4" style={{ color: 'var(--st-primary)' }} />
              Team users
            </div>
            {peopleLoading && (
              <p className="text-xs" style={{ color: 'var(--st-muted)' }}>Loading…</p>
            )}
            {peopleError && (
              <p className="mb-2 text-xs text-rose-600">{peopleError}</p>
            )}
            <ul className="mb-4 space-y-1">
              {people.map((u) => (
                <li key={u.id} className="text-sm" style={{ color: 'var(--st-text)' }}>
                  {u.displayName || u.username}
                  <span className="ml-2 text-xs" style={{ color: 'var(--st-muted)' }}>
                    @{u.username}
                  </span>
                </li>
              ))}
            </ul>
            <form onSubmit={onRegister} className="space-y-2">
              <div className="flex items-center gap-2 text-xs font-semibold" style={{ color: 'var(--st-muted)' }}>
                <UserPlus className="h-3.5 w-3.5" /> Add user
              </div>
              <input
                placeholder="Username"
                value={newUser.username}
                onChange={(e) => setNewUser((s) => ({ ...s, username: e.target.value }))}
                className="w-full rounded-xl border px-3 py-2 text-sm"
                style={{ borderColor: 'var(--st-border)', background: 'var(--st-bg)', color: 'var(--st-text)' }}
                required
              />
              <input
                placeholder="PIN"
                type="password"
                value={newUser.pin}
                onChange={(e) => setNewUser((s) => ({ ...s, pin: e.target.value }))}
                className="w-full rounded-xl border px-3 py-2 text-sm"
                style={{ borderColor: 'var(--st-border)', background: 'var(--st-bg)', color: 'var(--st-text)' }}
                required
              />
              <input
                placeholder="Display name (optional)"
                value={newUser.displayName}
                onChange={(e) => setNewUser((s) => ({ ...s, displayName: e.target.value }))}
                className="w-full rounded-xl border px-3 py-2 text-sm"
                style={{ borderColor: 'var(--st-border)', background: 'var(--st-bg)', color: 'var(--st-text)' }}
              />
              <button
                type="submit"
                className="w-full rounded-xl py-2 text-sm font-semibold text-white"
                style={{ background: 'var(--st-primary)' }}
              >
                Register
              </button>
            </form>
          </div>
        </section>
      )}

      <section className="mb-8">
        <p
          className="mb-2 px-1 text-[11px] font-bold uppercase tracking-wider"
          style={{ color: 'var(--st-muted)' }}
        >
          Cloud
        </p>
        <div className="rounded-2xl p-4" style={{ background: 'var(--st-surface)' }}>
          <p className="mb-2 text-xs" style={{ color: 'var(--st-muted)' }}>
            Backend: {isD1Enabled() ? 'D1 Worker' : isGasEnabled() ? 'GAS' : 'Local only'}
            {getGasWebAppUrl() ? ` · ${getGasWebAppUrl().slice(0, 40)}…` : ''}
          </p>
          <button
            type="button"
            disabled={syncing || !isD1Enabled()}
            onClick={async () => {
              setSyncing(true);
              try {
                await ensureTenant();
                toast('Synced tenant', 'success');
              } catch (e) {
                toast(e instanceof Error ? e.message : String(e), 'error');
              } finally {
                setSyncing(false);
              }
            }}
            className="inline-flex items-center gap-2 rounded-xl px-3 py-2 text-sm font-semibold text-white disabled:opacity-50"
            style={{ background: 'var(--st-primary)' }}
          >
            <RefreshCw className={`h-4 w-4 ${syncing ? 'animate-spin' : ''}`} />
            {syncing ? 'Syncing…' : 'Refresh cloud link'}
          </button>
          <p className="mt-2 text-[11px]" style={{ color: 'var(--st-muted)' }}>
            Local: {getLocalProductCount()} products · masters load on demand
          </p>
        </div>
      </section>

      <section className="mb-8">
        <p
          className="mb-2 px-1 text-[11px] font-bold uppercase tracking-wider"
          style={{ color: 'var(--st-muted)' }}
        >
          Danger zone
        </p>
        <div
          className="rounded-2xl border p-4"
          style={{ borderColor: '#fecaca', background: '#fff1f2' }}
        >
          <button
            type="button"
            onClick={() => {
              if (!confirm('Clear all local cache? Cloud data is kept.')) return;
              try {
                localStorage.clear();
                toast('Local cache cleared', 'success');
                window.location.reload();
              } catch (e) {
                toast(String(e), 'error');
              }
            }}
            className="inline-flex items-center gap-2 rounded-xl px-3 py-2 text-sm font-semibold text-rose-700"
          >
            <Trash2 className="h-4 w-4" /> Clear local cache
          </button>
        </div>
      </section>
    </div>
  );
}
