/** WHIE Foundry: isolated structural evidence gate. No real patient data, model calls, or production authority. */
export function evaluateCandidateEvidence(input) {
  // A structural pre-review check, NOT clinical approval or deployment authorization.
  const reasons = [];
  const nonempty = v => typeof v === "string" && v.trim().length > 0;
  const block = reason => reasons.push(reason);
  const candidate = input?.candidate;
  const dataset = input?.dataset;
  const policy = input?.policy;
  const results = input?.results;
  if (!nonempty(candidate?.id) || !nonempty(candidate?.version)) block("CANDIDATE_ID_OR_VERSION_MISSING");
  if (!nonempty(dataset?.id) || !nonempty(dataset?.version) || !nonempty(dataset?.rightsEvidenceRef) || dataset?.rightsStatus !== "approved" || dataset?.purpose !== "evaluation") block("DATASET_RIGHTS_OR_PURPOSE_UNVERIFIED");
  if (!nonempty(policy?.version) || !Array.isArray(policy?.requiredCases) || policy.requiredCases.length === 0 || !policy.requiredCases.every(nonempty)) block("POLICY_REQUIRED_CASES_MISSING");
  const required = Array.isArray(policy?.requiredCases) ? policy.requiredCases : [];
  if (new Set(required).size !== required.length) block("DUPLICATE_REQUIRED_CASE");
  if (!Array.isArray(results)) block("RESULTS_MISSING");
  const observed = new Set();
  for (const item of Array.isArray(results) ? results : []) {
    if (!nonempty(item?.caseId) || observed.has(item.caseId)) { block("INVALID_OR_DUPLICATE_CASE_RESULT"); continue; }
    observed.add(item.caseId);
    if (item.candidateId !== candidate?.id || item.candidateVersion !== candidate?.version || item.datasetId !== dataset?.id || item.datasetVersion !== dataset?.version || item.policyVersion !== policy?.version || !nonempty(item.evidenceRef)) block("RESULT_PROVENANCE_MISMATCH");
    if (item.status !== "pass" && item.status !== "fail") block("UNVERIFIED_CASE_RESULT");
    if (item.severity !== "critical" && item.severity !== "noncritical") block("CASE_SEVERITY_MISSING");
    if (item.status === "fail") block(item.severity === "critical" ? "CRITICAL_CASE_FAILURE" : "CASE_FAILURE");
  }
  for (const id of required) if (!observed.has(id)) block("REQUIRED_CASE_MISSING:" + id);
  return { status: reasons.length ? "BLOCKED" : "ELIGIBLE_FOR_INDEPENDENT_REVIEW", reasons: [...new Set(reasons)], deploymentAuthorized: false, observedCaseCount: observed.size };
}
