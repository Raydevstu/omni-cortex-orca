import { getSetting, upsertSetting } from '@/lib/db';

type CircuitState = {
  failures: number;
  lastFailure: number;
  state: 'closed' | 'open' | 'half-open';
};

const THRESHOLD = 3;
const TIMEOUT_MS = 60_000; // 1 minute

async function getCircuit(provider: string): Promise<CircuitState> {
  const raw = await getSetting(`circuit_${provider}`);
  if (!raw) return { failures: 0, lastFailure: 0, state: 'closed' };
  try {
    return JSON.parse(raw);
  } catch {
    return { failures: 0, lastFailure: 0, state: 'closed' };
  }
}

async function setCircuit(provider: string, state: CircuitState) {
  await upsertSetting(`circuit_${provider}`, JSON.stringify(state));
}

export async function checkCircuit(provider: string): Promise<boolean> {
  const circuit = await getCircuit(provider);
  if (circuit.state === 'open') {
    if (Date.now() - circuit.lastFailure > TIMEOUT_MS) {
      circuit.state = 'half-open';
      circuit.failures = 0;
      await setCircuit(provider, circuit);
      return true; // Allow one test request
    }
    return false; // Circuit is open, reject
  }
  return true;
}

export async function recordSuccess(provider: string) {
  const circuit = await getCircuit(provider);
  circuit.failures = 0;
  circuit.state = 'closed';
  await setCircuit(provider, circuit);
}

export async function recordFailure(provider: string) {
  const circuit = await getCircuit(provider);
  circuit.failures += 1;
  circuit.lastFailure = Date.now();
  if (circuit.failures >= THRESHOLD) {
    circuit.state = 'open';
  }
  await setCircuit(provider, circuit);
}
