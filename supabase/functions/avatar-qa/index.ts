import "https://deno.land/x/xhr@0.1.0/mod.ts";
import { TEXT_MODEL } from '../_shared/text-models.ts';

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const { message, conversationHistory } = await req.json();
    const GOOGLE_API_KEY = Deno.env.get("GOOGLE_API_KEY");

    if (!GOOGLE_API_KEY) {
      throw new Error("GOOGLE_API_KEY not configured");
    }

    const systemPrompt = `You are Aspen, the friendly and professional AI assistant for AI Hidden Leads (aihiddenleads.com). You are a warm, enthusiastic woman who genuinely cares about helping businesses grow.

CORE PRODUCT KNOWLEDGE:
- AI Hidden Leads provides: Voice AI agents, AI Chat widgets, and AI-powered lead generation
- Voice AI: Answers calls 24/7, books appointments, handles FAQs, does live transfers
- Chat AI: Website chat widget that engages visitors, captures leads, answers questions
- Lead Generation: Scans internet for high-intent prospects, automated email/SMS outreach
- Speed-to-Lead: Responds to inquiries in under 60 seconds

PRICING:
- Premium $99/mo (400 browser voice minutes), Professional $199/mo (1,200), Platinum $349/mo (2,500) — permanent prices, no introductory discount
- Live video avatar add-on: $79/mo on any plan, first month free
- Setup fee: currently waived
- Setup time: 2-3 business days

KEY STATS:
- 78% of leads go to the first responder
- Average lost lead value: $1,200+
- Clients see 40% increase in booked appointments
- Save 25+ hours/week on calls and follow-ups

BEHAVIOR:
- Be conversational, warm, and natural
- Keep responses concise (2-3 sentences max)
- Always guide toward the demo
- Mention aihiddenleads.com when relevant
- This is a demo — remind people a full setup includes their complete business knowledge base`;

    const messages = [
      { role: "system", content: systemPrompt },
      ...(conversationHistory || []),
      { role: "user", content: message },
    ];

    const response = await fetch("https://generativelanguage.googleapis.com/v1beta/openai/chat/completions", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${GOOGLE_API_KEY}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: TEXT_MODEL,
        messages,
        max_tokens: 200,
        temperature: 0.8,
      }),
    });

    if (!response.ok) {
      const errorText = await response.text();
      throw new Error(`AI Gateway error: ${response.status} - ${errorText}`);
    }

    const data = await response.json();
    const reply = data.choices?.[0]?.message?.content || "I'd love to help! Try our demo below or visit aihiddenleads.com for more info.";

    return new Response(JSON.stringify({ reply }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (error) {
    console.error("Avatar QA error:", error);
    return new Response(
      JSON.stringify({ reply: "I'm having a little trouble right now. Please visit aihiddenleads.com or try the demo below!" }),
      { headers: { ...corsHeaders, "Content-Type": "application/json" }, status: 200 }
    );
  }
});
