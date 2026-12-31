import { BUSINESS_PHONE_DISPLAY } from "../author";

/**
 * What a person hears before Cerebro talks with them. Compliance wording: the owner approves changes.
 *
 * Rules on writing down or recording a call differ by state, and a phone number doesn't show where
 * the caller is standing. So the strictest answer is used everywhere: every person is told it is an
 * AI and that the call is written down, and is asked for a yes. Anything but a yes means no AI.
 */

export function inboundDisclosure(officerName: string): string {
  return (
    `Hi, you've reached the office of ${officerName}. I'm Cerebro, an AI assistant, not a person. ` +
    `If we talk, an AI service writes down what you say and ${officerName} can read it. We don't keep an audio recording. ` +
    `Is that OK? Say yes or press 1. To talk with ${officerName} instead, say no or press 2.`
  );
}

export function outboundDisclosure(officerName: string): string {
  return (
    `Hi, this is Cerebro, an AI assistant, not a person, calling for ${officerName} about your home loan request. ` +
    `You can call us back at ${BUSINESS_PHONE_DISPLAY}. To stop these calls, press 9 or say stop calling. ` +
    `If we talk, an AI service writes down what you say and ${officerName} can read it. We don't keep an audio recording. ` +
    `Is that OK? Say yes or press 1. To end this call, say no or press 2.`
  );
}

/** Asked once, after Cerebro's answer, when the caller looks ready to talk (ready-caller.ts). */
export function transferOffer(officerName: string): string {
  return `I can put you through to ${officerName} now. Would you like that? Say yes or press 1. To keep talking with me, say no or press 2.`;
}

export const STOP_DIGIT = "9";

export type DisclosureAnswer = "yes" | "no" | "unclear";

const YES = /^(?:(?:um|uh|oh|well|hi|hello)\s+)*(?:yes|yeah|yep|yup|sure|ok|okay|of course|that s (?:ok|okay|fine)|that is (?:ok|okay|fine)|go ahead|i agree|absolutely)\b/;
const NOT_YES = /\b(?:no|not|don t|do not|never|rather|instead|human|person|but|wait|what|why|who)\b/;

/** Only a plain yes counts as a yes. */
export function readDisclosureAnswer(input: { speech?: string; digits?: string }): DisclosureAnswer {
  if (input.digits) return input.digits === "1" ? "yes" : input.digits === "2" ? "no" : "unclear";
  const said = (input.speech ?? "").toLowerCase().replace(/[^a-z]+/g, " ").trim();
  if (!said) return "unclear";
  if (NOT_YES.test(said)) return "no";
  return YES.test(said) ? "yes" : "unclear";
}
