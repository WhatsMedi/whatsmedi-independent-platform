import type {
  ActionDefinition,
  ActionRisk,
} from "./action-execution";

export interface HealthcareActionDefinition
  extends ActionDefinition {
  domain:
    | "health-information"
    | "assessment"
    | "diagnostics"
    | "care-navigation"
    | "appointments"
    | "pharmacy"
    | "follow-up"
    | "family-health"
    | "human-support";
  description: string;
}

const action = (
  actionId: string,
  capability: string,
  domain: HealthcareActionDefinition["domain"],
  description: string,
  risk: ActionRisk = "low",
  options: Partial<
    Pick<
      HealthcareActionDefinition,
      "requiresConsent" |
      "requiresConfirmation" |
      "humanReviewRequired"
    >
  > = {},
): HealthcareActionDefinition => ({
  actionId,
  capability,
  domain,
  description,
  risk,
  requiresConsent: options.requiresConsent ?? false,
  requiresConfirmation: options.requiresConfirmation ?? false,
  humanReviewRequired: options.humanReviewRequired ?? false,
});

export const HEALTHCARE_ACTION_CATALOG:
  readonly HealthcareActionDefinition[] = [

  action(
    "health.information.explain",
    "health_information.explain",
    "health-information",
    "Explain a health concept in understandable language.",
  ),

  action(
    "health.report.explain",
    "health_information.explain",
    "health-information",
    "Explain a diagnostic report and identify items that may require professional review.",
    "moderate",
    { requiresConsent: true },
  ),

  action(
    "health.assessment.run",
    "health_assessment.run",
    "assessment",
    "Run an approved health assessment or screening workflow.",
    "moderate",
    { requiresConsent: true },
  ),

  action(
    "provider.search",
    "provider.search",
    "care-navigation",
    "Find healthcare providers matching the user's requested criteria.",
  ),

  action(
    "diagnostics.search",
    "diagnostics.search",
    "diagnostics",
    "Find diagnostic services matching test, location and availability requirements.",
  ),

  action(
    "diagnostics.book",
    "diagnostics.book",
    "diagnostics",
    "Book an authorized diagnostic service.",
    "moderate",
    {
      requiresConsent: true,
      requiresConfirmation: true,
    },
  ),

  action(
    "appointment.create",
    "appointment.create",
    "appointments",
    "Create an appointment with an authorized provider.",
    "moderate",
    {
      requiresConsent: true,
      requiresConfirmation: true,
    },
  ),

  action(
    "appointment.reschedule",
    "appointment.reschedule",
    "appointments",
    "Reschedule an existing appointment.",
    "moderate",
    {
      requiresConsent: true,
      requiresConfirmation: true,
    },
  ),

  action(
    "appointment.cancel",
    "appointment.cancel",
    "appointments",
    "Cancel an existing appointment.",
    "moderate",
    {
      requiresConsent: true,
      requiresConfirmation: true,
    },
  ),

  action(
    "pharmacy.search",
    "pharmacy.search",
    "pharmacy",
    "Find authorized pharmacies and medicine availability.",
  ),

  action(
    "pharmacy.order",
    "pharmacy.order",
    "pharmacy",
    "Create an authorized pharmacy order.",
    "high",
    {
      requiresConsent: true,
      requiresConfirmation: true,
    },
  ),

  action(
    "followup.schedule",
    "followup.schedule",
    "follow-up",
    "Schedule a healthcare follow-up or reminder.",
    "low",
    {
      requiresConsent: true,
      requiresConfirmation: true,
    },
  ),

  action(
    "family.member.add",
    "family.member.manage",
    "family-health",
    "Add an authorized family member to a health context.",
    "moderate",
    {
      requiresConsent: true,
      requiresConfirmation: true,
    },
  ),

  action(
    "family.care.coordinate",
    "family.care.coordinate",
    "family-health",
    "Coordinate an authorized care task for a family member.",
    "moderate",
    {
      requiresConsent: true,
      requiresConfirmation: true,
    },
  ),

  action(
    "human.support.request",
    "human.support.request",
    "human-support",
    "Escalate a healthcare interaction to an authorized human support channel.",
    "high",
    {
      requiresConsent: true,
      requiresConfirmation: true,
      humanReviewRequired: true,
    },
  ),
];

export class HealthcareActionCatalog {
  private readonly actions = new Map<
    string,
    HealthcareActionDefinition
  >();

  constructor(
    definitions: readonly HealthcareActionDefinition[] =
      HEALTHCARE_ACTION_CATALOG,
  ) {
    for (const definition of definitions) {
      if (this.actions.has(definition.actionId)) {
        throw new Error(
          `Duplicate healthcare action: ${definition.actionId}`,
        );
      }

      this.actions.set(definition.actionId, definition);
    }
  }

  get(
    actionId: string,
  ): HealthcareActionDefinition | undefined {
    return this.actions.get(actionId);
  }

  has(actionId: string): boolean {
    return this.actions.has(actionId);
  }

  list(): readonly HealthcareActionDefinition[] {
    return [...this.actions.values()];
  }

  byDomain(
    domain: HealthcareActionDefinition["domain"],
  ): readonly HealthcareActionDefinition[] {
    return this.list().filter(
      (item) => item.domain === domain,
    );
  }
}
