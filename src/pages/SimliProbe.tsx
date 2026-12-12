import { useEffect, useRef, useState } from "react";
import { SimliClient, LogLevel } from "simli-client";
import { supabase } from "@/integrations/supabase/client";

// TEMPORARY probe page (2026-12-11): starts ONE Simli session for Aspen's face
// with a token minted WITH the undocumented introAnimation:"wave" field (when
// Simli accepts it) and feeds silence, so we can watch whether she waves on
// session start. Delete together with the simli-probe edge function.
export default function SimliProbe() {
  const videoRef = useRef<HTMLVideoElement>(null);
  const audioRef = useRef<HTMLAudioElement>(null);
  const [lines, setLines] = useState<string[]>(["probe: mounting…"]);
  const [elapsed, setElapsed] = useState(0);
  const log = (s: string) => setLines((p) => [...p, s]);

  useEffect(() => {
    let client: SimliClient | null = null;
    let silenceTimer: ReturnType<typeof setInterval> | null = null;
    let tickTimer: ReturnType<typeof setInterval> | null = null;
    let stopped = false;
    (async () => {
      try {
        const { data, error } = await supabase.functions.invoke("simli-probe", { body: { passphrase: "probe-7f3ka9-wave" } });
        if (error || !data?.sessionToken) { log(`probe: token failed ${error ? String(error) : JSON.stringify(data)}`); return; }
        log(`probe: acceptedWithField=${String(data.acceptedWithField)} statusWith=${String(data.statusWith)}`);
        if (data.detailWith) log(`probe: detailWith=${String(data.detailWith)}`);
        client = new SimliClient(String(data.sessionToken), videoRef.current, audioRef.current, null, LogLevel.ERROR, "livekit");
        const t0 = Date.now();
        tickTimer = setInterval(() => setElapsed(Math.round((Date.now() - t0) / 100) / 10), 100);
        await client.start();
        log("probe: session started — feeding silence");
        let n = 0;
        silenceTimer = setInterval(() => {
          try { client?.sendAudioData(new Uint8Array(3200)); } catch { /* noop */ }
          if (++n >= 100 && silenceTimer) { clearInterval(silenceTimer); silenceTimer = null; log("probe: silence done"); }
        }, 100);
      } catch (e) {
        log(`probe: error ${e instanceof Error ? e.message : String(e)}`);
      }
    })();
    return () => {
      stopped = true;
      if (silenceTimer) clearInterval(silenceTimer);
      if (tickTimer) clearInterval(tickTimer);
      try { client?.stop(); } catch { /* noop */ }
      void stopped;
    };
  }, []);

  return (
    <div style={{ background: "#111", minHeight: "100vh", color: "#fff", padding: 16, fontFamily: "monospace" }}>
      <div style={{ fontSize: 40, marginBottom: 8 }}>{elapsed.toFixed(1)}s</div>
      <video ref={videoRef} autoPlay playsInline muted style={{ width: 640, height: 640, background: "#000", objectFit: "cover" }} />
      <audio ref={audioRef} muted />
      <pre style={{ whiteSpace: "pre-wrap", marginTop: 12 }}>{lines.join("\n")}</pre>
    </div>
  );
}
