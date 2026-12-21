import { NextResponse } from 'next/server';
import {
  answerSeekerTurn,
  buildSeekerContext,
  type SeekerEvidence,
} from '@/whatsmedi/medcaregpt/seeker-turn';
import { requireAuthenticatedSeeker } from '@/lib/auth/seeker';
import { toErrorResponse } from '@/lib/auth/account';
import { supabaseAdmin } from '@/lib/flows/admin-client';
import { getSeekerContinuitySnapshot } from '@/whatsmedi/carenetwork/seeker-continuity-service';
import { routeQuestion } from '@/whatsmedi/medcaregpt/question-routing';
type Body = {
  aiConsent?: boolean;
  approvedProvider?: string;
  conversation_id?: string;
  message?: string;
  idempotency_key?: string;
};
export async function POST(request: Request) {
  try {
    if (
      request.headers.get('origin') !==
      new URL(process.env.NEXT_PUBLIC_SITE_URL || request.url).origin
    )
      return NextResponse.json({ error: 'Use the signed-in care workspace' }, { status: 403 });
    const seeker = await requireAuthenticatedSeeker();
    const body = (await request.json().catch(() => null)) as Body;
    if (
      !body ||
      typeof body.message !== 'string' ||
      body.message.length > 2000 ||
      typeof body.idempotency_key !== 'string' ||
      body.idempotency_key.length > 200 ||
      (body.conversation_id !== undefined && typeof body.conversation_id !== 'string')
    )
      return NextResponse.json({ error: 'Invalid question' }, { status: 400 });
    if (!body.message?.trim() || !body.idempotency_key || body.idempotency_key.length < 8)
      return NextResponse.json(
        { error: 'message and idempotency_key are required' },
        { status: 400 }
      );
    const db = supabaseAdmin();
    let conversationId = body.conversation_id;
    if (conversationId) {
      const owner = await db
        .from('whatsmedi_seeker_conversations')
        .select('id')
        .eq('id', conversationId)
        .eq('account_id', seeker.accountId)
        .eq('person_id', seeker.personId)
        .eq('auth_user_id', seeker.authUserId)
        .maybeSingle();
      if (owner.error || !owner.data)
        return NextResponse.json({ error: 'Conversation not found' }, { status: 404 });
    } else {
      const existing = await db
        .from('whatsmedi_seeker_conversations')
        .select('id')
        .eq('account_id', seeker.accountId)
        .eq('person_id', seeker.personId)
        .eq('auth_user_id', seeker.authUserId)
        .eq('status', 'open')
        .maybeSingle();
      if (existing.error) throw existing.error;
      if (existing.data) conversationId = existing.data.id;
      else {
        const created = await db
          .from('whatsmedi_seeker_conversations')
          .insert({
            account_id: seeker.accountId,
            person_id: seeker.personId,
            auth_user_id: seeker.authUserId,
          })
          .select('id')
          .single();
        if (created.error || !created.data)
          throw created.error ?? new Error('conversation create failed');
        conversationId = created.data.id;
      }
    }
    const prior = await db
      .from('whatsmedi_seeker_turns')
      .select('id,content')
      .eq('conversation_id', conversationId)
      .eq('role', 'user')
      .eq('idempotency_key', body.idempotency_key)
      .maybeSingle();
    if (prior.error) throw prior.error;
    if (prior.data && prior.data.content !== body.message.trim())
      return NextResponse.json(
        { error: 'This request belongs to another message' },
        { status: 409 }
      );
    const replay = prior.data
      ? await db
          .from('whatsmedi_seeker_turns')
          .select('*')
          .eq('conversation_id', conversationId)
          .eq('role', 'assistant')
          .eq('idempotency_key', body.idempotency_key)
          .maybeSingle()
      : { data: null, error: null };
    if (replay.error) throw replay.error;
    if (prior.data && replay.data)
      return NextResponse.json({
        conversation_id: conversationId,
        user_turn_id: prior.data.id,
        assistant_turn_id: replay.data.id,
        response: replay.data.content,
        replayed: true,
      });
    const userTurn = prior.data
      ? { data: prior.data, error: null }
      : await db
          .from('whatsmedi_seeker_turns')
          .insert({
            conversation_id: conversationId,
            role: 'user',
            content: body.message.trim(),
            idempotency_key: body.idempotency_key,
          })
          .select('id')
          .single();
    if (userTurn.error || !userTurn.data) throw userTurn.error ?? new Error('user turn failed');
    const routed = await routeQuestion(
      body.message,
      seeker,
      body.aiConsent === true,
      body.approvedProvider
    );
    if (!routed.question) {
      const reply = routed.reply ?? 'Choose a guided question.';
      const saved = await db
        .from('whatsmedi_seeker_turns')
        .insert({
          conversation_id: conversationId,
          role: 'assistant',
          content: reply,
          idempotency_key: body.idempotency_key,
          grounded: false,
          safety_result: routed.handoff ? 'handoff' : 'safe',
        })
        .select('id')
        .single();
      if (saved.error || !saved.data) throw new Error('Could not save answer');
      return NextResponse.json({
        conversation_id: conversationId,
        user_turn_id: userTurn.data.id,
        assistant_turn_id: saved.data.id,
        response: reply,
        grounded: false,
      });
    }
    const question = routed.question;
    const continuity = await getSeekerContinuitySnapshot();
    const summaryOnly =
      !/hba1c|report|result|trend|improved/i.test(question) ||
      /pending|what should i do next|waiting for me|follow.?up/i.test(question);
    const observations = summaryOnly
      ? { data: [], error: null }
      : await db
          .from('whatsmedi_health_observations')
          .select(
            'id,value_numeric,unit,measured_at,whatsmedi_health_observation_lineage!inner(report_id,observation_id,completion_id,person_id,account_id)'
          )
          .eq('account_id', seeker.accountId)
          .eq('person_id', seeker.personId)
          .eq('whatsmedi_health_observation_lineage.account_id', seeker.accountId)
          .eq('whatsmedi_health_observation_lineage.person_id', seeker.personId)
          .eq('verification_status', 'verified')
          .eq('unit', '%')
          .not('value_numeric', 'is', null)
          .or(
            'display_text.ilike.HbA1c,display_text.ilike.Hemoglobin A1c,and(code_system.eq.LOINC,code.eq.4548-4)'
          )
          .order('measured_at', { ascending: false })
          .order('id', { ascending: false })
          .limit(1);
    if (observations.error) throw new Error('Report lookup failed');
    const observation = { data: observations.data?.[0] };
    const link = observation.data?.whatsmedi_health_observation_lineage;
    const lineage = { data: Array.isArray(link) ? link[0] : link };
    if (
      !observation.data ||
      !lineage.data ||
      !Number.isFinite(Number(observation.data.value_numeric)) ||
      !observation.data.measured_at
    ) {
      const evidence: SeekerEvidence = {
        personId: seeker.personId,
        reportId: '',
        observationId: '',
        completionId: '',
        explanationId: '',
        nbaId: '',
        value: 0,
        unit: '%',
        reportDate: '',
        continuity,
      };
      const answer = answerSeekerTurn(question, buildSeekerContext(evidence, seeker.personId));
      const assistant = await db
        .from('whatsmedi_seeker_turns')
        .insert({
          conversation_id: conversationId,
          role: 'assistant',
          content: answer.text,
          idempotency_key: body.idempotency_key,
          grounded: answer.grounded,
          safety_result: answer.safety,
        })
        .select('id')
        .single();
      if (assistant.error || !assistant.data)
        throw assistant.error ?? new Error('assistant turn failed');
      return NextResponse.json({
        conversation_id: conversationId,
        user_turn_id: userTurn.data.id,
        assistant_turn_id: assistant.data.id,
        response: answer.text,
        grounded: answer.grounded,
        safety_result: answer.safety,
      });
    }
    const explanation = await db
      .from('whatsmedi_health_explanations')
      .select('id')
      .eq('observation_id', lineage.data.observation_id)
      .maybeSingle();
    const nba = await db
      .from('whatsmedi_next_best_actions')
      .select('id')
      .eq('completion_id', lineage.data.completion_id)
      .eq('action_type', 'review_report')
      .eq('status', 'current')
      .maybeSingle();
    const evidence: SeekerEvidence = {
      personId: seeker.personId,
      reportId: lineage.data.report_id,
      observationId: lineage.data.observation_id,
      completionId: lineage.data.completion_id,
      explanationId: explanation.data?.id ?? '',
      nbaId: nba.data?.id ?? '',
      value: Number(observation.data.value_numeric),
      unit: '%',
      reportDate: String(observation.data.measured_at).slice(0, 10),
      continuity,
    };
    const answer = answerSeekerTurn(question, buildSeekerContext(evidence, seeker.personId));
    const assistant = await db
      .from('whatsmedi_seeker_turns')
      .insert({
        conversation_id: conversationId,
        role: 'assistant',
        content: answer.text,
        idempotency_key: body.idempotency_key,
        report_id: evidence.reportId,
        observation_id: evidence.observationId,
        completion_id: evidence.completionId,
        explanation_id: evidence.explanationId || null,
        nba_id: evidence.nbaId || null,
        grounded: answer.grounded,
        safety_result: answer.safety,
      })
      .select('id')
      .single();
    if (assistant.error || !assistant.data)
      throw assistant.error ?? new Error('assistant turn failed');
    return NextResponse.json({
      conversation_id: conversationId,
      user_turn_id: userTurn.data.id,
      assistant_turn_id: assistant.data.id,
      response: answer.text,
      grounded: answer.grounded,
      safety_result: answer.safety,
      provenance: { reportDate: evidence.reportDate },
    });
  } catch (error) {
    return toErrorResponse(error);
  }
}
