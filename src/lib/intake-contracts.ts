import type {
  BorrowerAnswers,
  LoanProgram,
} from "./types";

export type IntakeAssistantInputKind =
  | "text"
  | "email"
  | "tel"
  | "number"
  | "select"
  | "boolean"
  | "zip";

export interface IntakeAssistantChip {
  label: string;
  value: string;
}

export interface AssistantStep {
  id: string;
  field: keyof BorrowerAnswers;
  prompt: string;
  placeholder?: string;
  hint?: string;
  kind: IntakeAssistantInputKind;
  chips?: IntakeAssistantChip[];
}

export interface IntakeTickRequest {
  sessionId?: string;
  loanProgram: LoanProgram | string;
  funnelSource?: string;
  /** The language the form is shown in. Read on every step, so a visitor can switch halfway. */
  language?: "en" | "es";
  /**
   * Context from the page that opened the intake (?zip= and ?lo=). Read only when a new
   * session starts; the route handler has already validated the shapes.
   */
  prefill?: {
    zip?: string;
    officerSlug?: string;
  };
  incoming?: {
    field: keyof BorrowerAnswers;
    rawValue: string;
  };
}

/** What the borrower's browser receives after the intake. Internal scores and the officer's email stay server-side. */
export interface BorrowerFinalizeClientSnapshot {
  alreadyCompleted?: boolean;
  borrowerLeadId?: string;
  crmLeadId?: string;
  assignedOfficer?: { id: string; name: string };
}

export interface IntakeTickResponse {
  ok: boolean;
  error?: string;
  sessionId: string;
  phase: "collecting" | "crm_synced";
  progress: {
    pct: number;
    completed: number;
    totalApplicable: number;
  };
  assistantMessage: string;
  answers: BorrowerAnswers;
  loanProgram: LoanProgram;
  activeStep?: AssistantStep | null;
  crmArtifacts?: BorrowerFinalizeClientSnapshot;
  slotPreview?: Array<{ start: string; end: string; loId: string }>;
}
