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
// (the keyed canvas), passed ONLY at the livebox call site via
// PersonPortrait's stillSrc override — every other surface keeps the
// shared default portrait, and the live stream itself is never
// rescaled. Round 2 (same day, Ron's "still jumping" verdict on the
// first version): the round-1 asset had been geometrically RE-ALIGNED
// to a grounding-measured live pool, and that transform itself was the
// residual jump — pooled production sessions measured with a
// deterministic skin-mass instrument put the live face ~28–30
// thousandths of the box bigger, higher and more centred than the
// re-aligned still on every metric, while the UNTRANSFORMED captured
// frame matches the pooled live mean to ~2 thousandths (~0.6px). The
// shipped asset is therefore the raw captured frame, no transform.
// The pixel-level proof (connecting vs live face bounding boxes
// within ~5px at both phone viewport classes) lives in the
// verification report: research_notes/size-match-fix-2026-12-14/report.md.
const frame = readFileSync(resolve(__dirname, '../components/FloatingPersonFrame.tsx'), 'utf8');
const conversation = readFileSync(resolve(__dirname, '../components/GeminiConversation.tsx'), 'utf8');

describe('size-match fix — livebox still is framed like the live stream', () => {
  it('PersonPortrait takes a stillSrc override but keeps the shared default portrait', () => {
    expect(frame).toContain("import aspenPortrait from '@/assets/aspen-video-frame-final.webp';");
    expect(frame).toContain("import aspenLiveboxStill from '@/assets/aspen-livebox-stream-frame.webp';");
    expect(frame).toContain('const src = animated ? (avatarUrl || aspenIdleBeckon) : (stillSrc ?? avatarUrl ?? aspenPortrait);');
  });

  it('only the livebox call site passes the stream-frame still', () => {
    expect(conversation).toContain("import aspenLiveboxStill from '@/assets/aspen-livebox-stream-frame.webp';");
    expect(conversation).toContain('<PersonPortrait name={name} avatarUrl={avatarUrl} animated={false} flat={focusView} stillSrc={liveboxStillSrc} />');
    expect(conversation).toContain('const liveboxStillSrc = !avatarUrl ? aspenLiveboxStill : ((activeVideoAvatar ?? videoAvatar)?.faceId === PERSONAS.frank.faceId ? frankLiveboxStill : undefined);');
  });

  // Frank / Palmetto (2026-12-16, Ron's phone report): the same
  // defect on the client demo — Frank's waiting portrait (a tight
  // cutout, face ~68% of frame height) rendered far bigger than his
  // connected Simli frame, so he shrank the moment the session
  // connected. The fix mirrors the homepage approach: a stream-
  // framed still for Frank's face, selected by face id at BOTH
  // waiting surfaces (voice consent + livebox); other tenant faces
  // keep their portraits. His still is the cutout re-composited at
  // the stream geometry measured from Aspen's captured stream frame
  // (uniform scale 1.154 from the face-height and inter-eye ratios;
  // face centre aligned — re-measured after compositing: head top
  // 107 vs the stream frame's 102, chin 598 vs 587, inter-eye 140 vs
  // 138, all in thousandths of frame).
  it('Frank gets a stream-matched still at the waiting surfaces, gated on his face id', () => {
    expect(conversation).toContain("import frankLiveboxStill from '@/assets/frank-livebox-stream-frame.webp';");
    expect(conversation).toContain('const frankStillSrc = avatarUrl && videoAvatar?.faceId === PERSONAS.frank.faceId ? frankLiveboxStill : undefined;');
    expect(conversation).toContain('<PersonPortrait name={name} avatarUrl={avatarUrl} animated={false} nameLabel flat stillSrc={frankStillSrc} />');
  });

  it('the Frank stream-frame still is a 768×768 alpha WebP like Aspen\'s', () => {
    const bytes = readFileSync(resolve(__dirname, '../assets/frank-livebox-stream-frame.webp'));
    expect(bytes.subarray(0, 4).toString('ascii')).toBe('RIFF');
    expect(bytes.subarray(8, 12).toString('ascii')).toBe('WEBP');
    const header = bytes.subarray(0, 64).toString('ascii');
    const isLossless = header.includes('VP8L');
    const hasAlphaFlag = header.includes('VP8X') && (bytes[20] & 0x10) !== 0;
    expect(isLossless || hasAlphaFlag).toBe(true);
    if (isLossless) {
      const d = bytes.subarray(21);
      const width = (d[0] | ((d[1] & 0x3f) << 8)) + 1;
      const height = ((d[1] >> 6) | (d[2] << 2) | ((d[3] & 0x0f) << 10)) + 1;
      expect(width).toBe(768);
      expect(height).toBe(768);
    }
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
