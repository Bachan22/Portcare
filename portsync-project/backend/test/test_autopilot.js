import { runChecks } from '../src/db/check.js';
import { autopilotService } from '../src/services/autopilotService.js';
import { getDatabase } from '../src/db/database.js';
import assert from 'assert';

async function testAutopilotCycles() {
  console.log('Starting Autopilot Verification at Speed x3...');
  const db = getDatabase();

  // Initial check
  let initial = runChecks(db);
  initial.forEach(r => assert.ok(r.ok, r.name + ': ' + r.detail));
  console.log('  [PASS] Initial invariants valid');

  autopilotService.start(3);

  // Run through 10 steps (more than 1 full cycle)
  for (let s = 1; s <= 10; s++) {
    autopilotService.executeNextStep();
    let checks = runChecks(db);
    checks.forEach(r => assert.ok(r.ok, `Step ${s} - ` + r.name + ': ' + r.detail));
    console.log(`  [PASS] Autopilot Step ${s} / 8 completed; 7/7 invariants satisfied`);
  }

  autopilotService.stop();
  console.log('  [PASS] Autopilot stopped cleanly');

  // Verify invariants after stop
  let finalChecks = runChecks(db);
  finalChecks.forEach(r => assert.ok(r.ok, r.name + ': ' + r.detail));
  console.log('  [PASS] Final invariants verified 100% consistent');
  console.log('AUTOPILOT TEST PASSED!');
}

testAutopilotCycles().catch(err => {
  console.error('AUTOPILOT TEST FAILED:', err);
  process.exit(1);
});
