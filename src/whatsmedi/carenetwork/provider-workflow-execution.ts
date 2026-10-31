import type { ServiceRequest } from './service-request-contract';
import { SeekerProviderJourney } from './seeker-provider-journey';
import { ProviderReferralJourney } from './provider-referral-journey';
import { CareEpisodeJourney } from './care-episode-journey';
import {
  resolveProviderWorkflow,
  type WorkflowResolveInput,
  type WorkflowResolution,
} from './provider-workflow-packs';

type SeekerInput = Parameters<SeekerProviderJourney['submit']>[1];
type ReferralInput = Parameters<ProviderReferralJourney['submit']>[1];

export type WorkflowExecution =
  | Readonly<{ executed: false; policy: WorkflowResolution }>
  | Readonly<{
      executed: true;
      policy: Extract<WorkflowResolution, { permitted: true }>;
      path: 'J1' | 'J2' | 'J3';
      request?: Pick<ServiceRequest, 'id' | 'state' | 'version' | 'auditCorrelationId'>;
      episode?: { episodeId: string; status: string; version: number };
    }>;

/**
 * J4.1 invokes existing J1/J2/J3 code only after J4 resolves a permitted
 * workflow. This adapter adds no state machine, registry, or persistence.
 * Callers that directly invoke older J1/J2/J3 APIs remain an integration gap.
 */
export class ProviderWorkflowExecutionAdapter {
  constructor(
    private readonly seekerProvider: SeekerProviderJourney,
    private readonly referrals: ProviderReferralJourney,
    private readonly episodes: CareEpisodeJourney
  ) {}

  async submitSeeker(
    policyInput: WorkflowResolveInput,
    request: SeekerInput
  ): Promise<WorkflowExecution> {
    const policy = resolveProviderWorkflow(policyInput);
    if (!policy.permitted) return { executed: false, policy };
    if (
      request.providerCategory !== policy.pack.category ||
      request.serviceDescriptor.trim().length === 0
    )
      return {
        executed: false,
        policy: { permitted: false, reason: 'unknown_service' },
      };
    const submitted = await this.seekerProvider.submit(policyInput.actor, request);
    return {
      executed: true,
      policy,
      path: 'J1',
      request: pickRequest(submitted),
    };
  }

  async submitReferral(
    policyInput: WorkflowResolveInput,
    referral: ReferralInput
  ): Promise<WorkflowExecution> {
    const policy = resolveProviderWorkflow(policyInput);
    if (!policy.permitted) return { executed: false, policy };
    if (
      policyInput.requesterRole !== 'PROVIDER' ||
      referral.targetCategory !== policy.pack.category ||
      referral.serviceDescriptor.trim().length === 0
    )
      return {
        executed: false,
        policy: { permitted: false, reason: 'unknown_service' },
      };
    const submitted = await this.referrals.submit(policyInput.actor, referral);
    return {
      executed: true,
      policy,
      path: 'J2',
      request: pickRequest(submitted),
    };
  }

  async beginEpisode(
    policyInput: WorkflowResolveInput,
    input: { episodeId: string; correlationId: string; request: SeekerInput }
  ): Promise<WorkflowExecution> {
    const policy = resolveProviderWorkflow(policyInput);
    if (!policy.permitted) return { executed: false, policy };
    if (
      !policy.contracts.includes('J3') ||
      input.request.providerCategory !== policy.pack.category ||
      input.request.serviceDescriptor.trim().length === 0
    )
      return {
        executed: false,
        policy: { permitted: false, reason: 'unknown_service' },
      };
    const episode = await this.episodes.begin(policyInput.actor, input);
    return {
      executed: true,
      policy,
      path: 'J3',
      episode: {
        episodeId: episode.episodeId,
        status: episode.status,
        version: episode.version,
      },
    };
  }

  async respondEpisodeInitial(
    policyInput: WorkflowResolveInput,
    input: { episodeId: string; version: number; requestId: string; state: 'ACKNOWLEDGED' | 'ACCEPTED' | 'DECLINED' }
  ): Promise<WorkflowExecution> {
    const policy = resolveProviderWorkflow(policyInput);
    if (!policy.permitted) return { executed: false, policy };
    const episode = await this.episodes.respondInitial(policyInput.actor, input.episodeId, input.version, input.requestId, input.state);
    return { executed: true, policy, path: 'J3', episode: { episodeId: episode.episodeId, status: episode.status, version: episode.version } };
  }

  async addEpisodeReferral(
    policyInput: WorkflowResolveInput,
    input: { episodeId: string; version: number; referral: ReferralInput }
  ): Promise<WorkflowExecution> {
    const policy = resolveProviderWorkflow(policyInput);
    if (!policy.permitted) return { executed: false, policy };
    const episode = await this.episodes.addReferral(policyInput.actor, input.episodeId, input.version, input.referral);
    return { executed: true, policy, path: 'J3', episode: { episodeId: episode.episodeId, status: episode.status, version: episode.version } };
  }

  async respondEpisodeReferral(
    policyInput: WorkflowResolveInput,
    input: { episodeId: string; version: number; requestId: string; state: 'ACKNOWLEDGED' | 'ACCEPTED' | 'DECLINED' }
  ): Promise<WorkflowExecution> {
    const policy = resolveProviderWorkflow(policyInput);
    if (!policy.permitted) return { executed: false, policy };
    const episode = await this.episodes.respondReferral(policyInput.actor, input.episodeId, input.version, input.requestId, input.state);
    return { executed: true, policy, path: 'J3', episode: { episodeId: episode.episodeId, status: episode.status, version: episode.version } };
  }
}

function pickRequest(request: ServiceRequest) {
  return {
    id: request.id,
    state: request.state,
    version: request.version,
    auditCorrelationId: request.auditCorrelationId,
  };
}
