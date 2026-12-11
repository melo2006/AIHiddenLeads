import { corsHeaders } from 'npm:@supabase/supabase-js@2/cors';
import { createClient } from 'npm:@supabase/supabase-js@2';
import { normalizeTheme } from '../_shared/widget-theme.ts';
import { resolveDemoShare } from '../_shared/demo-share.ts';
import { normalizeVideoAvatar } from '../_shared/video-avatar.ts';
Deno.serve(async req=>{
 if(req.method==='OPTIONS') return new Response('ok',{headers:corsHeaders});
 const json=(data:unknown,status=200)=>new Response(JSON.stringify(data),{status,headers:{...corsHeaders,'Content-Type':'application/json'}});
 if(req.method!=='GET')return json({error:'GET required'},405);
 const db=createClient(Deno.env.get('SUPABASE_URL')||'',Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')||'');
 const share=new URL(req.url).searchParams.get('share');
 if(share){const agent=await resolveDemoShare(db,share);if(!agent)return json({error:'This demo link has expired or was turned off.'},404);const c=agent.draft as Record<string,unknown>;let avatarUrl='';if(c.avatarPath){const {data}=await db.storage.from('lead-uploads').createSignedUrl(String(c.avatarPath),3600);avatarUrl=data?.signedUrl||'';}
  // Public-safe fields only: no prompts, sources, contacts, transfer numbers or other tenants.
  return json({name:c.name,businessName:c.businessName,websiteUrl:c.websiteUrl||'',industry:c.industry||'',greeting:c.greeting||'',previewScreenshot:c.previewScreenshot||'',launcherLabel:c.launcherLabel||'Ask Aspen',launcherCorner:c.launcherCorner||'bottom-right',theme:normalizeTheme(c.theme),avatarUrl,videoAvatar:normalizeVideoAvatar(c.videoAvatar)});}
 // PER-LEAD DEMO IDENTITY (2026-12-11): a client-demo page preloads
 // the identity of the LEAD'S OWN demo agent (leads.demo_agent_id),
 // read from that agent's DRAFT — the same record gemini-session
 // composes installed sessions from and simli-avatar resolves the
 // face from — so the widget's name, portrait and video settings
 // match the person fronting the demo (Sara for EMD Serono, not the
 // homepage Aspen). A lead with no demo agent (or no draft) 404s
 // and the client keeps the homepage identity, exactly as before.
 // Public-safe fields only, the same set the agentId path returns:
 // no prompts, sources, contacts, transfer numbers or other tenants.
 const leadId=new URL(req.url).searchParams.get('leadId');
 if(leadId){
  if(!/^[0-9a-f-]{36}$/i.test(leadId))return json({error:'Invalid lead'},400);
  const {data:lead}=await db.from('leads').select('demo_agent_id').eq('id',leadId).maybeSingle();
  if(!lead?.demo_agent_id)return json({error:'Agent not published'},404);
  const {data:demoAgent}=await db.from('voice_agents').select('id,draft').eq('id',lead.demo_agent_id).maybeSingle();
  const dc=demoAgent?.draft as Record<string,unknown>|undefined;
  if(!demoAgent || !dc)return json({error:'Agent not published'},404);
  let leadAvatarUrl='';if(dc.avatarPath){const {data}=await db.storage.from('lead-uploads').createSignedUrl(String(dc.avatarPath),3600);leadAvatarUrl=data?.signedUrl||'';}
  return json({id:demoAgent.id,name:dc.name,businessName:dc.businessName,avatarUrl:leadAvatarUrl,theme:normalizeTheme(dc.theme),videoAvatar:normalizeVideoAvatar(dc.videoAvatar)});
 }
 const id=new URL(req.url).searchParams.get('agentId');
 if(id&&!/^[a-z0-9]+(?:-[a-z0-9]+)*$/i.test(id))return json({error:'Invalid agent'},400);
 let query=db.from('voice_agents').select('id,published');query=id?query.eq(/^[0-9a-f-]{36}$/i.test(id)?'id':'slug',id):query.eq('slug','aspen-homepage');
 const {data:agent}=await query.maybeSingle();if(!agent?.published)return json({error:'Agent not published'},404);
 const c=agent.published as Record<string,unknown>;
 let avatarUrl='';if(c.avatarPath){const {data}=await db.storage.from('lead-uploads').createSignedUrl(String(c.avatarPath),3600);avatarUrl=data?.signedUrl||'';}
 return json({id:agent.id,name:c.name,businessName:c.businessName,avatarUrl,theme:normalizeTheme(c.theme),videoAvatar:normalizeVideoAvatar(c.videoAvatar)});
});