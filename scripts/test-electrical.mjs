import assert from 'node:assert/strict';
import {
  SQRT3,
  calculateCableSizing,
  calculateCapacitorBank,
  calculateEnergyCost,
  calculateMotorSpeedTorque,
  calculatePower,
  calculateStarDelta,
  selectCircuitBreaker,
  solveOhmsLaw,
} from '../src/utils/electricalCalc.ts';

function assertClose(actual, expected, tol = 1e-2, label = '') {
  assert.ok(
    Math.abs(actual - expected) <= tol,
    `${label}: expected ${expected} ± ${tol}, got ${actual}`
  );
}

// 1. Power S, P, Q
{
  const r1 = calculatePower({
    system: '3ph',
    mode: 'from-ui',
    voltageV: 380,
    currentA: 20,
    pKw: 0,
    qKvar: 0,
    cosPhi: 0.85,
    efficiencyPct: 100,
  });
  assert.equal(r1.valid, true);
  assertClose(r1.sVa / 1000, (SQRT3 * 380 * 20) / 1000, 0.01, '3ph S kVA');
  assertClose(r1.pWatts / 1000, 11.189, 0.01, '3ph P kW');
  assertClose(r1.qVar / 1000, 6.934, 0.01, '3ph Q kVAr');
  assertClose(r1.angleDeg, 31.79, 0.05, '3ph phi deg');

  const r2 = calculatePower({
    system: '3ph',
    mode: 'from-p',
    voltageV: 380,
    currentA: 0,
    pKw: 11,
    qKvar: 0,
    cosPhi: 0.85,
    efficiencyPct: 90,
  });
  assertClose(r2.currentA, 21.845, 0.02, '3ph motor current');

  const r3 = calculatePower({
    system: '3ph',
    mode: 'from-pq',
    voltageV: 380,
    currentA: 0,
    pKw: 8,
    qKvar: 6,
    cosPhi: 0.85,
    efficiencyPct: 100,
  });
  assertClose(r3.sVa / 1000, 10, 0.01, 'PQ -> S');
  assertClose(r3.cosPhi, 0.8, 0.001, 'PQ -> cosPhi');

  const rDc = calculatePower({
    system: 'dc',
    mode: 'from-ui',
    voltageV: 24,
    currentA: 10,
    pKw: 0,
    qKvar: 0,
    cosPhi: 0.5,
    efficiencyPct: 100,
  });
  assertClose(rDc.pWatts, 240, 0.01, 'DC P');
  assert.equal(rDc.qVar, 0);
}

// 2. Star / Delta
{
  const star = calculateStarDelta({ connection: 'star', uLine: 380, iLine: 22, cosPhi: 0.85 });
  assertClose(star.uPhase, 219.39, 0.02, 'Star Up');
  assertClose(star.iPhase, 22, 0.001, 'Star Ip');
  assertClose(star.contactorMainDeltaA, 12.7, 0.02, 'KM Main/Delta');
  assertClose(star.contactorStarA, 7.33, 0.02, 'KM Star');

  const delta = calculateStarDelta({ connection: 'delta', uLine: 380, iLine: 22, cosPhi: 0.85 });
  assertClose(delta.uPhase, 380, 0.001, 'Delta Up');
  assertClose(delta.iPhase, 12.7, 0.02, 'Delta Ip');
}

// 3. Cable Sizing & Voltage Drop
{
  const c1 = calculateCableSizing({
    system: '3ph',
    currentA: 32,
    voltageV: 380,
    lengthM: 50,
    cosPhi: 0.85,
    maxDropPct: 3,
    material: 'cu',
    insulation: 'pvc70',
    ambientFactor: 1.0,
    groupFactor: 1.0,
  });
  assert.equal(c1.valid, true);
  assert.equal(c1.recommendedMm2, 6, '32A 3ph 50m -> 6mm2 Cu PVC');
  assert.equal(c1.dropOk, true);
  assert.ok(c1.actualDropPct < 3, 'drop < 3%');

  // Long 1-phase run where voltage drop governs over ampacity
  const c2 = calculateCableSizing({
    system: '1ph',
    currentA: 20,
    voltageV: 220,
    lengthM: 100,
    cosPhi: 0.9,
    maxDropPct: 3,
    material: 'cu',
    insulation: 'pvc70',
    ambientFactor: 1.0,
    groupFactor: 1.0,
  });
  assert.equal(c2.valid, true);
  assert.ok(c2.recommendedMm2 >= 16, `Long 100m 1ph run needs >=16mm2, got ${c2.recommendedMm2}`);
  assert.ok(c2.actualDropPct <= 3, 'Long run actualDropPct <= 3%');
}

// 4. CB Selection by Load Type
{
  const cbRes = selectCircuitBreaker({ system: '1ph', loadCurrentA: 16, loadType: 'resistive' });
  assert.equal(cbRes.selectedRatingA, 20);
  assert.equal(cbRes.breakerType, 'MCB');

  const cbDol = selectCircuitBreaker({ system: '3ph', loadCurrentA: 22, loadType: 'inductive-dol' });
  assert.equal(cbDol.selectedRatingA, 40);

  const cbVfd = selectCircuitBreaker({ system: '3ph', loadCurrentA: 22, loadType: 'inductive-vfd' });
  assert.equal(cbVfd.selectedRatingA, 32);

  const cbCap = selectCircuitBreaker({ system: '3ph', loadCurrentA: 50, loadType: 'capacitive' });
  assert.equal(cbCap.selectedRatingA, 80);
  assert.equal(cbCap.breakerType, 'MCCB');
}

// 5. Electrician Extras
{
  const cap = calculateCapacitorBank({
    pKw: 100,
    cosPhi1: 0.72,
    cosPhi2: 0.95,
    voltageV: 380,
    freqHz: 50,
  });
  assert.equal(cap.valid, true);
  assertClose(cap.qRequiredKvar, 63.51, 0.1, 'Capacitor bank kVAr');
  assertClose(cap.lineLossReductionPct, 42.56, 0.1, 'Line loss reduction %');

  const ohmUR = solveOhmsLaw('ur', 24, 120);
  assertClose(ohmUR.i, 0.2, 1e-6, 'Ohm I');
  assertClose(ohmUR.p, 4.8, 1e-6, 'Ohm P');
  const ohmRP = solveOhmsLaw('rp', 120, 4.8);
  assertClose(ohmRP.u, 24, 1e-6, 'Ohm U from R,P');

  const mot = calculateMotorSpeedTorque({ freqHz: 50, poles: 4, slipPct: 3.5, powerKw: 7.5 });
  assertClose(mot.syncRpm, 1500, 0.01, 'Motor sync RPM');
  assertClose(mot.actualRpm, 1447.5, 0.01, 'Motor actual RPM');
  assertClose(mot.torqueNm, 49.48, 0.05, 'Motor torque Nm');

  const en = calculateEnergyCost({
    powerKw: 2.2,
    hoursPerDay: 8,
    daysPerMonth: 26,
    unitPriceVnd: 2500,
  });
  assertClose(en.kwhPerMonth, 457.6, 0.01, 'Energy kWh/month');
  assertClose(en.costPerMonth, 1144000, 1, 'Energy cost/month');
}

console.log('ALL ELECTRICAL FORMULA TESTS PASSED!');
