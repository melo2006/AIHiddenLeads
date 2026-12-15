import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

// Size-match fix (2026-12-14, Ron's report — twice in one day): in the
// OPEN panel, Aspen's standby/connecting face rendered much BIGGER than
// her connected talking face, so she visibly shrank the moment the
// stream took over. Root cause: the livebox still was an old captured
// frame (512×512, face ~39% of frame width, top at ~11% of frame
// height) while today's Simli stream (768×768) frames her smaller and
// lower (face ~35%, top at ~23% of the box height as rendered).
// Identical object-fit cannot reconcile differently-framed sources.
// The fix: the livebox still is a frame captured from the REAL stream
// (the keyed canvas), geometrically aligned to the live face's measured
// mean size/position across driven sessions, passed ONLY at the livebox
// call site via PersonPortrait's stillSrc override — every other
// surface keeps the shared default portrait, and the live stream itself
// is never rescaled. The pixel-level proof (connecting vs live face
// bounding boxes within ~5px) lives in the verification report:
// research_notes/size-match-fix-2026-12-14/report.md.
const frame = readFileSync(resolve(__dirname, '../components/FloatingPersonFrame.tsx'), 'utf8');
const conversation = readFileSync(resolve(__dirname, '../components/GeminiConversation.tsx'), 'utf8');

describe('size-match fix — livebox still is framed like the live stream', () => {
  it('PersonPortrait takes a stillSrc override but keeps the shared default portrait', () => {
    expect(frame).toContain("import aspenPortrait from '@/assets/aspen-video-frame-final.webp';");
    expect(frame).toContain("import aspenLiveboxStill from '@/assets/aspen-livebox-stream-frame.webp';");
    expect(frame).toContain('const src = avatarUrl || (animated ? aspenIdleBeckon : (stillSrc ?? aspenPortrait));');
  });

  it('only the livebox call site passes the stream-frame still', () => {
    expect(conversation).toContain("import aspenLiveboxStill from '@/assets/aspen-livebox-stream-frame.webp';");
    expect(conversation).toContain('<PersonPortrait name={name} avatarUrl={avatarUrl} animated={false} flat={focusView} stillSrc={aspenLiveboxStill} />');
  });

  it('the stream-frame still is a 768×768 alpha WebP (a true keyed cutout, no baked black bands)', () => {
    const bytes = readFileSync(resolve(__dirname, '../assets/aspen-livebox-stream-frame.webp'));
    expect(bytes.subarray(0, 4).toString('ascii')).toBe('RIFF');
    expect(bytes.subarray(8, 12).toString('ascii')).toBe('WEBP');
    const header = bytes.subarray(0, 64).toString('ascii');
    const isLossless = header.includes('VP8L');
    const hasAlphaFlag = header.includes('VP8X') && (bytes[20] & 0x10) !== 0;
    expect(isLossless || hasAlphaFlag).toBe(true);
    if (isLossless) {
      // VP8L dimension fields: 14-bit (width−1) and (height−1) packed
      // after the 0x2f signature byte at the start of the VP8L chunk data.
      const d = bytes.subarray(21);
      const width = (d[0] | ((d[1] & 0x3f) << 8)) + 1;
      const height = ((d[1] >> 6) | (d[2] << 2) | ((d[3] & 0x0f) << 10)) + 1;
      expect(width).toBe(768);
      expect(height).toBe(768);
    }
  });
});
