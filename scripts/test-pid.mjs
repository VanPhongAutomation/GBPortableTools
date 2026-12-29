import assert from 'node:assert/strict';
import {
  PROCESS_PRESETS,
  generatePlcPidStCode,
  simulateClosedLoopStep,
  stepDiscretePid,
  tuneFromFopdt,
  tuneFromUltimate,
} from '../src/utils/pidTuner.ts';

function assertClose(actual, expected, tol = 1e-2, label = '') {
  assert.ok(
    Math.abs(actual - expected) <= tol,
    `${label}: expected ${expected} ± ${tol}, got ${actual}`
  );
}

// 1. FOPDT Tuning Rules (Z-N, IMC, Cohen-Coon, Tyreus-Luyben)
{
  const zn = tuneFromFopdt({
    gainK: 1.5,
    deadTimeL: 4,
    timeConstT: 40,
    controllerType: 'PID',
    rule: 'zn',
  });
  assert.equal(zn.valid, true);
  assertClose(zn.kp, (1.2 * 40) / (1.5 * 4), 1e-4, 'ZN PID Kp');
  assertClose(zn.ti, 8, 1e-4, 'ZN PID Ti');
  assertClose(zn.td, 2, 1e-4, 'ZN PID Td');
  assertClose(zn.ki, zn.kp / zn.ti, 1e-5, 'Parallel Ki');
  assertClose(zn.kd, zn.kp * zn.td, 1e-5, 'Parallel Kd');
  assertClose(zn.pbPercent, 100 / zn.kp, 1e-4, 'PB%');
  assertClose(zn.resetRatePerMin, 60 / zn.ti, 1e-4, 'Reset rate');

  const imcPi = tuneFromFopdt({
    gainK: 0.9,
    deadTimeL: 0.3,
    timeConstT: 2.0,
    controllerType: 'PI',
    rule: 'imc',
    lambdaFactor: 1.0,
  });
  assert.equal(imcPi.valid, true);
  assert.equal(imcPi.td, 0);
  assert.ok(imcPi.kp > 0 && imcPi.ti > 0);

  const cc = tuneFromFopdt({
    gainK: 2,
    deadTimeL: 10,
    timeConstT: 20,
    controllerType: 'PID',
    rule: 'cohen-coon',
  });
  assert.equal(cc.valid, true);
  assert.ok(cc.kp > 0 && cc.ti > 0 && cc.td > 0);
}

// 2. Ultimate Gain Closed-Loop Tuning
{
  const classic = tuneFromUltimate({
    ku: 5,
    tu: 20,
    controllerType: 'PID',
    rule: 'zn-classic',
  });
  assertClose(classic.kp, 3.0, 1e-4, 'ZN Ku Kp');
  assertClose(classic.ti, 10.0, 1e-4, 'ZN Ku Ti');
  assertClose(classic.td, 2.5, 1e-4, 'ZN Ku Td');

  const noOver = tuneFromUltimate({
    ku: 5,
    tu: 20,
    controllerType: 'PID',
    rule: 'zn-no-overshoot',
  });
  assertClose(noOver.kp, 1.0, 1e-4, 'No overshoot Kp');
}

// 3. Discrete PID Stepper: No Derivative Kick on SP step + Anti-Windup Clamping
{
  const initState = { integralTerm: 0, prevPv: 50, dFiltered: 0, prevOp: 0 };
  // Step SP from 50 -> 100 while PV stays at 50: derivative term MUST be 0!
  const step1 = stepDiscretePid({
    sp: 100,
    pv: 50,
    kp: 2,
    ti: 10,
    td: 2,
    dt: 0.1,
    direction: 'reverse',
    state: initState,
  });
  assert.equal(step1.dTerm, 0, 'Derivative-on-PV must not kick on SP step');
  assert.equal(step1.op, 100, 'Clamped to 100%');
  assert.equal(step1.saturated, true);
  // Because output is already saturated high with positive error, anti-windup must hold integral at 0
  assert.equal(step1.iTerm, 0, 'Anti-windup must prevent integral windup when saturated');

  // Direct acting (cooling): SP=20, PV=30 => error = PV - SP = +10 => positive OP
  const cool = stepDiscretePid({
    sp: 20,
    pv: 30,
    kp: 3,
    ti: 0,
    td: 0,
    dt: 0.1,
    direction: 'direct',
    state: { integralTerm: 0, prevPv: 30, dFiltered: 0, prevOp: 0 },
  });
  assertClose(cool.op, 30, 1e-6, 'Direct acting cooling output');
}

// 4. All 5 Process Presets produce stable, accurate closed-loop step responses
for (const preset of PROCESS_PRESETS) {
  const tuned = tuneFromFopdt({
    gainK: preset.gainK,
    deadTimeL: preset.deadTimeL,
    timeConstT: preset.timeConstT,
    controllerType: preset.recommendedType,
    rule: preset.recommendedRule,
    lambdaFactor: preset.recommendedLambdaFactor,
  });
  assert.equal(tuned.valid, true, `Preset ${preset.id} valid tuning`);

  const sim = simulateClosedLoopStep({
    gainK: preset.gainK,
    deadTimeL: preset.deadTimeL,
    timeConstT: preset.timeConstT,
    kp: tuned.kp,
    ti: tuned.ti,
    td: tuned.td,
    sampleTimeS: preset.sampleTimeS,
    durationS: preset.simDurationS,
    ambientPv: preset.ambientPv,
    setpoint: preset.defaultSp,
    disturbanceOpPct: -10,
    noiseAmpPct: 0,
  });

  assert.ok(sim.points.length > 50, `Preset ${preset.id} generated points`);
  const tol = Math.max(0.5, Math.abs(preset.defaultSp - preset.ambientPv) * 0.04);
  assert.ok(
    Math.abs(sim.steadyStateError) <= tol,
    `Preset ${preset.id} steady-state error too high: ${sim.steadyStateError} (tol ${tol})`
  );
  assert.ok(
    sim.overshootPct < 20,
    `Preset ${preset.id} IMC overshoot too high: ${sim.overshootPct}%`
  );
}

// 5. PLC ST code generation sanity
{
  const st = generatePlcPidStCode({ kp: 1.5, ti: 12, td: 2, ts: 0.1, direction: 'reverse' });
  assert.ok(st.includes('rKp := 1.5;') && st.includes('LIMIT('), 'ST code contains expected lines');
}

console.log('ALL PID TUNER & SIMULATION TESTS PASSED!');
