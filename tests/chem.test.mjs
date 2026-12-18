import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calculatePH,
  applyPhMeasurementError,
  applyVolumeMeasurementError,
  getIndicatorColor
} from '../js/chem.js';

test('염산(강산) 0.100 M 20.0 mL 적정의 교과서 pH 값 검증', () => {
  // 초기 pH: 0.100 M HCl -> pH = 1.00
  const ph0 = calculatePH({
    acidId: 'hcl',
    acidConcM: 0.1,
    acidVolumeMl: 20.0,
    titrantConcM: 0.1,
    titrantVolumeMl: 0
  });
  assert.ok(Math.abs(ph0 - 1.0) < 0.001, `초기 pH 기대 1.00, 실제 ${ph0}`);

  // 10.0 mL 첨가: [H+] = (2.0 - 1.0) / 30.0 = 0.03333 M -> pH = 1.477
  const ph10 = calculatePH({
    acidId: 'hcl',
    acidConcM: 0.1,
    acidVolumeMl: 20.0,
    titrantConcM: 0.1,
    titrantVolumeMl: 10.0
  });
  assert.ok(Math.abs(ph10 - 1.4771) < 0.002, `10 mL pH 기대 1.477, 실제 ${ph10}`);

  // 당량점 20.0 mL: 중성 pH = 7.00
  const ph20 = calculatePH({
    acidId: 'hcl',
    acidConcM: 0.1,
    acidVolumeMl: 20.0,
    titrantConcM: 0.1,
    titrantVolumeMl: 20.0
  });
  assert.ok(Math.abs(ph20 - 7.0) < 0.001, `당량점 pH 기대 7.00, 실제 ${ph20}`);

  // 과량 염기 30.0 mL: [OH-] = (3.0 - 2.0) / 50.0 = 0.020 M -> pH = 12.301
  const ph30 = calculatePH({
    acidId: 'hcl',
    acidConcM: 0.1,
    acidVolumeMl: 20.0,
    titrantConcM: 0.1,
    titrantVolumeMl: 30.0
  });
  assert.ok(Math.abs(ph30 - 12.301) < 0.002, `30 mL pH 기대 12.301, 실제 ${ph30}`);
});

test('아세트산(Ka = 1.8e-5) 0.100 M 20.0 mL 적정의 교과서 pH 값 검증', () => {
  // 초기 pH: 약 2.875
  const ph0 = calculatePH({
    acidId: 'acetic',
    acidConcM: 0.1,
    acidVolumeMl: 20.0,
    titrantConcM: 0.1,
    titrantVolumeMl: 0
  });
  assert.ok(Math.abs(ph0 - 2.875) < 0.005, `초기 pH 기대 ~2.875, 실제 ${ph0}`);

  // 반당량점 10.0 mL: pH ≈ pKa = 4.745
  const ph10 = calculatePH({
    acidId: 'acetic',
    acidConcM: 0.1,
    acidVolumeMl: 20.0,
    titrantConcM: 0.1,
    titrantVolumeMl: 10.0
  });
  assert.ok(Math.abs(ph10 - 4.745) < 0.01, `반당량점 pH 기대 ~4.745, 실제 ${ph10}`);

  // 당량점 20.0 mL: pH ≈ 8.722 (염기성)
  const ph20 = calculatePH({
    acidId: 'acetic',
    acidConcM: 0.1,
    acidVolumeMl: 20.0,
    titrantConcM: 0.1,
    titrantVolumeMl: 20.0
  });
  assert.ok(Math.abs(ph20 - 8.722) < 0.005, `당량점 pH 기대 ~8.722, 실제 ${ph20}`);
});

test('폼산(Ka = 1.8e-4) 0.100 M 20.0 mL 적정의 교과서 pH 값 검증', () => {
  // 초기 pH: [-Ka + sqrt(Ka^2 + 4*Ka*0.1)]/2 = 4.1535e-3 M -> pH = 2.382
  const ph0 = calculatePH({
    acidId: 'formic',
    acidConcM: 0.1,
    acidVolumeMl: 20.0,
    titrantConcM: 0.1,
    titrantVolumeMl: 0
  });
  assert.ok(Math.abs(ph0 - 2.382) < 0.005, `초기 pH 기대 ~2.382, 실제 ${ph0}`);

  // 반당량점 10.0 mL: 전하 균형식 기준 약 3.75~3.76 (pKa = 3.745에서 이온화 보정 포함)
  const ph10 = calculatePH({
    acidId: 'formic',
    acidConcM: 0.1,
    acidVolumeMl: 20.0,
    titrantConcM: 0.1,
    titrantVolumeMl: 10.0
  });
  assert.ok(Math.abs(ph10 - 3.75) < 0.015, `반당량점 pH 기대 ~3.75, 실제 ${ph10}`);

  // 당량점 20.0 mL: Kb = 5.556e-11, c = 0.050 M -> [OH-] = 1.667e-6 -> pH = 8.222
  const ph20 = calculatePH({
    acidId: 'formic',
    acidConcM: 0.1,
    acidVolumeMl: 20.0,
    titrantConcM: 0.1,
    titrantVolumeMl: 20.0
  });
  assert.ok(Math.abs(ph20 - 8.222) < 0.005, `당량점 pH 기대 ~8.222, 실제 ${ph20}`);
});

test('표준 용액 농도(0.050, 0.200 M)에 따른 당량점 부피 비례 검증', () => {
  // 0.100 M 산 20.0 mL를 0.200 M NaOH로 적정하면 당량점은 10.0 mL
  const phHalfVol = calculatePH({
    acidId: 'hcl',
    acidConcM: 0.1,
    acidVolumeMl: 20.0,
    titrantConcM: 0.2,
    titrantVolumeMl: 10.0
  });
  assert.ok(Math.abs(phHalfVol - 7.0) < 0.001);

  // 0.100 M 산 20.0 mL를 0.050 M NaOH로 적정하면 당량점은 40.0 mL
  const phDoubleVol = calculatePH({
    acidId: 'hcl',
    acidConcM: 0.1,
    acidVolumeMl: 20.0,
    titrantConcM: 0.05,
    titrantVolumeMl: 40.0
  });
  assert.ok(Math.abs(phDoubleVol - 7.0) < 0.001);
});

test('극희석 강산(1.0e-7 M HCl)에서 물의 자동 이온화 포함 전하 균형식 검증', () => {
  // 단순 공식 -log(1e-7) = 7.00이 아니라 물의 H+ 포함 ~6.79가 나와야 함
  const phDilute = calculatePH({
    acidId: 'hcl',
    acidConcM: 1.0e-7,
    acidVolumeMl: 20.0,
    titrantConcM: 0.1,
    titrantVolumeMl: 0
  });
  assert.ok(Math.abs(phDilute - 6.791) < 0.005, `극희석 HCl pH 기대 ~6.791, 실제 ${phDilute}`);
});

test('지시약 변색 범위와 측정 오차 범위 검증', () => {
  assert.equal(getIndicatorColor('methyl_orange', 2.5).label, '빨강');
  assert.equal(getIndicatorColor('methyl_orange', 3.8).label, '주황 (변색 구간)');
  assert.equal(getIndicatorColor('methyl_orange', 5.0).label, '노랑');

  assert.equal(getIndicatorColor('btb', 5.5).label, '노랑');
  assert.equal(getIndicatorColor('btb', 7.0).label, '초록 (변색 구간)');
  assert.equal(getIndicatorColor('btb', 8.0).label, '파랑');

  assert.equal(getIndicatorColor('phenolphthalein', 7.5).label, '무색');
  assert.equal(getIndicatorColor('phenolphthalein', 9.0).label, '연한 분홍 (변색 구간)');
  assert.equal(getIndicatorColor('phenolphthalein', 10.5).label, '진한 분홍');

  assert.equal(getIndicatorColor('none', 12.0).label, '무색');

  // 오차 꺼짐
  assert.equal(applyPhMeasurementError(7.0, false, () => 0.99), 7.0);
  assert.equal(applyVolumeMeasurementError(20.0, false, () => 0.99), 20.0);

  // 오차 켜짐 (±0.02 범위)
  assert.ok(Math.abs(applyPhMeasurementError(7.0, true, () => 0) - 6.98) < 1e-9);
  assert.ok(Math.abs(applyPhMeasurementError(7.0, true, () => 1) - 7.02) < 1e-9);
  assert.ok(Math.abs(applyVolumeMeasurementError(20.0, true, () => 0) - 19.98) < 1e-9);
  assert.ok(Math.abs(applyVolumeMeasurementError(20.0, true, () => 1) - 20.02) < 1e-9);
});
