'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { AlertTriangle, KeyRound, Loader2 } from 'lucide-react';
import { Button, Card, Field, inputClass, cx } from '@/components/cortex/ui';

export default function PinLoginPage() {
  const [pin, setPin] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [mounted, setMounted] = useState(false);
  const router = useRouter();

  useEffect(() => {
    setMounted(true);
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (loading) return;
    setLoading(true);
    setError(null);

    try {
      const res = await fetch('/api/auth/pin', {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        credentials: 'include',
        body: new URLSearchParams({ pin }).toString(),
      });

      if (res.ok) {
        router.push('/');
        router.refresh();
      } else {
        setError('Invalid PIN');
      }
    } catch {
      setError('PIN login failed');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      className="flex h-screen w-screen items-center justify-center overflow-hidden bg-zinc-50 p-6 text-zinc-900 dark:bg-zinc-950 dark:text-zinc-100"
      role="main"
      aria-label="CORTEX PIN sign-in"
    >
      <div
        className={cx(
          'absolute inset-0 overflow-hidden pointer-events-none transition-opacity duration-300',
          mounted ? 'opacity-100' : 'opacity-0',
        )}
        aria-hidden="true"
      >
        <div className="absolute left-1/2 top-0 h-[420px] w-[720px] -translate-x-1/2 rounded-full bg-emerald-500/[0.07] blur-3xl dark:bg-emerald-400/[0.06]" />
      </div>

      <div
        className={cx(
          'relative w-full max-w-sm transition-all duration-300',
          mounted ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-2',
        )}
      >
        <Card className="p-6 shadow-xl shadow-zinc-950/5 dark:shadow-black/30">
          <div className="mb-5 flex flex-col items-center text-center">
            <span className="grid h-12 w-12 place-items-center rounded-xl bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
              <KeyRound className="h-6 w-6" strokeWidth={1.75} />
            </span>
            <h1 className="mt-3 text-lg font-semibold tracking-tight text-zinc-900 dark:text-white">
              PIN Login
            </h1>
            <p className="mt-1 text-xs leading-relaxed text-zinc-500 dark:text-zinc-400">
              Enter your 4-digit PIN to access the Runtime Console.
            </p>
          </div>

          {error && (
            <div
              className="mb-4 flex items-start gap-2 rounded-lg border border-rose-300 bg-rose-50 px-3 py-2 text-xs text-rose-700 dark:border-rose-900 dark:bg-rose-950/40 dark:text-rose-300"
              role="alert"
            >
              <AlertTriangle className="mt-px h-3.5 w-3.5 shrink-0" strokeWidth={1.75} />
              <span className="leading-relaxed">{error}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4" noValidate={false}>
            <Field label="PIN" htmlFor="pin-input">
              <input
                id="pin-input"
                type="text"
                inputMode="numeric"
                pattern="[0-9]*"
                required
                minLength={4}
                maxLength={4}
                autoComplete="one-time-code"
                value={pin}
                onChange={(e) => setPin(e.target.value.replace(/\D/g, ''))}
                placeholder="••••"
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
                  Signing in...
                </>
              ) : (
                <>
                  <KeyRound className="h-4 w-4" strokeWidth={1.75} />
                  Sign In with PIN
                </>
              )}
            </Button>
          </form>

          <p className="mt-4 text-center text-[11px] leading-relaxed text-zinc-400 dark:text-zinc-500">
            Sessions last 7 days. CORTEX Harness · Agent Runtime Console.
          </p>
        </Card>
      </div>
    </div>
  );
}
