import fs from 'fs';

const html = fs.readFileSync('portsync-project/frontend/index.html', 'utf8');
const views = fs.readFileSync('portsync-project/frontend/js/views.js', 'utf8');
const actions = fs.readFileSync('portsync-project/frontend/js/actions.js', 'utf8');

const regex = /data-a=["']([^"']+)["']/g;
const usedActions = new Set();
let m;
while ((m = regex.exec(html)) !== null) usedActions.add(m[1]);
while ((m = regex.exec(views)) !== null) usedActions.add(m[1]);

const actRegex = /ACT\.([a-zA-Z0-9_]+)\s*=/g;
const definedActions = new Set();
while ((m = actRegex.exec(actions)) !== null) definedActions.add(m[1]);

console.log('Total used action names in HTML & views:', usedActions.size);
console.log('Total defined actions in actions.js:', definedActions.size);

const missing = [];
for (const a of usedActions) {
  if (!definedActions.has(a)) missing.push(a);
}
console.log('Missing actions:', missing);
