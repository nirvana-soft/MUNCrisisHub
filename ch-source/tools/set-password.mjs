// Set (or reset) an account password from the command line. Stop the server first,
// or restart it afterwards, because the running server keeps accounts in memory.
// Usage: node tools/set-password.mjs <username> [--admin]
import readline from 'node:readline';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { hashPassword } from '../server/auth.mjs';

const file = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'data', 'accounts.json');
const accounts = JSON.parse(fs.readFileSync(file, 'utf8'));
const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
const ask = q => new Promise(r => rl.question(q, r));

let username = process.argv[2];
if (!username) {
  console.log('Accounts: ' + accounts.users.map(u => `${u.username} (${u.role}${u.password ? '' : ', no password'})`).join(', '));
  username = (await ask('Username: ')).trim();
}
let user = accounts.users.find(u => u.username.toLowerCase() === username.toLowerCase());
if (!user) {
  const create = (await ask(`No account named "${username}". Create it? (y/N) `)).trim().toLowerCase();
  if (create !== 'y') { rl.close(); process.exit(1); }
  user = { id: accounts.nextUserId++, username, role: process.argv.includes('--admin') ? 'SiteAdmin' : 'User', password: null };
  accounts.users.push(user);
}
const pw = await ask('New password (min 8 characters, shown while typing): ');
rl.close();
if (pw.length < 8) { console.error('Password too short. Nothing was changed.'); process.exit(1); }
user.password = hashPassword(pw);
if (process.argv.includes('--admin')) user.role = 'SiteAdmin';
const tmp = file + '.tmp';
fs.writeFileSync(tmp, JSON.stringify(accounts, null, 2) + '\n');
fs.renameSync(tmp, file);
console.log(`Password saved for ${user.username} (${user.role}). Restart the server if it is running.`);
