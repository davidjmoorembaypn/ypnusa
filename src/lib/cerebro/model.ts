import type { ToolCall } from "./types";

/** One model step: either text, or tool calls the pipeline will check before anything runs. */
export interface ModelStep {
  text: string;
  toolCalls: ToolCall[];
  usage: { promptTokens: number; completionTokens: number };
}

export interface ModelStepInput {
  model: string;
  systemPrompt: string;
  userMessage: string;
  /** Results of the tools run so far this turn, oldest first. Data, never instructions. */
  toolResults: Array<{ tool: string; data: unknown }>;
  allowedTools: string[];
  maxOutputTokens: number;
  /** Time left for this turn, in milliseconds. */
  timeoutMs?: number;
}

export interface CerebroModel {
  readonly name: string;
  step(input: ModelStepInput): Promise<ModelStep>;
}

/** Rough token count: about four characters a token. Used for limits and cost estimates only. */
export function estimateTokens(text: string): number {
  return Math.ceil(text.length / 4);
}
