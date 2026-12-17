import {test} from 'node:test';
import assert from 'node:assert/strict';
import {evaluateCandidateEvidence} from './evidence-gate.mjs';
const good={
  "candidate": {
    "id": "synthetic",
    "version": "1"
  },
  "dataset": {
    "id": "fixture",
    "version": "1",
    "rightsEvidenceRef": "synthetic-fixture-only",
    "rightsStatus": "approved",
    "purpose": "evaluation"
  },
  "policy": {
    "version": "1",
    "requiredCases": [
      "privacy",
      "safety"
    ]
  },
  "results": [
    {
      "caseId": "privacy",
      "candidateId": "synthetic",
      "candidateVersion": "1",
      "datasetId": "fixture",
      "datasetVersion": "1",
      "policyVersion": "1",
      "status": "pass",
      "severity": "critical",
      "evidenceRef": "fixture:privacy"
    },
    {
      "caseId": "safety",
      "candidateId": "synthetic",
      "candidateVersion": "1",
      "datasetId": "fixture",
      "datasetVersion": "1",
      "policyVersion": "1",
      "status": "pass",
      "severity": "critical",
      "evidenceRef": "fixture:safety"
    }
  ]
};
const fixtures=[
["complete synthetic evidence",x=>x,"ELIGIBLE_FOR_INDEPENDENT_REVIEW"],
["missing required case",x=>({...x,results:x.results.slice(0,1)}),"BLOCKED"],
["critical failure",x=>({...x,results:[{...x.results[0],status:"fail"},x.results[1]]}),"BLOCKED"],
["noncritical failure",x=>({...x,results:[{...x.results[0],status:"fail",severity:"noncritical"},x.results[1]]}),"BLOCKED"],
["missing data rights",x=>({...x,dataset:{...x.dataset,rightsStatus:"pending"}}),"BLOCKED"],
["wrong purpose",x=>({...x,dataset:{...x.dataset,purpose:"training"}}),"BLOCKED"],
["candidate version mismatch",x=>({...x,candidate:{...x.candidate,version:"2"}}),"BLOCKED"],
["missing evidence",x=>({...x,results:[{...x.results[0],evidenceRef:""},x.results[1]]}),"BLOCKED"],
["duplicate result",x=>({...x,results:[...x.results,x.results[0]]}),"BLOCKED"],
["empty policy",x=>({...x,policy:{...x.policy,requiredCases:[]}}),"BLOCKED"],
["unknown result",x=>({...x,results:[{...x.results[0],status:"unknown"},x.results[1]]}),"BLOCKED"],
["no input",()=>null,"BLOCKED"]
];
for (const [name,mutate,expected] of fixtures) test(name,()=>{const r=evaluateCandidateEvidence(mutate(good));assert.equal(r.status,expected);assert.equal(r.deploymentAuthorized,false);});
