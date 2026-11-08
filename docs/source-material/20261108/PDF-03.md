# Source: WhatsMedi™ — Master Product & Engineering Blueprint(8).pdf

Status: imported specification/history; statements are not runtime acceptance.

## Page 1

WhatsMedi™ — Master Product & Engineering Blueprint

Subtitle: One Platform · Four Products · Shared Foundation · Verified
Healthcare Delivery




“OpenAI jaisa” organisation aur product experience hum adapt kar rahe hain. Apna globally
leading healthcare model banana MedCareGPT ka separate long-term research programme
hai; usko website completion ke saath confuse nahi karenge.Haan— aap software/platform
banane ke technical parts aur disciplines ke naam pooch rahe hain. Pichhle jawab mein
main strategy ki taraf chala gaya tha.

     Part / discipline               Kya hota hai                 WhatsMedi example

Information Architecture    Pages, information aur           Sitemap, products,
— IA                        navigation ka structure          seeker/provider sections

User Experience — UX        User ka poora journey aur        Care request se completion tak
                            ease of use                      experience

User Interface — UI         Screens, buttons, forms aur      Chat screen, dashboard,
                            visual presentation              tracking page

Interaction Design — IxD    Click, input aur action par      Confirm, cancel, retry, loading
                            behaviour                        states

Conversation Design         AI/chat interaction ka flow      WhatsMedi ka clarification aur
                                                             follow-up

Content Design / UX         Interface ki language            Instructions, status, error
Writing                                                      messages

Design System               Reusable visual rules aur        Colours, typography, buttons,
                            components                       cards

Accessibility — A11y        Different abilities wale users   Screen readers, contrast,
                            ke liye usability                keyboard navigation

Frontend                    Browser mein chalne wala         Website aur authenticated
                            application                      workspaces

Backend                     Server par business logic aur    Provider verification, booking
                            processing                       rules

## Page 2

APIs / Interfaces         Systems ke beech                 Frontend ↔ backend ↔
                          communication contracts          provider systems

Database & Data           Structured information ka        Users, providers, journeys,
Modelling                 storage aur relationships        transactions

File / Object Storage     Documents aur media ka           Reports, prescriptions, licences
                          storage

Authentication — AuthN    User ki identity verify karna    Login, OTP, sessions

Authorization — AuthZ     User ko kya permission hai       Doctor, staff, caregiver access

System Architecture       Saare technical components       WhatsApp, Health OS, AI aur
                          ka organisation                  transactions ka connection

Business Logic / Domain   Product ke actual rules          Kaun service activate ya
Layer                                                      request accept kar sakta hai

Workflow Orchestration    Multiple steps ko reliably       Request → review → payment
                          coordinate karna                 → fulfilment

Integrations              External services connect        WhatsApp, payments, labs,
                          karna                            delivery

AI / ML Engineering       Models aur AI capabilities       MedCareGPT responses,
                          implement karna                  extraction, routing

Knowledge Retrieval /     AI ko relevant trusted           Authorised health context aur
RAG                       information dena                 knowledge retrieval

Agent / Tool Execution    AI se permitted actions          Task create, booking request,
                          karwana                          follow-up

Data Engineering          Data ingestion, transformation   Verified events se Health Orbit
                          aur quality                      update

Search & Discovery        Relevant information ya          Location aur capability ke basis
                          provider dhoondhna               par care search

Security Engineering      Systems aur data ko protect      Encryption, isolation, abuse
                          karna                            prevention

Privacy & Consent         Data sharing aur use control     Purpose-specific consent aur
Engineering               karna                            revocation

QA / Software Testing     Software ka behaviour verify     Unit, integration aur end-to-end
                          karna                            tests

## Page 3

AI Evaluation / Clinical      AI quality aur healthcare       Grounding, unsafe answers,
Validation                    suitability assess karna        clinician review

DevOps / CI/CD                Build, test aur deployment      Reviewed changes ka
                              automate karna                  controlled release

Cloud Infrastructure          Application chalane ke          Hosting, compute, networking,
                              resources                       storage

SRE / Reliability             Service ko dependable           Recovery, capacity, uptime,
Engineering                   rakhna                          incident handling

Observability                 System ke andar kya ho raha     Logs, metrics, traces, alerts
                              hai dekhna

Analytics / BI                Usage aur business              Completion, retention, provider
                              performance samajhna            value

Admin / Back-office           Internal operations ke          Verification, disputes, support
Tools                         interfaces                      queues

Developer Experience —        Developers ke liye platform     API docs, SDKs, sandbox,
DX                            use karna aasaan banana         webhook testing

Performance                   Speed aur resource efficiency   Fast mobile pages, responsive
Engineering                                                   chat

Localization /                Languages aur regions           Hindi/English, dates, currency,
Internationalization          support karna                   regional content

“Interface” sirf screen nahi hota: UI human ke liye interface hai; API software systems ke liye
interface hai; WhatsApp chat conversational interface hai.

WhatsMedi ko in sabki appropriate implementation chahiye—har item ke liye alag app, engine
ya team banana zaroori nahi hai. MAKE ONE BEST AT A NANO LEVEEL



WhatsMedi ke liye IA se shuru hone wala implementation sequence ye hoga. Har step
mein existing work audit → reuse → missing parts complete → verify karenge.


क्रम     Discipline / layer          Kya final karna hai                  Deliverable

## Page 4

1   Information           Products, audiences, pages,     Canonical sitemap + route
    Architecture — IA     navigation, public/private      registry + workspace
                          boundaries aur destinations     structure



2   User Journeys &       Seeker/provider entry se        Journey maps + service
    Service Design        completion, follow-up aur       workflows
                          exit tak steps; human
                          responsibilities



3   Domain & Data         Person, organisation,           Canonical entities,
    Modelling             consent, offering, request,     ownership and lifecycle
                          transaction aur outcome         states
                          relationships



4   System Architecture   Frontend, backend, Health       Component architecture +
                          OS, MedCareGPT, CRM aur         dependency map
                          external systems ki
                          boundaries



5   Identity,             Actor, subject, role, tenant,   Permission matrix +
    Authorization &       family delegation aur           consent contracts
    Consent               purpose-specific access



6   API & Integration     Requests, responses,            Versioned interface
    Contracts             errors, events, webhooks        contracts
                          aur idempotency



7   UX — User             Screens ke through task         Complete user flows +
    Experience            completion, minimum             wireframes
                          repetition aur recovery

## Page 5

8    Conversation Design   Assistant clarification,         Conversation flows
                           context, approvals, handoffs
                           aur escalation



9    Content Design / UX   Labels, instructions,            Approved interface copy
     Writing               availability, status aur error
                           language



10   Design System         Approved branding,               Shared design tokens +
                           typography, spacing,             component specifications
                           reusable components aur
                           interaction states



11   UI & Interaction      Responsive screens,              Reviewable interactive
     Design                controls, navigation, context    layouts
                           panels aur transitions



12   Accessibility &       Keyboard/screen-reader           Accessible, localised
     Localization          access, contrast, touch,         designs and checks
                           Hindi/English and regional
                           formatting



13   Database & Storage    Existing schemas,                Verified persistence and
     Implementation        migrations, secure               storage
                           documents, provenance and
                           corrections



14   Backend & Business    Eligibility, activation,         Working authenticated
     Logic                 serviceability, request          services
                           handling and lifecycle rules

## Page 6

15   Frontend                Approved interfaces ko real     Functional
     Implementation          APIs se connect karna           seeker/provider/clinical
                                                             surfaces



16   Health OS &             Records, Health Orbit, Vault,   Persistent healthcare
     Continuity              journeys, pending actions       context
                             and authorised readback



17   MedCareGPT &            Configured models, relevant     Evaluated intelligence
     Knowledge Retrieval     retrieval, grounding,           runtime
                             uncertainty and fallback



18   Agents & Workflow       Tool selection, approval,       Governed action workflows
     Orchestration           authorisation, execution,
                             retries and recovery



19   External Integrations   Official WhatsApp, provider     Verified adapters and
                             systems, payments and           callbacks
                             logistics where needed



20   Provider Network &      Real supply, matching,          Complete category-specific
     Transactions            acceptance, fulfilment,         care transactions
                             completion and disputes



21   PLG & Commercial        First value, trial,             Two working self-service
     System                  entitlements, conversion,       growth journeys
                             billing, retention and
                             offboarding



22   Operations &            Verification, support,          Operating console +
     Developer               exceptions, documentation,      released developer tools
     Experience              sandbox and scoped access

## Page 7

23    End-to-End QA & AI       Happy paths, permissions,      Executable acceptance
      Evaluation               clinical boundaries,           evidence
                               concurrency and failures



24    Performance,             Latency, isolation, backups,   Release-readiness evidence
      Security & Reliability   monitoring, retries and
      Acceptance               incident recovery



25    CI/CD & Hosted           Exact source release,          Verified hosted release
      Preview Verification     environment configuration      candidate
                               and deployed behaviour



26    Real-User Pilot — G8     Consenting seeker + verified   Real operational proof
                               provider + actual completion
                               + follow-up



27    Analytics &              Retention, outcomes,           Evidence-led improvements
      Continuous               provider value, assistance     and expansion
      Improvement              rate and economics


Ye dependency order hai, waterfall nahi. Security, consent, accessibility, PLG
requirements aur test criteria shuru se har relevant step mein apply honge; unki final
acceptance baad mein hogi. Infrastructure aur observability bhi backend implementation
ke saath establish honge.

Pehla concrete output: ek canonical IA register jismein har destination ke liye audience,
purpose, existing URL, public/private access, product owner, entry/exit links aur
implementation status recorded ho.

Usi IA se screens, APIs, backend work aur tests derive honge—alag competing plans se
nahi.

## Page 8

Dr Malik, humein OpenAI + ChatGPT ke pattern par WhatsMedi ka complete working
ecosystem banana hai—public website se actual healthcare completion tak.

          Hissa                        WhatsMedi mein kya deliver karna hai

 1. Public website        Existing homepage, four products, seeker journeys, provider
                          categories, solutions, pricing, developers, resources, trust aur
                          support

 2. Information           Clear sitemap, consistent navigation, public/private separation
 Architecture — IA        aur har capability ka correct destination

 3. UI + UX               Mobile-friendly screens, simple journeys, accessible controls,
                          loading/error/empty states aur failure recovery

 4. Conversational        Ask WhatsMedi, conversation history/search, authorised memory,
 workspace                secure attachments aur supported voice

 5. Seeker workspace      Ask · Today · Next · My Health · My Care · Family

 6. Clinical Copilot      Authorised clinician assistance, source review, editable drafts aur
                          clinician approval

 7. Provider workspace    Overview · Inbox · Work · Patients · Services · AI Assistant ·
                          Value · Settings

 8. Self-service PLG      Discover → signup → useful value → activation → repeat use →
                          optional paid upgrade; cancellation/offboarding bhi

 9. Identity, consent     One identity, role switching, organisation membership, family
 and permissions          delegation aur revocable access

 10. Backend + APIs       Working business rules, authenticated APIs, persistent records,
                          workflows, queues aur integrations

 11. Health data          Health OS, Health Orbit, Vault, records, provenance, corrections
 foundation               aur continuity

 12. MedCareGPT           Real configured models, trusted knowledge retrieval, context,
 intelligence             routing, uncertainty aur safety

 13. Agents and actions Specialised agents jo authorised tasks execute karein, results
                        persist karein aur failures recover karein

 14. Real healthcare      Verified providers, actual services, serviceability, availability aur
 network                  fulfilment

## Page 9

 15. Transactions            Requests, quotes, bookings/orders, applicable payments,
                             tracking, refunds aur reconciliation

 16. WhatsApp                Official two-way messaging, verified webhooks, secure web
 integration                 handoffs aur continuous follow-up

 17. Developer platform      Documentation, scoped credentials, sandbox, APIs, webhooks,
                             usage and integration monitoring—jab released hon

 18. Commercial              Eligible 15-day trials, separately governed founding offer, plans,
 system                      entitlements, billing aur Value Ledger

 19. Operations and          Verification, human review, support, disputes, security, privacy,
 trust                       audit aur incident handling

 20. Evaluation and          Software tests, AI/clinical evaluations, monitoring, backups,
 reliability                 recovery aur real-user acceptance

Ye sab four existing products ke andar organise honge:

                         Product                                  Responsibility

         WhatsMedi Health™                           Seekers aur families

         WhatsMedi Clinical Copilot™                 Clinicians

         WhatsMedi One™                              Providers aur organisations

         WhatsMedi Healthcare AI Platform™           Developers aur integration
                                                     partners

Shared foundation: MedCareGPT + Health OS + identity/consent + CRM + agents +
transactions + audit. Alag-alag duplicate systems nahi banane.

Final end-to-end acceptance ye hai:

Real seeker → WhatsApp/web → identity and consent → authorised health context →
MedCareGPT → approved action → verified provider → fulfilment → verified completion
→ Health OS/CRM update → follow-up → return.

Provider apni taraf se self-register, verify, activate, request fulfil, value dekh, subscribe aur
disconnect bhi kar sake.

Abhi actual position: public IA/PLG patch Preview par deployed hai. Latest health check mein
backend 503, database/Redis unavailable aur Meta disabled tha. Isliye agla kaam aur pages
banana nahi—backend connect karke isi complete chain ko prove karna hai.

## Page 10

Dr Malik, in dono lists ko merge karke ek hi governing blueprint banate hain:
“WhatsMedi™ Canonical Product & Engineering Delivery Blueprint.” Iske andar har
product, screen, API, data record, permission, integration aur acceptance test connected hoga.

20 ecosystem areas outcomes define karte hain; technical disciplines un outcomes ko
build karne ka tareeka hain. Dono ek hi delivery programme ke parts hain.

Existing canonical project, approved homepage, branding, four products aur shared architecture
hi use honge.

1. Ek platform, four products, shared foundation

         Level                   Final structure                     Responsibility

 Brand/platform         WhatsMedi™ — The Interface         Healthcare relationships,
                        of Healthcare                      coordination, verified actions aur
                                                           outcomes

 Seeker product         WhatsMedi Health™                  Individual, family aur caregiver
                                                           experience

 Clinical product       WhatsMedi Clinical Copilot™        Clinician-reviewed professional
                                                           assistance

 Provider product       WhatsMedi One™                     Provider activation, operations,
                                                           fulfilment aur value

 Developer product      WhatsMedi Healthcare AI            Authorised APIs, integrations aur
                        Platform™                          developer capabilities

 Intelligence           MedCareGPT™                        Grounded healthcare intelligence,
                                                           routing aur governed reasoning

 Healthcare records     Health OS™                         Canonical healthcare state,
                                                           provenance aur corrections

 Seeker projection      Health Orbit™                      Understandable longitudinal health
                                                           view

 Relationship/work      Existing WaPilot/WACRM             Conversations, assignments,
 records                spine                              tasks, journeys aur follow-ups

 Execution              Existing action and                Authorisation, provider action,
                        transaction systems                commercial state aur completion

 Governance             Shared identity, consent,          Har product aur channel ki
                        permissions, safety and audit      boundaries

## Page 11

Ek person ka duplicate health record, ek request ke parallel transaction records, ya alag
“PLG CRM” nahi banega.

2. Complete delivery map

  Workstream        Ismein kya included           Concrete                Acceptance
                            hai                  deliverable

A. IA and         Sitemap, taxonomy,          Canonical route     Har enabled capability ka
content           navigation, naming, UX      and capability      correct destination; no
                  writing                     registry            misleading duplicate pages

B. Design         Brand assets, tokens,       Shared              Same component ka
system            components,                 component library   consistent behaviour across
                  accessibility, responsive                       products
                  layouts

C. Seeker         Conversation, Today,        Persistent seeker   Returning user authorised
experience        Next, My Health, My         workspace           context ke saath journey
                  Care, Family                                    resume kare

D. Provider       Activation, Inbox, Work,    Capability-based    Real provider onboarding se
experience        Patients, Services,         WhatsMedi One       fulfilment aur exit tak
                  Value, Settings                                 complete kare

E. Clinical       Context review, draft       Governed Clinical   Unreviewed AI output final
experience        assistance, clinician       Copilot workflows   clinical record/action na
                  approval                                        bane

F. Identity and   Authentication, role        Shared access       Wrong person, tenant ya
privacy           switching, organisations,   model               role protected data/action
                  delegation, consent                             access na kar sake

G. Health data    Structured records,    Health OS and            Har material fact ka source,
                  documents, provenance, authorised               status aur freshness
                  corrections            projections              traceable ho

H. AI and         Model gateway,              MedCareGPT          Relevant grounded output;
knowledge         retrieval, context,         runtime             uncertainty aur failure safely
                  evaluation, fallback                            handled

I. Agents and     Tool contracts,             Governed action     Recommendation, approval,
workflows         approvals, execution,       pipeline            execution aur completion
                  retries, recovery                               separate rahen

## Page 12

J. Care network   Supply, matching,             Real operational      Verified provider actual
and               requests, quotes,             care journeys         service complete kare
transactions      bookings, fulfilment

K. Channels       WhatsApp, secure web,         Supported             Both sides ka state
and               provider systems,             adapters and          consistent aur attributable
integrations      payments, logistics           callbacks             ho

L. PLG and        Acquisition, first value,     Two self-service      Useful value aur
commercial        trial, conversion, billing,   growth journeys       measurable repeat use;
                  retention, exit                                     correct entitlements

M. Operations     Support, disputes,            Accountable           Failed/stalled journey
and reliability   incidents, monitoring,        operating console     detect, assign aur resolve
                  recovery, release control                           ho

N. Developer      API docs, scoped              Released              External integration securely
platform          credentials, sandbox,         developer             authenticate, act aur
                  webhooks, usage               experience            troubleshoot kar sake

3. Har feature ka mandatory nano-level specification

Ab “report feature bana diya” ya “booking complete hai” acceptable completion
language nahi hogi. Har feature ke liye ye fields required honge:

  Specification field                                Exact question

 User and role           Kaun use karega—seeker, caregiver, clinician, receptionist ya
                         operator?

 Subject                 Healthcare action kis person ke liye hai?

 Organisation            Actor kis provider/account ke under act kar raha hai?

 Trigger                 Journey kis event ya user action se start hoti hai?

 Entry point             WhatsApp command, page, notification ya API?

 Preconditions           Identity, consent, verification, entitlement aur availability
                         requirements kya hain?

 Screen and              User kya dekhega, kya enter karega aur kya confirm karega?
 interaction

 Inputs                  Required/optional fields, formats aur validation kya hain?

 API contract            Request, response, authentication aur error contract kya hai?

## Page 13

 Data ownership           Authoritative record kis existing system mein rahega?

 State transitions        Kaunse transitions allowed hain; kaun execute kar sakta hai?

 AI involvement           AI explain, extract, recommend, draft ya execute mein se kya kar
                          sakta hai?

 Human review             Kahan clinician/provider/operator approval required hai?

 External                 Kaunsa adapter/provider system involved hai?
 dependency

 Failure recovery         Timeout, duplicate callback, rejection ya interruption par kya hoga?

 Notifications            Kisko, kis channel par, kis permission ke under update milega?

 Audit                    Actor, subject, decision, source aur result ka evidence kya hoga?

 Measurement              Useful value, completion aur cost kaise measure honge?

 Acceptance tests         Happy path ke saath permission, retry aur failure tests kaunse hain?

 Release status           Planned, implemented, tested, hosted-verified ya real-user-verified?

Feature card ke bina ambiguous implementation nahi. Evidence ke bina completion label
nahi.

4. Public website IA

Existing five navigation groups preserve honge:

    Menu                                           Content

 Products     Four products, MedCareGPT aur relevant capability explanations

 Seekers      Overview, eight journeys, family health, how it works, pricing

 Provider     Overview, 14 categories, self-service activation, capabilities, pricing
 s

 Solutions Personal/family, provider operations, service networks, enterprise, payers,
           integrations

 Explore      Guides, research/evaluations, stories, news, releases, developers, company,
              partners

Shared destinations: Ask WhatsMedi, login, pricing, help, trust aur service availability.

## Page 14

Public pages explain the product. Authenticated workspaces perform private work. Indexing
approval is separate from whether a route exists.

5. Seeker workspace IA

    Area                            Required information and actions

 Ask          New conversation, history/search, clarification, authorised context, secure
              attachment entry

 Today        Pending approvals, provider questions, upcoming care, due follow-ups, recent
              changes

 Next         Proposed action, reason, source, review requirement, accept/dismiss

 My Health    Health summary, documents, medicines, allergies, observations, timeline,
              correction requests

 My Care      Active/past journeys, requests, appointments/orders, transaction tracking,
              outcomes

 Family       Member identities, invitations, delegated access, shared tasks, revocation

 Account      Profile, language, notifications, permissions, privacy controls, plan

Today shows existing commitments. Next shows proposed actions. Chat history does
not replace My Health or My Care.

6. Provider workspace IA

     Area                            Required information and actions

 Overview       Activation progress, today’s work, pending tasks and exceptions

 Inbox          Conversations, new requests, assignments and clarifications

 Work           Category-appropriate appointments, orders, tests, visits or dispatch

 Patients       Authorised relationships and relevant care context

 Services       Offerings, prices where applicable, availability, service areas and public
                presence

 AI             Available governed assistance, drafts and review queues
 Assistant

 Value          Attributable activity, completion, repeat use and commercial value

## Page 15

 Settings            Credentials, team, integrations, billing, permissions, pause/disconnect/exit

Provider type describes the organisation. Verified capabilities and permissions authorise the
work.

7. Shared UI and interaction acceptance

Every relevant screen must cover:

               State                            User must understand

            Loading          What is loading; whether an action has already been
                             submitted

            Empty            Why nothing is shown and the useful next step

            Pending          What is awaited and who is responsible

            Success          Exactly what happened

            Rejected         Why the request could not proceed and available options

            Failed           Retry, correction or escalation path

            Stale            When information was last verified

            Unauthorise      Required access, without leaking private information
            d

            Interrupted      How progress resumes without duplicate execution

            Unavailable      Actual release/serviceability boundary

Additional requirements: keyboard access, readable contrast, labelled controls, appropriate
touch targets, mobile layouts, Hindi/English support where implemented, correct dates/currency
and low-bandwidth behaviour.

8. Backend and data contract

      Concern                                Required engineering behaviour

 Identity                 Actor, subject and organisation explicitly resolved

 Authorisation            Server validates access for every protected operation

 Validation               Server validates inputs; browser validation is supplementary

## Page 16

 Persistence        Authoritative state stored before reporting success

 Concurrency        Competing acceptance/payment/assignment actions cannot corrupt
                    state

 Idempotency        Repeated submissions do not duplicate consequential actions

 External           Authenticity, replay handling and state reconciliation
 callbacks

 Background work    Durable ownership, retries, expiry and recoverable failure

 Documents          Secure access, permitted formats, provenance and lifecycle controls

 Corrections        Preserve source/history and show the current authoritative interpretation

 Observability      Correlation IDs connect API, AI, task, provider and transaction events

 Audit              Attribute consequential changes without dumping sensitive content into
                    logs

9. MedCareGPT and agent contract

The same governed chain applies across products:

Identity → consent/purpose → authorised context → model/retrieval → agent selection →
safety → required approval → action authorisation → execution → persisted result →
Health OS/CRM update → follow-up → audit/evaluation.

         AI layer                              Required boundary

  Understanding      Clarify ambiguity instead of inventing missing facts

  Retrieval          Fetch only authorised relevant context

  Explanation        Distinguish source facts, interpretation and uncertainty

  Recommendation     Explain why; do not silently execute

  Tool execution     Use validated contracts and permitted actions

  Clinical           Retain required clinician authority
  assistance

  Failure            Explicit fallback or human escalation

  Evaluation         Measure quality, unsafe behaviour, action correctness, latency and
                     cost

## Page 17

10. PLG and commercial contract

                       Seeker                                  Provider

            Discover                          Discover

            Ask and receive useful value      Self-register

            Share context with consent        Verify identity, organisation and credentials

            Confirm supported action          Configure and activate permitted services

            Track completion                  Receive and fulfil actual work

            Follow up and return              See attributable Value Ledger

            Expand authorised                 Subscribe or expand
            family/usage

            Optional paid upgrade             Renew, cancel or disconnect

Commercial rules remain:

   ●​   15-day provider trial starts at authorised activation.
   ●​   All 14 categories may enter the funnel; unsupported capabilities remain restricted.
   ●​   First 1,000 eligible verified providers’ 50% first-year offer is separate from the trial.
   ●​   Prices, discounts and paid entitlements require authoritative commercial implementation.
   ●​   Useful first interaction, provider activation and verified healthcare completion are
        measured separately.

11. One example of nano-level delivery: diagnostic booking

            Step                                  Required behaviour

  Ask                    Understand the requested test/service; identify the correct person

  Context                Retrieve only authorised relevant information

  Clarify                Resolve location, timing and any required prescription/provider review

  Find supply            Return real eligible, serviceable providers

  Present options        Show verified scope, availability, price and preparation information

  Approve                User explicitly selects and confirms the proposed action

  Execute                Create one request with idempotency protection

## Page 18

   Provider              Accept, clarify or reject through authorised operations
   response

   Confirm               Display actual booking confirmation; pending remains pending

   Fulfil                Track the service using provider-originated evidence

   Results               Deliver protected reports to the authorised recipient

   Follow-up             Explain supported information and arrange review where appropriate

   Recovery              Preserve the journey if provider replacement is required

   Outcome               Update canonical records and capture completion/follow-up evidence

Every other vertical gets its own correct workflow on the same foundation. Pharmacy is
not forced into an appointment model.

12. Acceptance and delivery order

Your existing G1–G8 remain the engineering acceptance structure:

             Gate                             Required proof

             G1     Architecture, ownership and contracts

             G2     Working conversation, CRM and journey continuity

             G3     Health OS persistence, provenance and authorised readback

             G4     Real model, agent, safety, authorisation and action chain

             G5     Real provider transaction and verified completion

             G6     Security, consent, isolation and audit checks

             G7     Hosted reliability, retry, recovery and operational readiness

             G8     Consenting real seeker + real provider + verified outcome/follow-up

For individual capabilities, record evidence through:

Defined → existing implementation audited → missing work completed → tested →
hosted verified → real-user verified where applicable.

Current immediate priority remains the deployed Preview’s backend health failure,
alongside the confirmed favicon regression. Resolve configuration/connectivity, restore the

## Page 19

approved favicon, then prove the first complete hosted journey. The remaining workstreams
extend that verified foundation.

This is one programme, one canonical implementation and one evidence-based definition
of delivery. “OpenAI-like” breadth is the destination; complete, dependable healthcare
journeys are how we earn it.
