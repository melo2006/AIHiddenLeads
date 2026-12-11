// PER-LEAD DEMO IDENTITY (2026-12-11 — Ron's Sara test on the EMD
// Serono client demo): a client-demo lead with its OWN demo agent
// (leads.demo_agent_id) is fronted by THAT agent's identity — name,
// voice and face — on every surface (gemini-session's installed
// composition, simli-avatar's token mint, the widget's preloaded
// name/portrait), instead of the global aspen-homepage snapshot.
// These tests pin the resolver's contract and the wiring:
//  - a draft fronting a DIFFERENT presenter (Sara) supplies the
//    identity fields it carries;
//  - a draft fronting the SAME person as the snapshot (Pro Car's
//    Aspen) earns NOTHING — the published snapshot stays the single
//    source of truth for her, so Pro Car composes byte-identically
//    even though its draft carries stale voice/face copies;
//  - fields the draft does not carry never erase the snapshot's.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  businessInstalledConfig,
  demoAgentIdentity,
} from '../../supabase/functions/_shared/voice-config';

const read = (rel: string) => readFileSync(new URL(rel, import.meta.url), 'utf8');

const SARA_FACE = 'f735e62c-dce7-4c0b-8e85-1c7e21774c45';
const ASPEN_FACE = 'ed8fedd9-6c86-4dc5-bb3a-017c06146efc';

// The live rows' identity fields (read from the database 2026-12-11):
// the EMD Serono demo agent draft, the Pro Car demo agent draft, and
// the published aspen-homepage snapshot both are resolved against.
const EMD_DRAFT = {
  name: 'Sara', voice: 'Leda', avatarPath: '',
  videoAvatar: { enabled: true, faceId: SARA_FACE, size: 160, shape: 'rounded', position: 'bottom-right' },
  transferPhone: '+19547706622', transferManagerName: '',
};
const PRO_CAR_DRAFT = {
  name: 'Aspen', voice: 'Leda', avatarPath: '',
  videoAvatar: { enabled: true, faceId: ASPEN_FACE, size: 160, shape: 'rounded', position: 'bottom-right' },
  transferPhone: '+19547706622', transferManagerName: '',
};
const SNAPSHOT = {
  name: 'Aspen', voice: 'Kore', avatarPath: '',
  videoAvatar: { enabled: true, faceId: ASPEN_FACE, size: 160, shape: 'rounded', position: 'bottom-right' },
};

describe('demoAgentIdentity — the per-lead identity resolver', () => {
  it('a different presenter (Sara) supplies name, voice and her enabled face', () => {
    const override = demoAgentIdentity(EMD_DRAFT, SNAPSHOT.name);
    expect(override).toEqual({
      name: 'Sara',
      voice: 'Leda',
      videoAvatar: EMD_DRAFT.videoAvatar,
    });
  });

  it('the same person as the snapshot (Pro Car’s Aspen) earns nothing', () => {
    expect(demoAgentIdentity(PRO_CAR_DRAFT, SNAPSHOT.name)).toBeNull();
  });

  it('no draft, a non-object draft, or a nameless draft earns nothing', () => {
    expect(demoAgentIdentity(null, 'Aspen')).toBeNull();
    expect(demoAgentIdentity(undefined, 'Aspen')).toBeNull();
    expect(demoAgentIdentity('Sara', 'Aspen')).toBeNull();
    expect(demoAgentIdentity({ voice: 'Leda' }, 'Aspen')).toBeNull();
    expect(demoAgentIdentity({ name: '  ' }, 'Aspen')).toBeNull();
  });

  it('fields the draft does not carry stay out of the override', () => {
    // No voice in the draft → no voice key (the snapshot's survives,
    // and gemini-session still applies the Aspen override path).
    expect(demoAgentIdentity({ name: 'Sara' }, 'Aspen')).toEqual({ name: 'Sara' });
    // An empty avatarPath never erases the snapshot's.
    expect(demoAgentIdentity({ name: 'Sara', avatarPath: '' }, 'Aspen')).toEqual({ name: 'Sara' });
    expect(demoAgentIdentity({ name: 'Sara', avatarPath: 'faces/sara.webp' }, 'Aspen'))
      .toEqual({ name: 'Sara', avatarPath: 'faces/sara.webp' });
  });

  it('a disabled or faceless videoAvatar never replaces an enabled one', () => {
    expect(demoAgentIdentity({ name: 'Sara', videoAvatar: { enabled: false, faceId: SARA_FACE } }, 'Aspen'))
      .toEqual({ name: 'Sara' });
    expect(demoAgentIdentity({ name: 'Sara', videoAvatar: { enabled: true, faceId: 'not-a-face' } }, 'Aspen'))
      .toEqual({ name: 'Sara' });
    expect(demoAgentIdentity({ name: 'Sara', videoAvatar: { enabled: true } }, 'Aspen'))
      .toEqual({ name: 'Sara' });
  });

  it('transfer fields are NOT identity fields and never ride along', () => {
    const override = demoAgentIdentity(EMD_DRAFT, SNAPSHOT.name);
    expect(override).not.toHaveProperty('transferPhone');
    expect(override).not.toHaveProperty('transferManagerName');
  });
});

describe('installed composition with the resolved identity', () => {
  const knowledge = 'EMD Serono — patient support.';

  it('EMD: the merged identity composes Sara / Leda / Sara’s face', () => {
    const identity = { ...SNAPSHOT, ...demoAgentIdentity(EMD_DRAFT, SNAPSHOT.name) };
    const config = businessInstalledConfig('EMD Serono', knowledge, identity, '', null);
    expect(config.name).toBe('Sara');
    expect(config.voice).toBe('Leda');
    expect((config.videoAvatar as { faceId?: string })?.faceId).toBe(SARA_FACE);
  });

  it('Pro Car: a null override leaves the snapshot composition untouched', () => {
    const override = demoAgentIdentity(PRO_CAR_DRAFT, SNAPSHOT.name);
    const identity = override ? { ...SNAPSHOT, ...override } : SNAPSHOT;
    const config = businessInstalledConfig('Pro Car Auto Body Shop', knowledge, identity, '', null);
    expect(config.name).toBe('Aspen');
    expect(config.voice).toBe('Kore');
    expect((config.videoAvatar as { faceId?: string })?.faceId).toBe(ASPEN_FACE);
  });
});

describe('wiring — every surface resolves the same per-lead identity', () => {
  it('gemini-session: installed arms compose from installedIdentity, resolved from the lead’s demo-agent draft', () => {
    const fn = read('../../supabase/functions/gemini-session/index.ts');
    expect(fn).toContain('demoAgentIdentity(demoAgent.draft, demoIdentity.name)');
    expect(fn).toContain('businessInstalledConfig(businessName,kbSlim.sessionKnowledge,installedIdentity,storedReceptionistGreeting(knowledge),installedTransferTarget)');
    expect(fn).toContain('businessLeanInstalledConfig(businessName,kbSlim.sessionKnowledge,installedIdentity,storedReceptionistGreeting(knowledge),installedTransferTarget)');
    // The demo (non-installed) arms still compose from the snapshot identity.
    expect(fn).toContain('businessDemoConfig(businessName,kbSlim.sessionKnowledge,demoIdentity)');
    // The Aspen persona-voice override never stomps a draft-supplied voice.
    expect(fn).toContain('if(!presenter && !demoAgentVoiceApplied)');
  });

  it('simli-avatar: a clientDemo + leadId mint resolves the lead’s demo-agent draft face', () => {
    const fn = read('../../supabase/functions/simli-avatar/index.ts');
    expect(fn).toContain('clientDemo: z.boolean().optional()');
    expect(fn).toContain("if (b.clientDemo === true && b.leadId)");
    expect(fn).toContain("select('demo_agent_id')");
    expect(fn).toContain('} else if (leadFaceId) {');
  });

  it('voice-agent-public: leadId mode serves the demo agent draft’s public identity', () => {
    const fn = read('../../supabase/functions/voice-agent-public/index.ts');
    expect(fn).toContain("searchParams.get('leadId')");
    expect(fn).toContain("select('demo_agent_id')");
    expect(fn).toContain('videoAvatar:normalizeVideoAvatar(dc.videoAvatar)');
  });

  it('the widget mint carries the lead pair the same way the session mint does', () => {
    const convo = read('../components/GeminiConversation.tsx');
    expect(convo).toContain('leadId={clientDemo ? leadId : undefined} clientDemo={clientDemo}');
    const simli = read('../components/SimliAvatar.tsx');
    expect(simli).toContain("...(clientDemo && leadId ? { leadId, clientDemo: true } : {})");
  });

  it('the demo widget preloads the lead identity on client routes, with the homepage fallback', () => {
    const widget = read('../components/landing/demo-results/AspenDemoWidget.tsx');
    expect(widget).toContain('preloadVoiceIdentity(undefined, chatProps.leadId)');
    const preload = read('../lib/voicePreload.ts');
    expect(preload).toContain('`?leadId=${leadId}`');
  });
});
