import assert from 'node:assert/strict';
import {
  PROCESS_PRESETS,
  generatePlcPidStCode,
  simulateClosedLoopStep,
  stepDiscretePid,
  tuneFromFopdt,
  tuneFromUltimate,
} from '../src/utils/pidTuner.ts';
import { buildPdfFromJpegPages } from '../src/utils/pidPdfReport.ts';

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

// 4b. Sub-zero Temperature Cooling Loop (Direct acting: 25°C -> -20°C & -40°C)
{
  const tempPreset = PROCESS_PRESETS.find((p) => p.id === 'temperature');
  assert.ok(tempPreset && tempPreset.pvMin <= -100, 'Temperature preset supports negative PV range');
  const tuned = tuneFromFopdt({
    gainK: tempPreset.gainK,
    deadTimeL: tempPreset.deadTimeL,
    timeConstT: tempPreset.timeConstT,
    controllerType: 'PID',
    rule: 'imc',
    lambdaFactor: 1.0,
  });

  for (const targetSp of [-20, -40]) {
    const coolSim = simulateClosedLoopStep({
      gainK: tempPreset.gainK,
      deadTimeL: tempPreset.deadTimeL,
      timeConstT: tempPreset.timeConstT,
      kp: tuned.kp,
      ti: tuned.ti,
      td: tuned.td,
      sampleTimeS: tempPreset.sampleTimeS,
      durationS: tempPreset.simDurationS,
      ambientPv: 25,
      setpoint: targetSp,
      disturbanceOpPct: 0,
      noiseAmpPct: 0,
      direction: 'direct',
    });
    assert.ok(
      Math.abs(coolSim.steadyStateError) <= 1.5,
      `Sub-zero cooling to ${targetSp}°C failed to converge: Ess=${coolSim.steadyStateError}`
    );
    assert.ok(
      coolSim.peakPv <= targetSp + 2,
      `Sub-zero cooling to ${targetSp}°C did not reach negative target: minPv=${coolSim.peakPv}`
    );
  }
}

// 5. PLC ST code generation sanity
{
  const st = generatePlcPidStCode({ kp: 1.5, ti: 12, td: 2, ts: 0.1, direction: 'reverse' });
  assert.ok(st.includes('rKp := 1.5;') && st.includes('LIMIT('), 'ST code contains expected lines');
}

// 6. PDF 1.4 multi-page binary structure & exact xref offset verification
{
  const dummyJpg1 = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0xff, 0xd9]);
  const dummyJpg2 = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0x11, 0x22, 0x33, 0xff, 0xd9]);
  const pdf = buildPdfFromJpegPages([
    { jpegBytes: dummyJpg1, widthPx: 1654, heightPx: 2339 },
    { jpegBytes: dummyJpg2, widthPx: 1654, heightPx: 2339 },
  ]);
  const text = Buffer.from(pdf).toString('latin1');
  assert.ok(text.startsWith('%PDF-1.4\n'), 'PDF header');
  assert.ok(text.includes('/Count 2'), '2 pages count');
  assert.ok(text.includes('/MediaBox [0 0 595.28 841.89]'), 'Exact A4 MediaBox');
  assert.ok(text.trimEnd().endsWith('%%EOF'), 'Ends with %%EOF');

  // Verify startxref points exactly to 'xref'
  const startxrefMatch = text.match(/startxref\n(\d+)\n%%EOF/);
  assert.ok(startxrefMatch, 'Has startxref offset');
  const xrefPos = Number(startxrefMatch[1]);
  assert.equal(text.slice(xrefPos, xrefPos + 4), 'xref', 'startxref points exactly to xref table');

  // Verify every object offset in xref points to exact "<id> 0 obj"
  const xrefBlock = text.slice(xrefPos);
  const lines = xrefBlock.split('\n');
  // lines[0]="xref", lines[1]="0 9", lines[2]="0000000000 65535 f ", lines[3..10] = obj 1..8
  for (let id = 1; id <= 8; id++) {
    const entry = lines[2 + id];
    const off = Number(entry.slice(0, 10));
    assert.equal(
      text.slice(off, off + `${id} 0 obj`.length),
      `${id} 0 obj`,
      `xref offset for object ${id} must match exact byte position`
    );
  }
}

console.log('ALL PID TUNER, SIMULATION & PDF BINARY TESTS PASSED!');
