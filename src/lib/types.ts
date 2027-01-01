import type { OfficerLicense } from "./compliance/rules";
import type { AdClick } from "./googleAds";
import type { PricingTierId } from "./pricing";
import type { EntitlementStatus } from "./session";

export type LoanProgram =
  | "FHA"
  | "VA"
  | "CONVENTIONAL"
  | "DSCR"
  | "HELOC"
  | "REFI"
  | "JUMBO";

export type LeadQuality = "prime" | "strong" | "developing" | "watch";

export type Urgency = "critical" | "high" | "standard" | "low";

export type FollowUpPlan =
  | "immediate_confirmation_email"
  | "immediate_sms_ack"
  | "day_1_educational_email"
  | "day_3_book_call_email"
  | "day_5_urgency_email"
  | "day_30_check_in"
  | "day_60_check_in"
  | "day_90_check_in"
  /** Queued when the officer moves a loan to Application (src/lib/in-contract-emails.ts). */
  | "in_contract_checklist_email"
  | "in_contract_home_prep_email"
  /** One plain status note when the officer moves the loan to that stage (src/lib/in-contract-emails.ts). */
  | "in_contract_status_processing"
  | "in_contract_status_underwriting"
  | "in_contract_status_clear_to_close";

export type FollowUpChannel = "email" | "sms";
export type CalendarProvider = "local" | "google" | "microsoft" | "calendly";

export type PropertyOccupancy = "primary_residence" | "second_home" | "investment";
export type LoanPurpose = "purchase" | "refinance" | "cash_out_refinance" | "heloc";

export interface BorrowerAnswers {
  loanProgram: LoanProgram;
  name?: string;
  email?: string;
  phone?: string;
  contactConsent?: boolean;
  /** They used Cerebro or the form in Spanish. Shown to the loan officer; never scored or used to route. */
  preferredLanguage?: "es";
  /** 5-digit ZIP code of the property. Asked early in the intake; routes the lead (src/lib/crm.ts routeLead). */
  zip?: string;
  /** e.g. 620-679, prefer numeric midpoint for scoring when possible */
  estimatedCreditBand?: string;
  annualIncomeUsd?: number;
  employment?: string;
  veteranStatus?: "yes" | "no" | "unsure";
  propertyType?: string;
  /** How the borrower plans to use the property. */
  occupancy?: PropertyOccupancy;
  /** The price range or budget in the borrower's own words, e.g. "around $380,000". */
  priceRange?: string;
  /** What the loan is for, when the borrower said more than purchase or refinance. */
  loanPurpose?: LoanPurpose;
  purchaseRefiIntent?: "purchase" | "refinance" | "unsure";
  timeline?: string;
  estimatedDownPaymentUsd?: number;
  /** FHA */
  firstTimeBuyer?: boolean;
  /** VA */
  vaCertificateOfEligibility?: "yes" | "no" | "unsure";
  /** DSCR */
  portfolioPropertyCount?: number;
  expectedMonthlyRentUsd?: number;
  /** HELOC */
  estimatedHomeValueUsd?: number;
  currentMortgageBalanceUsd?: number;
  /** Refi */
  currentRatePct?: number;
  refinanceGoal?: string;
  currentLoanBalanceUsd?: number;
  /** Jumbo */
  targetLoanAmountUsd?: number;
  liquidAssetsUsd?: number;
  /** funnel tag from marketing */
  funnelSource?: string;
}

export interface ProgramScores {
  fhaScore?: number;
  vaEligibilityScore?: number;
  investorProfileScore?: number;
  refiOpportunityScore?: number;
  overallScore?: number;
}

export interface QualificationSummary {
  programScores: ProgramScores;
  leadQuality: LeadQuality;
  urgency: Urgency;
  recommendedNextStep: string;
  rationale: string[];
}

/** "live": Cerebro sends routine borrower emails itself. "approve": each draft waits for the officer. */
export type OfficerReplyMode = "live" | "approve";

export interface LoanOfficerRecord {
  id: string;
  name: string;
  email: string;
  /**
   * How Cerebro handles its follow-up messages to this officer's borrowers. "live" (default):
   * it sends them itself, within the consent, opt-out and compliance checks. "approve": every
   * message waits for the officer's OK.
   */
  cerebroReplyMode?: OfficerReplyMode;
  /** Closing-checklist emails while a loan is in contract. On unless set to false (src/lib/in-contract-emails.ts). */
  inContractEmails?: boolean;
  /** The partner remodel line in those emails. Off unless set to true. */
  partnerOffers?: boolean;
  /** Cerebro's morning catch-up email (src/lib/officer-recap.ts). On unless set to false. */
  dailyRecap?: boolean;
  /** The officer's own review page (Google, Zillow...). Cerebro drafts a review request to borrowers who close. */
  reviewUrl?: string;
  /** The officer's local day (YYYY-MM-DD) the last catch-up email went out, so it goes once a day. */
  lastRecapOn?: string;
  /** The officer's local month (YYYY-MM) the last "what Cerebro did for you" email went out, so it goes once a month. */
  lastValueSummaryOn?: string;
  /** ISO week string (YYYY-Www) the last weekly marketing run completed for this officer. */
  lastWeeklyRunOn?: string;
  /** Mirrored from the officer's onboarding profile (AgentOnboardingRecord.officerProfile). */
  nmlsId?: string;
  phone?: string;
  company?: string;
  /** Mirrored from the profile: the company's NMLS ID, state licenses and Equal Housing wording. */
  companyNmlsId?: string;
  licenses?: OfficerLicense[];
  equalHousing?: "opportunity" | "lender";
  /** Public page slug (/lo/[slug]), set once the officer saves a profile. */
  publicSlug?: string;
  specialties: LoanProgram[];
  /** Simple weekly availability placeholders (minutes from midnight UTC) */
  weeklyWindows: Array<{ dow: number; startMin: number; endMin: number }>;
  calendarProvider?: CalendarProvider;
  calendarId?: string;
  calendarTimeZone?: string;
  calendlyUrl?: string;
  /** Google Calendar refresh token, encrypted at rest (src/lib/google-calendar.ts). Never sent to a browser. */
  googleRefreshToken?: string;
  googleConnectedAt?: string;
  /**
   * Google Business Profile connection (src/lib/google-business.ts), separate from the calendar
   * one. The refresh token is encrypted at rest and never sent to a browser. Unused while
   * GBP_PUBLISH_ENABLED is off.
   */
  gbpRefreshToken?: string;
  gbpConnectedAt?: string;
  /** The profile the officer picked: accounts/{id} and locations/{id}, as Google names them. */
  gbpAccount?: string;
  gbpLocation?: string;
  gbpLocationTitle?: string;
  /** Fingerprint and time of each post sent in the last few minutes, so a retry does not send one twice. No post text. */
  gbpRecentPosts?: Array<{ key: string; at: string }>;
  /**
   * Entitlement snapshot for server-to-server contexts (automation/lead-delivery
   * jobs) that have no logged-in session to read a tier claim from — see
   * src/lib/entitlements.ts's resolveOfficerEntitlement. Both fields are
   * optional and, as of this writing, never written by any code path: there
   * is no live sync from ypnus.com's WordPress entitlement store into this
   * app's local data yet (that would be a separate integration). Until one
   * exists, an officer with no snapshot is treated as unrestricted here
   * (not gated) rather than defaulted to "free" — unlike the session-based
   * resolver, which correctly fails closed to free for a logged-in visitor.
   * The difference is deliberate: these are pre-existing internal officer
   * records with no attacker-controlled input, not a live grant a visitor
   * could claim for themselves, so defaulting to "free" here would only
   * break already-working seeded/demo automation for every current officer
   * with no way to fix it short of a real sync — see docs/sso-handoff.md.
   */
  entitlementTier?: PricingTierId;
  entitlementStatus?: EntitlementStatus;
}

export interface BorrowerLeadRecord {
  id: string;
  createdAt: string;
  funnelSource?: string;
  answers: BorrowerAnswers;
  qualification: QualificationSummary;
  assignedLoId: string;
  crmLeadId: string;
  sessionId?: string;
  /**
   * Set when the borrower sent something that may be an opt-out (src/lib/opt-out.ts). Nothing
   * goes out on its own until the loan officer has read it and chosen to resume.
   */
  outreachPausedAt?: string;
  /** Set when the borrower asked to hear when rates move. Alerts are still drafted for the officer to approve. */
  rateAlerts?: { channel: "text" | "email"; optedInAt: string; optedOutAt?: string };
  /** What the borrower shared toward a prequal letter (self-reported ranges, never SSN or account numbers). */
  prequalRequest?: PrequalRequest;
  /**
   * The lead's readiness points by group when it was seven days old, kept for the learned score
   * (src/lib/lead-agent/snapshot.ts). Written once and holds no personal detail. Not shown in the
   * app; it is part of the lead record, so an admin privacy export of that borrower includes it.
   */
  readinessSnapshot?: { version: number; takenAt: string; timeline: number; engagement: number; booked: number; reachable: number; readiness: number };
}

export interface PrequalRequest {
  requestedAt: string;
  targetPrice?: string;
  downPayment?: string;
  creditRange?: "excellent" | "good" | "fair" | "rebuilding" | "unsure";
  employment?: "w2" | "self_employed" | "retired" | "other";
  monthlyIncomeRange?: string;
  docsReady?: string[];
  notes?: string;
}

export interface CrmLeadRecord {
  id: string;
  createdAt: string;
  borrowerLeadId: string;
  funnelSource?: string;
  assignedLoId: string;
  status: string;
  notes: string[];
  qualificationSnapshot: QualificationSummary;
  /** The officer's CRM ids for this lead, one per CRM link (upgrade 2). */
  externalRefs?: Array<{ connectionId: string; externalId: string }>;
  /** When the officer's CRM last changed this lead; older CRM updates are ignored. */
  crmUpdatedAt?: string;
  /** When the officer last picked a loan stage on /dashboard/borrowers (src/lib/loan-stage.ts). */
  stageUpdatedAt?: string;
  /** "cerebro" when Cerebro moved the stage itself (src/lib/cerebro-desk.ts); absent when the officer or a CRM did. */
  stageSetBy?: "cerebro";
  /** The officer's own short note on the borrower, edited in place (borrower personal data). */
  officerNote?: string;
  /** The day the officer wants to follow up, YYYY-MM-DD in their own time zone. */
  followUpOn?: string;
  /** When followUpOn was last changed, so contact made before that doesn't count as doing it. */
  followUpSetAt?: string;
}

export interface LoAlertRecord {
  id: string;
  createdAt: string;
  loId: string;
  borrowerLeadId: string;
  loanProgram: LoanProgram;
  summary: string;
  qualificationSummary: QualificationSummary;
  suggestedAction: string;
  readAt?: string;
}

export interface ScheduledFollowUpRecord {
  id: string;
  borrowerLeadId: string;
  plan: FollowUpPlan;
  channel: FollowUpChannel;
  recipient: string;
  scheduledAt: string;
  status: "pending" | "sending" | "sent" | "failed" | "cancelled";
  bodySummary: string;
  createdAt: string;
  sentAt?: string;
  attemptCount?: number;
  deliveryProvider?: "twilio" | "sendgrid" | "resend" | "webhook" | "demo";
  providerMessageId?: string;
  lastError?: string;
  /** Our first text offered to book a call by text, so the conversation starts with that offer. */
  invitedReply?: boolean;
}

export interface AppointmentRecord {
  id: string;
  borrowerLeadId: string;
  loId: string;
  start: string;
  end: string;
  createdAt: string;
  borrowerNotes?: string;
  provider?: CalendarProvider;
  externalEventId?: string;
  meetingUrl?: string;
  externalBookingUrl?: string;
  /** Phone call booking: the borrower's number the officer calls at the booked time (no video link). */
  callPhone?: string;
  /** Missing on records made before cancelling existed: treat as "booked". */
  status?: "booked" | "cancelled";
  cancelledAt?: string;
  cancelledBy?: "borrower" | "officer" | "admin";
  /** IANA time zone the times are shown in (the officer's). */
  timeZone?: string;
  /** Set once both sides are confirmed (or a side can't be emailed). */
  confirmationSentAt?: string;
  borrowerConfirmedAt?: string;
  officerNotifiedAt?: string;
  confirmationAttempts?: number;
  reminderSentAt?: string;
  /** After a cancel: whether the event still has to come off the officer's Google or Outlook calendar. */
  providerCleanup?: "pending" | "done";
  providerCleanupAttempts?: number;
}

export interface IntakeSessionRecord {
  id: string;
  createdAt: string;
  funnelSource: string;
  loanProgram: LoanProgram;
  answers: BorrowerAnswers;
  status: "collecting" | "qualified" | "crm_synced";
  borrowerLeadId?: string;
  crmLeadId?: string;
  /** ZIP code passed as ?zip= by the page that opened the intake; offered as a one-tap answer. */
  prefillZip?: string;
  /** Officer page slug passed as ?lo= (from /lo/[slug]); a live officer it names receives the lead. */
  officerSlug?: string;
  /** Set when they use the form in Spanish. Missing means English. */
  language?: "es";
  /**
   * How and when the borrower agreed to be contacted, with the exact wording shown. Copied into
   * the consent ledger when the lead is created (src/lib/consent.ts).
   */
  consentCapture?: { source: string; textShown?: string; at: string; channels?: ConsentChannel[]; ipAddress?: string };
}

export interface AnalyticsEventRecord {
  id: string;
  type:
    | "intake_started"
    | "intake_progress"
    | "intake_completed"
    | "appointment_booked"
    | "followup_processed"
    | "demo_requested"
    | "property_evaluation_saved"
    | "funnel_stage_viewed"
    | "funnel_cta_clicked"
    | "lead_intelligence_computed";
  createdAt: string;
  payload: Record<string, unknown>;
}

/** Loan-officer / brokerage territory reservation captured from the marketing site. */
export interface DemoRequestRecord {
  id: string;
  createdAt: string;
  name: string;
  workEmail: string;
  /** Optional since the short form: asked after the first submit (progressive profiling). */
  company?: string;
  phone?: string;
  role?: string;
  /** Requested exclusive ZIP-code territory. */
  zip?: string;
  monthlyLeadVolume?: string;
  message?: string;
  source?: string;
  status: "new" | "contacted";
  /** Whether the submitter checked a contact-consent (TCPA) box, if the caller sent one. */
  consent?: boolean;
  consentAt?: string;
  /** The automatic self-serve demo email: when the mail provider accepted it, and how many tries so far. */
  demoEmailSentAt?: string;
  demoEmailAttempts?: number;
  /**
   * The submitter ticked a box agreeing to marketing email (tips, offers, a briefing). Kept apart
   * from `consent`, which some forms use for phone and text contact. Only this enrolls anyone in
   * the email series.
   */
  emailConsent?: boolean;
  emailConsentAt?: string;
  /** When the person clicked the confirm link in our reply, proving the mailbox is theirs. */
  emailConfirmedAt?: string;
}

export interface PropertyEvaluationRecord {
  id: string;
  createdAt: string;
  name: string;
  email: string;
  phone?: string;
  zip: string;
  estimatedHomeValueUsd: number;
  currentMortgageBalanceUsd: number;
  estimatedEquityUsd: number;
  illustrativeCashOutUsd: number;
  estimatedLtvPct: number;
  contactConsent: true;
  source: string;
  status: "new" | "contacted";
  /** When the one acknowledgement email was accepted by the mail provider. */
  ackEmailSentAt?: string;
  /** How many sends were tried; a failed first send is retried a few times. */
  ackEmailAttempts?: number;
}

export interface RevenueSubscriptionRecord {
  id: string;
  createdAt: string;
  startedAt: string;
  tier: PricingTierId;
  status: "trialing" | "active" | "cancelled";
  source: "seed" | "demo_request" | "admin_adjustment" | "stripe_webhook";
  ownerLoId?: string;
  ownerEmail?: string;
  company?: string;
  claimedZips: string[];
  countyTerritories?: string[];
  monthlyPriceCents?: number;
  lifetimeMonths?: number;
  attributedDemoRequestIds?: string[];
  /** Set once a Stripe fulfillment event provisions/updates this record — see /api/webhooks/fulfill. */
  stripeCustomerId?: string;
  /**
   * The Stripe subscription this record tracks — the actual lookup key for fulfillment
   * events (see /api/webhooks/fulfill), not stripeCustomerId: one customer can hold more
   * than one subscription over time (e.g. a replacement created before the old one is
   * deleted), and keying by customer alone would let a delete event for a stale
   * subscription cancel the customer's current one.
   */
  stripeSubscriptionId?: string;
  /** Stripe event id last applied to this record — guards an exact-duplicate redelivery from reapplying. */
  lastStripeEventId?: string;
  /** Unix seconds (Stripe event.created) of the last applied event — an older/out-of-order event is rejected rather than overwriting newer state. */
  lastStripeEventCreatedAt?: number;
  /**
   * ZIP code chosen at a trial checkout. It is NOT locked (not in claimedZips, so it stays
   * open to others) until the first paid invoice (amount > 0) arrives; see lockZipOnPaidInvoice.
   */
  pendingZip?: string;
  /** End of a prepaid term (e.g. the 5-year plan). Past this date the plan and its ZIP code locks lapse. */
  expiresAt?: string;
  /** Stripe PaymentIntent behind a one-time prepaid purchase, so a refund can find and release it. */
  stripePaymentIntentId?: string;
  /** Set when the first payment arrived but another loan officer had already paid for pendingZip. */
  zipLockConflict?: { zip: string; at: string };
  /** An add-on (an extra ZIP code): holds its ZIP code but grants no plan access on its own. */
  addon?: "extra_zip";
}

/** The three surfaces the AI assistant runs on — see src/lib/ai/prompts.ts. */
export type AssistantMode = "public_site" | "mlo_dashboard" | "lead_qualification";

export type ChatRole = "user" | "assistant";

export type ConsumerLeadType = "buyer" | "seller" | "refinance" | "other";

export interface ChatMessageRecord {
  id: string;
  role: ChatRole;
  content: string;
  createdAt: string;
  /** Set on assistant-side messages the loan officer typed during a Live Takeover (not the AI). */
  author?: "officer";
  /** First name of the officer who typed it, shown to the borrower above the message. */
  authorName?: string;
}

/**
 * Structured slots the assistant fills in during a lead-qualification
 * conversation. Distinct from BorrowerAnswers/LoanProgram (the deterministic
 * intake flow's model) because "seller" leads aren't borrowers at all —
 * this is a lighter, chat-native shape the AI provider populates via tool use.
 */
export interface ChatCapturedFields {
  name?: string;
  email?: string;
  phone?: string;
  city?: string;
  state?: string;
  leadType?: ConsumerLeadType;
  urgency?: Urgency;
  /** Explicit contact-consent capture — required before any outbound follow-up. */
  consent?: boolean;
  /** 5-digit ZIP code of the property or search area. Routes the lead to that ZIP code's paying loan officer. */
  zip?: string;
  /** The loan program the borrower named or asked about. */
  program?: LoanProgram;
  /** The borrower's price range or budget in their own words, e.g. "around $380,000". */
  priceRange?: string;
  /** How soon the borrower wants to move. The first three values are the ones the readiness score gives points for. */
  timeline?: "lt_30" | "1_3_months" | "3_6_months" | "6_plus_months" | "unsure";
  occupancy?: PropertyOccupancy;
  propertyType?: "single_family" | "condo" | "townhouse" | "multi_family" | "manufactured";
  /** Self-reported credit range, in the bands the intake form uses. Never a pulled score. */
  creditTier?: "740-850" | "670-739" | "620-669" | "580-619" | "unknown";
  purpose?: LoanPurpose;
}

export interface ChatSessionRecord {
  id: string;
  mode: AssistantMode;
  createdAt: string;
  updatedAt: string;
  /** Set for mlo_dashboard sessions — the signed-in session's `sub` (src/lib/session.ts). */
  userId?: string;
  /** Linked once a lead_qualification conversation is routed into the CRM. */
  borrowerLeadId?: string;
  crmLeadId?: string;
  funnelSource?: string;
  messages: ChatMessageRecord[];
  capturedFields: ChatCapturedFields;
  /** Populated by the AI provider once it has enough signal — see chat-agent.ts. */
  summary?: string;
  /** 0-100 lead-quality estimate, distinct from qualification.ts's program-fit scoring. */
  leadScore?: number;
  recommendedAction?: string;
  status: "active" | "qualified" | "closed";
  /** UTC day (YYYY-MM-DD) that usageCount counts model-answered messages for — the daily cap in chat-agent.ts. */
  usageDay?: string;
  usageCount?: number;
  /** Set for borrower chats started on a loan officer's own page (/lo/[slug]): that officer's account id and page slug. */
  officerUserId?: string;
  officerSlug?: string;
  /** Who answers the borrower: Cerebro (default) or the loan officer after a Live Takeover. */
  handledBy?: "ai" | "officer";
  /**
   * public_site only: a one-way hash of the visitor's network address (never the address), so
   * the Free visitor message cap counts one device's chats per day.
   */
  visitorKey?: string;
  /**
   * public_site only: who Cerebro is talking to, set from the tools it uses. Only "officer"
   * chats count toward the visitor cap; homebuyer chats are never capped.
   */
  audience?: "officer" | "borrower";
  handledByChangedAt?: string;
  /** Channels the visitor asked not to be contacted on before there was a lead to record it on. */
  optOutChannels?: ConsentChannel[];
  /** When and from where they said yes to being contacted. Moves to the consent record once there is a lead. */
  consentGiven?: { at: string; ipAddress?: string };
  /** The language they picked for this chat. Never used to score or route them. */
  language?: "en" | "es";
}

export type AutopilotPageType = "profile" | "landing_page" | "seo" | "chatbot" | "lead_form";

export type AutopilotChangeType =
  | "headline"
  | "cta"
  | "chatbot_greeting"
  | "lead_form_helper_text"
  | "audience_positioning"
  | "local_market_wording"
  | "seo_title"
  | "seo_meta_description"
  | "profile_completeness"
  | "trust_copy"
  | "rate_apr_language"
  | "guaranteed_savings_language"
  | "loan_approval_language"
  | "compliance_disclosure"
  | "license_nmls_change"
  | "brand_claim_change"
  | "live_publish"
  | "paid_ad_copy"
  | "sms_email_send"
  | "platform_settings_change";

export type AutopilotRiskLevel = "low" | "medium" | "high";

export type AutopilotChangeStatus =
  | "proposed"
  | "auto_applied"
  | "needs_approval"
  | "rejected"
  | "rolled_back";

export interface WebsiteAutopilotChange {
  id: string;
  userId?: string;
  mloProfileId?: string;
  pageType: AutopilotPageType;
  changeType: AutopilotChangeType;
  title: string;
  beforeText?: string;
  afterText: string;
  reason: string;
  expectedBenefit: string;
  riskLevel: AutopilotRiskLevel;
  status: AutopilotChangeStatus;
  autoApplied: boolean;
  requiresApproval: boolean;
  createdAt: string;
  updatedAt: string;
  /** How to undo this change if it was applied — e.g. restore beforeText via the WordPress REST API. Optional: only meaningful once a change has actually been applied somewhere. */
  rollbackNote?: string;
  /** Set when this change targets a specific WordPress page/post (src/lib/wordpress.ts). */
  wordpressPostId?: number;
  wordpressSlug?: string;
}

/** Compact snapshot of a change shown in an AutopilotRunRecord's history list — avoids re-fetching full WebsiteAutopilotChange records to render history. */
export interface AutopilotRunChangeSummary {
  id: string;
  title: string;
  changeType: AutopilotChangeType;
  riskLevel: AutopilotRiskLevel;
  status: AutopilotChangeStatus;
  expectedBenefit: string;
}

/**
 * One logged run of the Website Autopilot Command Center — "YPNUS improved
 * these items for you." Distinct from WebsiteAutopilotChange (one edit): a
 * run groups everything generated together with the plan-level score/summary
 * so the MLO sees history, not a pile of individual changes to manage.
 */
export interface AutopilotRunRecord {
  id: string;
  userId?: string;
  mloProfileId?: string;
  pageType: AutopilotPageType;
  pageLabel?: string;
  createdAt: string;
  score: number;
  summaryForMlo: string;
  autoAppliedCount: number;
  needsApprovalCount: number;
  changeCount: number;
  topChanges: AutopilotRunChangeSummary[];
  /** Always true tonight — no run has ever published live. */
  dryRun: boolean;
  /** WordPress Autopilot's enabled flag at run time, for display only. */
  wordpressLive: boolean;
}

export type AgentOnboardingGoal = "speed_to_lead" | "nurture_to_booking" | "partner_growth";
export type AgentOnboardingStatus = "draft" | "ready" | "active";

/** The officer's headshot, stored at data/officer-photos/<userId>.<ext> (see src/lib/officer-profile.ts). */
export interface OfficerPhotoRecord {
  ext: "jpg" | "png" | "webp";
  bytes: number;
  updatedAt: string;
}

/** Who the loan officer is: collected in onboarding step 1 and shown on their /lo/[slug] page. */
export interface OfficerProfileRecord {
  fullName: string;
  /** NMLS ID, digits only (4-10). */
  nmlsId: string;
  /** US phone number as 10 digits (no country code). */
  phone: string;
  company?: string;
  /** The company's NMLS ID (printed next to the officer's when set). */
  companyNmlsId?: string;
  /** States the officer is licensed in; used to block messages to other states. */
  licenses?: OfficerLicense[];
  /** "lender" prints Equal Housing Lender; default Equal Housing Opportunity. */
  equalHousing?: "opportunity" | "lender";
  /** Public page slug: the name plus a short id derived from the account id. */
  slug: string;
  updatedAt: string;
}

/** What an officer shows on their ZIP code pages (/dashboard/zip-page). See src/lib/zip-page-settings.ts. */
export interface ZipPageSettings {
  /** Their own business on Google. */
  reviewsUrl?: string;
  /** Google's "Embed a map" address for that business. Google serves the live rating in it. */
  mapEmbedUrl?: string;
  /** They asked for the monthly payment estimate on pages that carry their name. Off by default. */
  paymentEstimate?: true;
  /** They don't want their name on the monthly "Watch my neighborhood" emails. */
  hideFromAlerts?: true;
  updatedAt: string;
}

/** Per-MLO activation policy for Cerebro's real lead-follow-up agent. */
export interface AgentOnboardingRecord {
  userId: string;
  email: string;
  status: AgentOnboardingStatus;
  completedStep: number;
  goal: AgentOnboardingGoal;
  goalDescription: string;
  territoryZip?: string;
  connections: {
    email: boolean;
    sms: boolean;
    calendar: boolean;
    crm: boolean;
  };
  autonomy: "approval_first" | "autonomous_with_guardrails";
  /** The officer's setup choice for borrower emails. Copied onto their officer record, which Cerebro reads. */
  replyMode?: OfficerReplyMode;
  confidenceThreshold: number;
  testPassedAt?: string;
  activatedAt?: string;
  /** Set while automatic check-in emails to past clients are on: since when, and the statement the officer agreed to. */
  pastClientEmails?: { onSince: string; statement: string };
  /** Loan officer profile (name, NMLS ID, phone, company, headshot). Optional for accounts onboarded before it existed. */
  officerProfile?: OfficerProfileRecord;
  /** Headshot metadata. Set only by the server after a validated upload (POST /api/onboarding/photo). */
  officerPhoto?: OfficerPhotoRecord;
  /** Set only through /api/zip-page. */
  zipPage?: ZipPageSettings;
  createdAt: string;
  updatedAt: string;
}

/** One verified live Stripe payment (an `invoice.paid` for a subscription). The invoice id is the dedupe key. */
export interface PaymentConversionRecord {
  id: string;
  eventId: string;
  recordedAt: string;
  paidAt: string;
  stripeCustomerId: string;
  stripeSubscriptionId: string;
  amountPaidCents: number;
  currency: string;
  billingReason?: string;
}

/**
 * One Google Ads conversion, kept so ad results can be checked against real accounts and payments
 * (docs/GOOGLE_ADS.md). Written only while Google Ads tracking is on. Holds no plain email.
 */
export interface AdConversionRecord {
  /** The transaction id Google Ads counts once: the account id, the checkout session id or the invoice id. */
  id: string;
  /**
   * signup: a new free account or a $0 trial. purchase: a paid checkout. first_payment: a trial's first
   * charge, which happens with no browser open, so only an offline upload can report it.
   */
  kind: "signup" | "purchase" | "first_payment";
  recordedAt: string;
  valueCents: number;
  currency: string;
  /** The ad click behind it, when there was one. */
  click?: AdClick;
  accountId?: string;
  stripeCustomerId?: string;
  stripeSubscriptionId?: string;
  checkoutSessionId?: string;
  emailSha256?: string;
  /** When the buyer's browser sent it to Google. Missing: Google has not been told. */
  sentAt?: string;
}

/** A YPN USA sign-in identity, owned by this app since the move off WordPress. */
export interface AccountRecord {
  id: string;
  /** Lowercased, trimmed. The sign-in identifier: accounts sign in with emailed one-time links, never passwords. */
  email: string;
  role: "mlo" | "admin";
  createdAt: string;
  lastLoginAt?: string;
  /** How the account first appeared: self-serve sign-up or a Stripe checkout. */
  source: "email_signup" | "stripe_checkout";
  name?: string;
  /** The Google ad click that led to this account, when there was one. */
  adClick?: AdClick;
  /** Set by the owner at /admin/accounts: the account can't sign in, and its open sessions stop working. */
  suspendedAt?: string;
  /** The owner's note on why, shown only on the admin pages. */
  suspendedReason?: string;
  /**
   * The site owner looked this NMLS ID up on NMLS Consumer Access and it is this person's. Holds the ID
   * and name that were checked, so changing either one on the profile undoes it (see nmlsCheckedAt).
   */
  nmlsCheck?: { nmlsId: string; fullName: string; at: string };
}

/**
 * One owner action on a loan officer account (/admin/accounts), kept so every change can be
 * traced: who did it, to which account, when, and what changed. Never holds a password,
 * a sign-in link or a payment detail.
 */
export interface AdminAuditRecord {
  id: string;
  at: string;
  actorEmail: string;
  action: "rename" | "suspend" | "reactivate" | "send_sign_in_link" | "check_nmls_id";
  accountId: string;
  accountEmail: string;
  detail?: string;
}

/** A single-use emailed sign-in link. Only the SHA-256 of the token is stored. */
export interface LoginTokenRecord {
  tokenHash: string;
  email: string;
  next: string;
  createdAt: string;
  expiresAt: string;
  usedAt?: string;
  /** The Google ad click of the browser that asked for the link, which may not be the one that opens it. */
  adClick?: AdClick;
}

/**
 * A first-week marketing kit Cerebro drafts live for a visiting loan officer (bio, Google Business
 * Profile copy, a first blog post and a welcome email). Drafts only: nothing here is published or sent.
 */
export interface StarterKitRecord {
  id: string;
  createdAt: string;
  /** Chat session that produced it. */
  sessionId: string;
  officerName: string;
  city: string;
  state: string;
  zip?: string;
  /** Only when the officer typed it; never invented. */
  nmlsId?: string;
  bio: string;
  gbpDescription: string;
  gbpPost: string;
  blogTitle: string;
  blogPost: string;
  welcomeEmailSubject: string;
  welcomeEmailBody: string;
  /**
   * Free preview kits (preview: true) hold the bio and the blog post's title and opening only;
   * the other fields are empty and the kit page shows them as paid-plan pieces.
   */
  blogOpening?: string;
  preview?: boolean;
  /** Lines the server added (disclosures) or reminders for the officer. */
  complianceNotes: string[];
}

/** A loan officer who talked to Cerebro on the public site and agreed to hear from YPN USA. */
export interface OfficerProspectRecord {
  id: string;
  createdAt: string;
  updatedAt: string;
  sessionId: string;
  name: string;
  email?: string;
  phone?: string;
  zip?: string;
  city?: string;
  state?: string;
  planInterest?: string;
  /** True only when they said YPN USA may contact them. */
  consent: boolean;
  starterKitId?: string;
  notes?: string;
}

/**
 * Something Cerebro drafted for a loan officer: a borrower's callback request, a follow-up, a
 * marketing piece. Some email kinds go out on their own in the officer's "live" mode after the
 * consent and compliance checks (src/lib/cerebro-dispatch.ts); everything else waits for the
 * officer's approval.
 */
export interface CerebroQueuedActionRecord {
  id: string;
  createdAt: string;
  updatedAt: string;
  loId: string;
  borrowerLeadId: string;
  kind: "callback_request" | "follow_up_draft" | "nudge_draft" | "rate_alert_draft" | "prequal_request" | "prequal_letter_draft" | "review_request_draft" | "past_client_checkin_draft" | "lead_pick_draft" | "social_post_draft" | "marketing_email_draft";
  /** sent: Cerebro emailed it. held: waiting on something (see holdReason), retried later. */
  status: "awaiting_approval" | "approved" | "dismissed" | "sent" | "held";
  sentAt?: string;
  /**
   * Set while Cerebro is emailing it (from claim to result). While it is fresh the officer can't
   * approve, edit or dismiss it and nothing rewrites it, so what goes out is what was checked.
   */
  sendingAt?: string;
  /** When the officer approved it; kept through holds so a later send knows a person reviewed it. */
  approvedAt?: string;
  /** The loan officer (their id) who approved or dismissed it, and when and where they did. */
  decidedBy?: string;
  decidedAt?: string;
  decidedVia?: "dashboard" | "cerebro_chat";
  /**
   * Cerebro's wording before the officer's first edit, kept so a reviewer can see what changed.
   * Absent when the officer approved the draft as written.
   */
  originalBody?: string;
  originalSubject?: string;
  /** Why it hasn't gone out yet. On an awaiting_approval item, what the officer needs to do. */
  holdReason?: string;
  /** "social": a post for the officer to put on their own social pages (weekly marketing). */
  channel: "phone" | "text" | "email" | "social";
  /** The borrower's own words for when to reach them, e.g. "weekday evenings after 6". */
  preferredWindow?: string;
  subject?: string;
  body: string;
  source: "public_chat" | "officer_chat" | "follow_up_run" | "stage_change" | "follow_up_day" | "letter_desk";
  /** On a past-client check-in: which one ("6mo", "1yr"...), so each is drafted once. */
  checkInMilestone?: string;
  /** On a lead pick (lead_pick_draft): why Cerebro picked this borrower, shown above the draft. */
  pickReason?: string;
}

/** One borrower Cerebro picked for an officer to contact, with the reason. Holds no name or contact detail. */
export interface LeadAgentPick {
  leadId: string;
  /** Readiness score, 0 to 100, at the time of the run. */
  score: number;
  band: "hot" | "warm" | "nurture";
  /** The event that put the borrower on the list, when there was one. */
  signal?: "returned" | "asked_for_rates" | "asked_for_prequal" | "booked" | "missed_call" | "gone_quiet" | "loan_milestone";
  /** Plain words for the officer: what happened and the score, e.g. "Asked for a prequalification 1 day ago. Readiness 70 (rule-based score)." */
  reason: string;
  /** draft: an email is waiting for approval. call: nothing to send, call them. none: nothing for the officer to do now. */
  nextStep: "draft" | "call" | "none";
  /** What to do next, in plain words. */
  note: string;
  /** The queue item this pick points at: its own draft, or a past-client check-in. */
  actionId?: string;
}

/**
 * One run of Cerebro's lead agent for one loan officer (src/lib/lead-agent/run.ts): up to five
 * borrowers worth contacting today. Shown on /dashboard/activity and in the morning email.
 */
export interface LeadAgentRunRecord {
  id: string;
  officerId: string;
  /** The officer's local day (YYYY-MM-DD). The daily run happens once per day. */
  ranOn: string;
  createdAt: string;
  /** daily: the morning run. chat: the officer asked Cerebro to run it now. */
  trigger: "daily" | "chat";
  /** Which kind of readiness score ranked the leads, so it is never called machine learning while it is fixed points. */
  scoreKind: "rule_based" | "learned";
  leadsLooked: number;
  picks: LeadAgentPick[];
  draftsQueued: number;
}

/**
 * A page title or search description Cerebro (or an admin) set as data, applied by
 * marketingMetadata at render time, so it goes live without a release. Every record keeps the
 * value it replaced so it can be rolled back.
 */
export interface SiteOverrideRecord {
  id: string;
  path: string;
  /** "headline" is the homepage's main heading (first sentence of its h1), edited by an admin only. */
  field: "title" | "description" | "headline";
  value: string;
  /** What the page showed before (the coded default or an earlier override). */
  previousValue?: string;
  status: "proposed" | "live" | "reverted" | "rejected";
  source: "cerebro_auto" | "admin";
  reason: string;
  /** Search numbers behind the change, e.g. "1,240 impressions, 0.4% CTR, position 8.2". */
  evidence?: string;
  createdAt: string;
  appliedAt?: string;
  revertedAt?: string;
  /** Result of the live check after applying, e.g. "ok" or why it was rolled back. */
  checkResult?: string;
}

export interface SiteOptimizerState {
  lastRunAt?: string;
  lastRunSummary?: string;
  /** Version of the optimizer that produced the last finished run; a different version reruns on the next tick. */
  runVersion?: number;
}

/** Contact channels covered by the consent ledger (TCPA: texts and calls; CAN-SPAM: email). */
export type ConsentChannel = "sms" | "call" | "email" | "ai_voice";

/**
 * One consent event for one borrower and one channel. Append-only: the newest record for a
 * lead and channel wins, so the history of grants and opt-outs is kept for audit.
 */
export interface ConsentRecord {
  id: string;
  borrowerLeadId: string;
  channel: ConsentChannel;
  granted: boolean;
  /** Where it came from, e.g. "intake_form", "sms_stop", "officer_marked". */
  source: string;
  /** The exact consent wording the borrower saw, when there was one (encrypted at rest). */
  textShown?: string;
  /** A short fingerprint of that wording, so every lead who agreed to the same version can be found. */
  textVersion?: string;
  /** The page, embed or funnel the consent was given on, as the capture point reported it. */
  capturedOn?: string;
  /** The ZIP code the borrower gave with it. */
  zip?: string;
  at: string;
  /** Ledger ordering for a direct choice after a clock-skewed entry. The event time stays in at. */
  precedenceAt?: string;
  /** The IP address the consent came from (encrypted at rest). Missing means it was not recorded. */
  ipAddress?: string;
  /** This entry's place in the tamper-evident chain (src/lib/consent-vault.ts). Missing on entries from before it. */
  seal?: { seq: number; prevHash: string; detailHash: string; hash: string };
  /** Makes the fingerprint of the wording and IP address impossible to guess from (encrypted at rest). */
  sealSalt?: string;
  /** Set when a privacy erase removed the wording and IP address from an opt-out that is kept. */
  detailErasedAt?: string;
}

/** The end of the consent chain, and the links whose entries a privacy erase removed. */
export interface ConsentChainState {
  seq: number;
  hash: string;
  erased: Array<{ seq: number; prevHash: string; hash: string; at: string }>;
}

/**
 * One entry in the loan officer text opt-in ledger (ypnus.com/sms-opt-in), keyed by mobile
 * number. Newest entry for a number wins: a STOP reply adds `granted: false`. Separate from the
 * borrower consent ledger above, which is keyed by borrower lead.
 */
export interface SmsOptInRecord {
  id: string;
  /** 10-digit US mobile number (encrypted at rest). */
  phone: string;
  granted: boolean;
  /** Where it came from: "lo_sms_opt_in_page", "sms_stop", "sms_start". */
  source: string;
  /** Name or business name, when given (encrypted at rest). */
  name?: string;
  /** The exact consent wording shown beside the box (encrypted at rest). */
  textShown?: string;
  /** Page the opt-in was submitted from. */
  pageUrl?: string;
  at: string;
}

/**
 * A phone number that replied STOP, or START after one (src/lib/sms-stops.ts). The newest entry for
 * a number wins, for every loan officer and whether or not the number is on a lead.
 */
export interface SmsStopRecord {
  id: string;
  /** phoneKey() of the number: digits only (encrypted at rest). */
  phone: string;
  stopped: boolean;
  /** "sms_stop" or "sms_start". */
  source: string;
  at: string;
}

/** A webhook or job key already handled, so a retried delivery is not processed twice. */
export interface ProcessedKeyRecord {
  key: string;
  scope: string;
  at: string;
  /** Id of what the first delivery created, returned again on a duplicate. */
  ref?: string;
}

/** A loan officer's phone or browser that receives push alerts (upgrade 3.4). */
export interface PushSubscriptionRecord {
  id: string;
  /** Account id of the officer the alerts are for. */
  userId: string;
  /** Push service URL and keys from the browser. Encrypted at rest; never logged. */
  endpoint: string;
  keys: { p256dh: string; auth: string };
  createdAt: string;
  lastSentAt?: string;
}

/**
 * A loan officer's link to their own CRM (upgrade 2), usually through Zapier. YPN USA posts
 * lead events to outboundUrl, signed with signingSecret; the CRM posts status changes back
 * to /api/webhooks/crm/{id} with the inbound token.
 */
export interface CrmConnectionRecord {
  id: string;
  /** Account id of the officer who owns the link. */
  userId: string;
  /** Where lead events go (for example a Zapier catch hook). Encrypted at rest; never logged. */
  outboundUrl: string;
  /** Signs every outbound event (HMAC-SHA256). Encrypted at rest; never logged. */
  signingSecret: string;
  /** SHA-256 of the token the CRM sends with updates. The token itself is shown once. */
  inboundTokenHash: string;
  enabled: boolean;
  createdAt: string;
  updatedAt: string;
  lastOutboundAt?: string;
  lastOutboundOk?: boolean;
  lastInboundAt?: string;
}

/** One lead event sent (or waiting to be sent) to an officer's CRM. Holds no borrower details. */
export interface CrmDeliveryRecord {
  id: string;
  connectionId: string;
  userId: string;
  event: "lead.created" | "test";
  borrowerLeadId?: string;
  status: "pending" | "sent" | "failed";
  attempts: number;
  createdAt: string;
  nextAttemptAt?: string;
  sentAt?: string;
  /** HTTP status of the last try, or 0 when it never connected. */
  lastHttpStatus?: number;
  /** Short reason code for the last failure (no URLs, no borrower details). */
  lastError?: string;
  /** Set while one server process is sending it; others leave it alone until claimUntil. */
  claimId?: string;
  claimUntil?: string;
}

/**
 * Free-plan allowance used per account per UTC day (src/lib/free-tier.ts): the one real
 * Cerebro action a free officer gets each day (a drafted post, follow-up or tool run).
 */
export interface FreeUsageRecord {
  userId: string;
  /** UTC day, YYYY-MM-DD. */
  day: string;
  actions: number;
}

/** One LinkedIn article Cerebro drafted for a loan officer to post from their own profile. */
export interface LinkedInArticleRecord {
  id: string;
  /** Calendar month it counts against, YYYY-MM (UTC). */
  month: string;
  title: string;
  /** Article body with the officer's compliance lines and borrower page link already added. */
  body: string;
  /** "ai" when Cerebro wrote it, "template" when no AI provider was available. */
  source: "ai" | "template";
  createdAt: string;
}

/**
 * The officer's marketing kit: the "Powered by YPN USA" website badge and their LinkedIn
 * article drafts. Kept apart from the onboarding record so onboarding saves can't drop it.
 */
/**
 * Free business listings checklist (/dashboard/listings): the business address the officer
 * wants on directories, and which free directories they have marked as done. The officer signs
 * up on each site themselves; nothing is sent anywhere from here.
 */
export interface LocalListingsRecord {
  userId: string;
  address?: {
    street: string;
    /** Suite or unit, optional. */
    street2?: string;
    city: string;
    /** Two-letter state code. */
    state: string;
    /** Five-digit ZIP code. */
    zip: string;
  };
  /** True when the officer works from home and should hide the street address (service area only). */
  hideAddress: boolean;
  /** Ids of the directories marked done (see LISTING_SITES in @/lib/local-listings). */
  done: string[];
  /** Ids of directories filled in but still waiting for the site's code (a postcard can take two weeks). */
  waiting?: string[];
  updatedAt: string;
}

/** The last website SEO check a loan officer ran on their own site (/dashboard/website-seo). */
export interface WebsiteSeoCheckRecord {
  userId: string;
  /** The address they checked, normalized. */
  url: string;
  /** City and state they asked us to look for, when they typed them in the form. */
  city?: string;
  state?: string;
  score: number;
  checkedAt: string;
  /** The full report, as returned by analyzeWebsite in @/lib/website-seo/analyze. */
  report: unknown;
  /** Where the monthly re-check email goes (the officer's sign-in email). */
  email?: string;
  /** False once the officer turns off (or unsubscribes from) the monthly re-check email. */
  monthlyEmail?: boolean;
  /** Random id used in the monthly email's unsubscribe link. */
  monthlyId?: string;
  /** Score before the latest check, for "up 6 points". */
  previousScore?: number;
  /** When the last monthly re-check ran. */
  lastMonthlyAt?: string;
  /** Up to 3 competitor websites the officer compared against, and the last comparison. */
  competitorUrls?: string[];
  competitors?: unknown;
  competitorsCheckedAt?: string;
  /** The last Website Autopilot review of this page (SiteReview in @/lib/website-seo/autopilot-review), so chat can link to its preview. */
  autopilotReview?: unknown;
  autopilotReviewedAt?: string;
}

export interface MarketingKitRecord {
  userId: string;
  /** Host of the first outside website seen showing the officer's badge (from the image request's Referer). */
  badgeHost?: string;
  badgeFirstSeenAt?: string;
  badgeLastSeenAt?: string;
  linkedinArticles: LinkedInArticleRecord[];
}

/**
 * "Neighbor lock alert": a ZIP code just locked to a paying loan officer, and the nearest ZIP codes
 * that were still open at that moment, each with ready-to-copy outreach text. Written by the
 * post-lock hook (@/lib/zip-scarcity); nothing here is ever sent automatically. Holds no name or
 * email: `ownerRef` is an opaque subscription id.
 */
export interface ZipScarcityNeighborRecord {
  zip: string;
  city: string;
  state: string;
  /** Straight-line miles between ZIP code centers. "Nearby", not "bordering". */
  miles: number;
  outreach: {
    email_fomo: { subject: string; body: string };
    linkedin_dm: { body: string };
    branch_audit_pitch: { body: string };
  };
}

export interface ZipScarcityEventRecord {
  id: string;
  createdAt: string;
  lockedZip: string;
  lockedCity: string;
  lockedState: string;
  ownerRef: string;
  trigger: "checkout" | "first_payment" | "replacement";
  neighbors: ZipScarcityNeighborRecord[];
  /** Nearby ZIP codes the ledger couldn't answer for at the time; never listed as open. */
  unknownCount: number;
  checkedCount: number;
}

export type MloDripStepId = "day_1_free_account" | "day_3_exclusive_zip" | "day_6_cerebro" | "day_10_plans" | "day_14_last_note";

/** One loan officer's place in the free-account email series (src/lib/mlo-drip.ts). One per address, ever. */
export interface MloDripEnrollmentRecord {
  id: string;
  /** Lowercased, trimmed. */
  email: string;
  /** When the account was created; step timing counts from here. */
  enrolledAt: string;
  sent: Array<{ step: MloDripStepId; at: string }>;
  /** Steps that came due too late to send. */
  skipped: MloDripStepId[];
  /** "unsubscribed" is permanent for the address. "converted": they bought a plan or started a trial. */
  status: "active" | "completed" | "unsubscribed" | "converted";
  statusAt?: string;
  /** Set while one run is sending a step, so a second run cannot send it too. */
  sending?: { step: MloDripStepId; at: string };
  /** "form": they asked for emails on a website form and have no account yet. Absent: a free account. */
  origin?: "form";
}

export interface MloDripState {
  /** First time the series ran switched on. Accounts created before it are never enrolled. */
  enabledAt?: string;
  /** First time form follow-up ran switched on. Form submissions before it are never enrolled. */
  formEnabledAt?: string;
  enrollments: MloDripEnrollmentRecord[];
}

/**
 * One loan officer's game progress on the dashboard (src/lib/progress.ts): points, weekly goal,
 * streak and badges. Holds no borrower detail beyond record ids inside the dedupe keys. Points are
 * for fun only: they are never worth money, credits or plan time.
 */
export interface OfficerProgressRecord {
  /** Signed-in account id (session.sub). */
  userId: string;
  createdAt: string;
  updatedAt: string;
  points: number;
  /** Moves finished, ever. */
  moves: number;
  /** The officer's ISO week (YYYY-Www) that weekMoves counts. */
  week: string;
  weekMoves: number;
  /** The last week the goal was met, and how many weeks in a row that makes. */
  goalWeek?: string;
  streak: number;
  bestStreak: number;
  /** Keys of moves already paid, newest last, so nothing pays twice. Trimmed. */
  paid: string[];
  /** Keys of one-time setup steps already paid. Never trimmed. */
  milestones: string[];
  badges: Array<{ id: string; at: string }>;
  /** Moves put off with "Not now": move key to the ISO time it comes back. */
  snoozed: Record<string, string>;
}

/**
 * A closed loan from a loan officer's own list, uploaded at /dashboard/past-clients. It is not a
 * lead: nothing is sent to these people by the site, and only the officer who uploaded it sees it.
 */
export interface PastClientRecord {
  id: string;
  /** Signed-in account that uploaded it. */
  ownerUserId: string;
  importedAt: string;
  /** Personal fields, encrypted at rest. */
  borrowerName: string;
  propertyAddress?: string;
  email?: string;
  phone?: string;
  zipCode?: string;
  loanAmountUsd?: number;
  /** Note rate in percent, as the officer's file stated it. */
  ratePct?: number;
  /** YYYY-MM-DD */
  closeDate?: string;
  /** Loan-to-value estimate in percent, as the officer's file stated it. */
  ltvPct?: number;
  /** What the home was worth when the loan closed: its price or appraised value, as the officer's file stated it. */
  homeValueUsd?: number;
  contactedAt?: string;
  /** When Cerebro last sent this client a check-in email by itself (src/lib/past-clients/auto-emails.ts). */
  autoEmailedAt?: string;
  /** The client asked not to be contacted. Kept when the list is replaced or removed. */
  doNotContactAt?: string;
  /** Set when a privacy request erased this person: keyed hashes of their email and phone, so the refusal still holds. Everything else is gone. */
  refusalKeys?: string[];
}

/**
 * One phone call Cerebro handled on a loan officer's own line (src/lib/voice/call-log.ts). What was
 * said is on the linked chat, cleaned the same way as a web chat. No audio is kept.
 */
export interface VoiceCallRecord {
  id: string;
  callSid?: string;
  officerUserId: string;
  direction: "inbound" | "outbound";
  /** The other person's number, as phoneKey() writes it. */
  phone: string;
  /** Outbound only: the lead we called. */
  borrowerLeadId?: string;
  /** Outbound only: the AI-voice consent the call relied on. */
  consentId?: string;
  startedAt: string;
  updatedAt: string;
  /** The exact words said before anything else, and their fingerprint. */
  disclosure: string;
  disclosureVersion: string;
  /** False when the call never got that far: voicemail, no pickup, or put straight through while Cerebro is paused. */
  disclosurePlayed: boolean;
  /** Their answer to "is that OK?". Missing until they give one. */
  agreed?: boolean;
  answeredAt?: string;
  sessionId?: string;
  outcome: "started" | "talking" | "declined" | "connecting" | "transferred" | "not_answered" | "opted_out" | "voicemail" | "failed";
}

/** One saved open house (/dashboard/open-house). Its public page is /open-house/{slug}. */
export interface OpenHouseRecord {
  id: string;
  slug: string;
  ownerUserId: string;
  createdAt: string;
  updatedAt: string;
  address: string;
  /** Date and time line as the officer typed it. */
  when?: string;
  priceUsd: number;
  downPaymentPct: number;
  /** The rate the officer entered for the example, in percent. Never filled in by Cerebro. */
  ratePct: number;
  aprPct: number;
  termYears: number;
  taxYearlyUsd: number;
  insuranceYearlyUsd: number;
  hoaMonthlyUsd: number;
  /** Mortgage insurance the officer entered. 0 when they left it blank. */
  miMonthlyUsd: number;
  /** When the rate and APR above were last entered. The example is hidden once they are old. */
  figuresAt: string;
  partnerName?: string;
  partnerCompany?: string;
  partnerLicense?: string;
  /** The agent's record (src/lib/partner-agents.ts), when the officer added their email. */
  partnerAgentId?: string;
}

/** A real estate agent a loan officer runs open houses with. "confirmed" is set only by the agent's own click. */
export interface PartnerAgentRecord {
  id: string;
  ownerUserId: string;
  createdAt: string;
  /** Lowercased. Encrypted at rest. */
  email: string;
  name: string;
  company?: string;
  license?: string;
  /** "stopped" counts for every loan officer who has this address. */
  status: "invited" | "confirmed" | "stopped";
  /** When each "do you want these?" email went out. */
  invites: string[];
  confirmedAt?: string;
  stoppedAt?: string;
}

/** One buyer who pressed yes to one agent getting their contact details, with the exact words shown. */
export interface AgentShareRecord {
  id: string;
  borrowerLeadId: string;
  partnerAgentId: string;
  openHouseId: string;
  at: string;
  /** Encrypted at rest. */
  textShown: string;
  textVersion: string;
}

/** Someone who asked for the monthly email about one ZIP code. See src/lib/neighborhood-alerts.ts. */
export interface NeighborhoodWatchRecord {
  id: string;
  /** Encrypted at rest. */
  email: string;
  zipCode: string;
  lang: "en" | "es";
  /** The home price they typed, if they did. Encrypted at rest. */
  homeValueUsd?: number;
  /** "pending" until they press yes in the one email that asks. */
  status: "pending" | "active" | "stopped";
  createdAt: string;
  confirmedAt?: string;
  stoppedAt?: string;
  /** When each "please confirm" email went out. */
  asks: string[];
  /** The words beside the button, encrypted at rest, and their version. */
  textShown: string;
  textVersion: string;
  /** The price index when they signed up, to move the home price they typed. */
  basePrice?: { seriesId: string; date: string; value: number };
  /** The average rate the last email (or the sign-up) used. */
  lastRate?: { rate30: number; date: string };
  /** When the next email is due. */
  nextAt?: string;
  sent: number;
}

export interface DbShape {
  loanOfficers: LoanOfficerRecord[];
  sessions: IntakeSessionRecord[];
  borrowerLeads: BorrowerLeadRecord[];
  crmLeads: CrmLeadRecord[];
  loAlerts: LoAlertRecord[];
  followUps: ScheduledFollowUpRecord[];
  appointments: AppointmentRecord[];
  analyticsEvents: AnalyticsEventRecord[];
  demoRequests: DemoRequestRecord[];
  propertyEvaluations: PropertyEvaluationRecord[];
  revenueSubscriptions: RevenueSubscriptionRecord[];
  chatSessions: ChatSessionRecord[];
  websiteAutopilotChanges: WebsiteAutopilotChange[];
  autopilotRuns: AutopilotRunRecord[];
  paymentConversions: PaymentConversionRecord[];
  adConversions: AdConversionRecord[];
  agentOnboarding: AgentOnboardingRecord[];
  accounts: AccountRecord[];
  loginTokens: LoginTokenRecord[];
  starterKits: StarterKitRecord[];
  officerProspects: OfficerProspectRecord[];
  cerebroActions: CerebroQueuedActionRecord[];
  leadAgentRuns: LeadAgentRunRecord[];
  siteOverrides: SiteOverrideRecord[];
  siteOptimizer: SiteOptimizerState;
  mloDrip: MloDripState;
  consents: ConsentRecord[];
  consentChain: ConsentChainState;
  smsOptIns: SmsOptInRecord[];
  smsStops: SmsStopRecord[];
  processedKeys: ProcessedKeyRecord[];
  pushSubscriptions: PushSubscriptionRecord[];
  crmConnections: CrmConnectionRecord[];
  crmDeliveries: CrmDeliveryRecord[];
  freeUsage: FreeUsageRecord[];
  marketingKits: MarketingKitRecord[];
  zipScarcityEvents: ZipScarcityEventRecord[];
  localListings: LocalListingsRecord[];
  websiteSeoChecks: WebsiteSeoCheckRecord[];
  adminAudit: AdminAuditRecord[];
  officerProgress: OfficerProgressRecord[];
  pastClients: PastClientRecord[];
  openHouses: OpenHouseRecord[];
  voiceCalls: VoiceCallRecord[];
  partnerAgents: PartnerAgentRecord[];
  agentShares: AgentShareRecord[];
  neighborhoodWatches: NeighborhoodWatchRecord[];
}
