import { describe, expect, it, vi, beforeEach } from 'vitest';
const mocks = vi.hoisted(() => ({ invoke: vi.fn() }));
vi.mock('@/integrations/supabase/client', () => ({ supabase: { functions: { invoke: mocks.invoke } } }));
vi.mock('simli-client', () => ({ LogLevel: { ERROR: 0 }, SimliClient: class {} }));
vi.mock('@/lib/chromaKey', () => ({ startChromaKey: () => () => {}, chromaKeyProfileForPersona: () => undefined }));
import { FunctionsHttpError } from '@supabase/supabase-js';
import { sessionToken, VIDEO_SLOW } from '@/components/SimliAvatar';

const httpError = (status: number, error: string) => new FunctionsHttpError(new Response(JSON.stringify({ error }), { status }));

describe('video token request', () => {
  beforeEach(() => mocks.invoke.mockReset());
  it('retries once when the first request is aborted or dropped', async () => {
    mocks.invoke.mockResolvedValueOnce({ data: null, error: new Error('signal is aborted without reason') })
      .mockResolvedValueOnce({ data: { sessionToken: 'ok', chromaKey: true }, error: null });
    await expect(sessionToken({})).resolves.toEqual({ token: 'ok', chromaKey: true });
    expect(mocks.invoke).toHaveBeenCalledTimes(2);
  });
  it('surfaces the face the server resolved for the session (client demos key from it)', async () => {
    mocks.invoke.mockResolvedValueOnce({ data: { sessionToken: 'ok', chromaKey: true, faceId: 'f735e62c-dce7-4c0b-8e85-1c7e21774c45' }, error: null });
    await expect(sessionToken({ leadId: '8e5c4aff-3c98-4a15-bbe8-b6e3fc445c48', clientDemo: true })).resolves.toEqual({ token: 'ok', chromaKey: true, faceId: 'f735e62c-dce7-4c0b-8e85-1c7e21774c45' });
  });
  it('shows a retry message instead of a bare failure after two slow attempts', async () => {
    mocks.invoke.mockResolvedValue({ data: null, error: new Error('aborted') });
    await expect(sessionToken({})).rejects.toThrow(VIDEO_SLOW);
    expect(mocks.invoke).toHaveBeenCalledTimes(2);
  });
  it('does not retry a refusal such as a disabled avatar', async () => {
    mocks.invoke.mockResolvedValue({ data: null, error: httpError(404, 'Video avatar is not enabled') });
    await expect(sessionToken({})).rejects.toThrow('Video avatar is not enabled');
    expect(mocks.invoke).toHaveBeenCalledTimes(1);
  });
});
