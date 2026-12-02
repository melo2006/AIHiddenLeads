// @vitest-environment node
import { expect, test } from 'vitest';
import { demoPacingAction, DEMO_SAFETY_SECONDS, DEMO_SALES_POLICY, salesRecommendation } from '../../supabase/functions/_shared/demo-sales';
import { TRANSFER_ANNOUNCEMENT_RULE } from '../../supabase/functions/_shared/voice-config';
test('five-minute demo checkpoint is soft and occurs once', () => {
  expect(demoPacingAction(299, false)).toBeNull();
  expect(demoPacingAction(300, false)).toBe('checkpoint');
  expect(demoPacingAction(420, true)).toBeNull();
});
test('engaged demos have a fifteen-minute safety ceiling rather than five minutes', () => {
  expect(DEMO_SAFETY_SECONDS).toBe(900);
});
test('recommendations accept only the three purchasable plans', () => {
  expect(salesRecommendation('essentials')).toBe('essentials');
  expect(salesRecommendation('growth')).toBe('growth');
  expect(salesRecommendation('fullservice')).toBe('fullservice');
  expect(salesRecommendation('arbitrary')).toBeNull();
});
test('sales policy carries the TRANSFERS announcement rule (2026-12-02)', () => {
  expect(DEMO_SALES_POLICY).toContain(TRANSFER_ANNOUNCEMENT_RULE);
  expect(TRANSFER_ANNOUNCEMENT_RULE).toContain('TRANSFERS: You speak only while you are the active presenter');
  expect(TRANSFER_ANNOUNCEMENT_RULE).toContain('Never begin speaking if you are not the active presenter');
});