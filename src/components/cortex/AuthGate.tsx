'use client';

import React, { useEffect, useRef, useState } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import { AlertTriangle, KeyRound, Loader2, ShieldCheck, UserPlus } from 'lucide-react';
import { Button, Card, Field, inputClass, cx } from './ui';

export interface AuthGateUser {
  id: string;
  email: string;
  name: string;
  role: string;
}

interface AuthGateProps {
  /** True when zero accounts exist → show owner bootstrap instead of login. */
  needsSetup: boolean;
  onAuthenticated: (user: AuthGateUser) => void;
}

/**
 * Full-screen credential gate for the CORTEX Runtime Console.
 * - `needsSetup` → bootstrap the first owner account (backend auto-signs-in).
 * - otherwise    → standard email/password sign-in.
 */
export function AuthGate({ needsSetup, onAuthenticated }: AuthGateProps) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const reduced = useReducedMotion();
  const emailRef = useRef<HTMLInputElement>(null);

  // Autofocus the first field for keyboard-first sign-in.
  useEffect(() => {
    emailRef.current?.focus();
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (loading) return;
    setLoading(true);
    setError(null);

    try {
      const endpoint = needsSetup ? '/api/auth/setup' : '/api/auth/login';
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify(
          needsSetup
            ? { email, password, name: email.split('@')[0] || 'Owner' }
            : { email, password }
        ),
      });

      const data = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        error?: string;
        user?: AuthGateUser;
      };
      if (!res.ok || !data.ok) {
        throw new Error(data.error || 'Authentication failed.');
      }
      if (data.user) {
        onAuthenticated(data.user);
      } else {
        // Login endpoint always returns the user; be defensive anyway.
        onAuthenticated({ id: '', email, name: email.split('@')[0], role: 'owner' });
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unknown error');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      className="flex h-screen w-screen items-center justify-center overflow-hidden bg-zinc-50 p-6 text-zinc-900 dark:bg-zinc-950 dark:text-zinc-100"
      role="main"
      aria-label="CORTEX sign-in"
    >
      {/* Ambient background accent */}
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
        <div className="absolute left-1/2 top-0 h-[420px] w-[720px] -translate-x-1/2 rounded-full bg-emerald-500/[0.07] blur-3xl dark:bg-emerald-400/[0.06]" />
      </div>

      <motion.div
        initial={reduced ? false : { opacity: 0, y: 10 }}
        animate={reduced ? undefined : { opacity: 1, y: 0 }}
        transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }}
        className="relative w-full max-w-sm"
      >
        <Card className="p-6 shadow-xl shadow-zinc-950/5 dark:shadow-black/30">
          <div className="mb-5 flex flex-col items-center text-center">
            <span className="grid h-12 w-12 place-items-center rounded-xl bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
              <ShieldCheck className="h-6 w-6" strokeWidth={1.75} />
            </span>
            <h1 className="mt-3 text-lg font-semibold tracking-tight text-zinc-900 dark:text-white">
              {needsSetup ? 'Create Owner Account' : 'Sign in to CORTEX'}
            </h1>
            <p className="mt-1 text-xs leading-relaxed text-zinc-500 dark:text-zinc-400">
              {needsSetup
                ? 'Bootstrap the first owner account to unlock the Runtime Console. This is a one-time step.'
                : 'Enter your credentials to access the agent runtime workspace.'}
            </p>
          </div>

          {error && (
            <motion.div
              initial={reduced ? false : { opacity: 0, y: -4 }}
              animate={reduced ? undefined : { opacity: 1, y: 0 }}
              transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
              role="alert"
              className="mb-4 flex items-start gap-2 rounded-lg border border-rose-300 bg-rose-50 px-3 py-2 text-xs text-rose-700 dark:border-rose-900 dark:bg-rose-950/40 dark:text-rose-300"
            >
              <AlertTriangle className="mt-px h-3.5 w-3.5 shrink-0" strokeWidth={1.75} />
              <span className="leading-relaxed">{error}</span>
            </motion.div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4" noValidate={false}>
            <Field label="Email" htmlFor="auth-email">
              <input
                ref={emailRef}
                id="auth-email"
                type="email"
                required
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="owner@cortex.dev"
                className={cx(inputClass, 'h-10')}
              />
            </Field>

            <Field
              label="Password"
              htmlFor="auth-password"
              hint={needsSetup ? 'Minimum 8 characters.' : undefined}
            >
              <input
                id="auth-password"
                type="password"
                required
                minLength={needsSetup ? 8 : undefined}
                autoComplete={needsSetup ? 'new-password' : 'current-password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                className={cx(inputClass, 'h-10')}
              />
            </Field>

            <Button
              type="submit"
              variant="primary"
              size="lg"
              disabled={loading}
              aria-busy={loading}
              className="w-full"
            >
              {loading ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" strokeWidth={1.75} />
                  {needsSetup ? 'Creating owner...' : 'Signing in...'}
                </>
              ) : needsSetup ? (
                <>
                  <UserPlus className="h-4 w-4" strokeWidth={1.75} />
                  Create Owner Account
                </>
              ) : (
                <>
                  <KeyRound className="h-4 w-4" strokeWidth={1.75} />
                  Sign In
                </>
              )}
            </Button>
          </form>

          <p className="mt-4 text-center text-[11px] leading-relaxed text-zinc-400 dark:text-zinc-500">
            {needsSetup
              ? 'The first account becomes the workspace owner. Additional accounts can be invited later.'
              : 'Sessions last 7 days. CORTEX Harness · Agent Runtime Console.'}
          </p>
          {!needsSetup && (
            <p className="mt-2 text-center text-[11px] leading-relaxed text-zinc-400 dark:text-zinc-500">
              Or <a href="/auth/pin" className="text-emerald-600 hover:text-emerald-500 dark:text-emerald-400 underline underline-offset-4">sign in with PIN</a>
            </p>
          )}
        </Card>
      </motion.div>
    </div>
  );
}
