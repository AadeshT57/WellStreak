// Starts an in-memory MongoDB, seeds the demo accounts, then runs the API.
// Playwright supplies the port and client origin. The database disappears when this process exits.
import { spawn } from 'node:child_process';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const backendDir = join(dirname(fileURLToPath(import.meta.url)), '..', '..', 'backend');
const port = process.env.E2E_BACKEND_PORT || '5050';
const clientUrl = process.env.E2E_CLIENT_URL || 'http://localhost:5174';

const child = spawn(process.execPath, ['src/scripts/dev-memory.js'], {
  cwd: backendDir,
  stdio: 'inherit',
  env: {
    ...process.env,
    NODE_ENV: 'development',
    PORT: port,
    CLIENT_URL: clientUrl,
    EMAIL_PROVIDER: 'console',
    RELAX_RATE_LIMITS: 'true',
    GOOGLE_CLIENT_ID: '',
    GOOGLE_CLIENT_SECRET: '',
  },
});

const stop = () => child.kill('SIGTERM');
process.on('SIGINT', stop);
process.on('SIGTERM', stop);
child.on('exit', (code) => process.exit(code ?? 0));
