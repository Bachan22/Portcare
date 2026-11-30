import fs from 'fs';

const viewsContent = fs.readFileSync('portsync-project/frontend/js/views.js', 'utf8');
const htmlContent = fs.readFileSync('portsync-project/frontend/index.html', 'utf8');
const actionsContent = fs.readFileSync('portsync-project/frontend/js/actions.js', 'utf8');

// 1. Extract all data-a attributes in views and html
const allDataA = new Set();
const dataARegex = /data-a=["']([^"']+)["']/g;
let match;
while ((match = dataARegex.exec(viewsContent)) !== null) allDataA.add(match[1]);
while ((match = dataARegex.exec(htmlContent)) !== null) allDataA.add(match[1]);

// 2. Extract all ACT.xxx handlers
const allACT = new Set();
const actRegex = /ACT\.([a-zA-Z0-9_]+)\s*=/g;
while ((match = actRegex.exec(actionsContent)) !== null) allACT.add(match[1]);

// 3. Extract all API calls in actions.js
const apiCalls = [];
const apiRegex = /API\.(get|post|delete|put|patch)\(["']([^"']+)["']/g;
while ((match = apiRegex.exec(actionsContent)) !== null) {
  apiCalls.push({ method: match[1].toUpperCase(), endpoint: match[2] });
}

console.log('--- ALL DATA-A IN HTML / VIEWS ---');
console.log(Array.from(allDataA).sort());

console.log('--- ALL DEFINED ACT HANDLERS ---');
console.log(Array.from(allACT).sort());

console.log('--- MISSING ACT HANDLERS ---');
for (const a of allDataA) {
  if (!allACT.has(a)) console.log('MISSING:', a);
}

console.log('--- API CALLS IN ACTIONS.JS ---');
console.log(apiCalls);
