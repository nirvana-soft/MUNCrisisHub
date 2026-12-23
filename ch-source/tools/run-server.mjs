// Local launcher used by start.cmd: runs server/server.mjs as a child process and reads
// console commands, so the server can be restarted without closing the window.
//   restart (rs)        stop the server and start it again
//   stop                stop the server, keep the launcher open
//   start               start the server if it is stopped
//   quit (exit, q)      stop the server and close the launcher
//   help                list commands
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import readline from 'node:readline';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SERVER = path.join(ROOT, 'server', 'server.mjs');
const PORT = process.env.PORT || '5180';

let child = null;
let quitting = false;

function banner() {
  console.log(`\n  Public site:  http://localhost:${PORT}/`);
  console.log(`  Manage site:  http://manage.localhost:${PORT}/`);
  console.log('  Commands: restart (rs) | stop | start | quit | help\n');
}

function start() {
  if (child) { console.log('[launcher] Server is already running.'); return; }
  // Same settings file as LHM uses (lhm.json nodeArgs): .env next to start.cmd, if present.
  const envFile = path.join(ROOT, '.env');
  const args = fs.existsSync(envFile) ? [`--env-file=${envFile}`, SERVER] : [SERVER];
  child = spawn(process.execPath, args, { cwd: ROOT, stdio: ['ignore', 'inherit', 'inherit'], env: { ...process.env, PORT } });
  const me = child;
  console.log(`[launcher] Server started (pid ${me.pid}).`);
  me.on('exit', (code, signal) => {
    if (child === me) child = null;
    if (quitting) return;
    if (me.expectedStop) return;
    console.log(`[launcher] Server exited (${signal || 'code ' + code}). Type "restart" to start it again.`);
  });
}

// Resolves once the current server process has exited (force-kills after 5 s).
function stop() {
  const me = child;
  if (!me) return Promise.resolve(false);
  me.expectedStop = true;
  return new Promise(resolve => {
    const timer = setTimeout(() => me.kill('SIGKILL'), 5000);
    me.once('exit', () => { clearTimeout(timer); console.log('[launcher] Server stopped.'); resolve(true); });
    me.kill();
  });
}

async function quit() {
  if (quitting) return;
  quitting = true;
  await stop();
  process.exit(0);
}

const rl = readline.createInterface({ input: process.stdin });
rl.on('line', async line => {
  const cmd = line.trim().toLowerCase();
  if (!cmd) return;
  if (cmd === 'restart' || cmd === 'rs') { await stop(); start(); banner(); }
  else if (cmd === 'stop') { if (!(await stop())) console.log('[launcher] Server is not running.'); }
  else if (cmd === 'start') { start(); banner(); }
  else if (cmd === 'quit' || cmd === 'exit' || cmd === 'q') await quit();
  else if (cmd === 'help' || cmd === '?') banner();
  else console.log(`[launcher] Unknown command "${cmd}". Type "help" for the list.`);
});
rl.on('close', quit);
process.on('SIGINT', quit);
process.on('SIGTERM', quit);

start();
banner();
