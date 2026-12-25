import { readDb } from "@/lib/db";
import { marketingUrl } from "@/lib/site";
import {
  finishSocialPost,
  parseSocialAnswers,
  saveSocialAnswers,
  saveSocialEdit,
  SOCIAL_AUDIENCES,
  socialPlanView,
  type SocialPlanView,
  type SocialResult,
  type SocialViewer,
} from "@/lib/social-plan";
import { upgradeRequiredResult } from "@/lib/free-tier";
import type { AiToolCall, AiToolDefinition } from "./provider";

/**
 * Cerebro's social media coach, in the dashboard chat. Same plan as /dashboard/social, for the
 * signed-in officer only. These tools read and save the officer's own plan; none of them posts.
 */
export const MY_SOCIAL_PLAN_TOOL: AiToolDefinition = {
  name: "my_social_plan",
  description:
    "The officer's social media plan: what they chose, how far along they are, and their next post in full (wording for each app, photo idea, video script when they go on camera). Pass postKey for a different post from the list. Call for anything about posting on Facebook, Instagram or LinkedIn, what to post, video ideas, or before changing a post.",
  inputSchema: {
    type: "object",
    properties: { postKey: { type: "string", description: "A post's key from this tool, to see that post instead of the next one." } },
    additionalProperties: false,
  },
};

export const SET_SOCIAL_PLAN_TOOL: AiToolDefinition = {
  name: "set_social_plan",
  description: "Start the officer's social media plan, or change their answers. Only with answers they gave: which apps, who they want to reach, and whether they will go on camera. Finished and edited posts are kept.",
  inputSchema: {
    type: "object",
    properties: {
      apps: { type: "array", items: { type: "string", enum: ["facebook", "instagram", "linkedin"] }, minItems: 1 },
      audience: { type: "string", enum: SOCIAL_AUDIENCES.map((item) => item.id) },
      onCamera: { type: "boolean" },
    },
    required: ["apps", "audience", "onCamera"],
    additionalProperties: false,
  },
};

export const UPDATE_SOCIAL_POST_TOOL: AiToolDefinition = {
  name: "update_social_post",
  description:
    "Save new wording for one post on one app, or mark a post posted or skipped. Save wording only after the officer has seen it and agreed, and mark a post only when they say they posted or want to skip it. Leave out their name, NMLS and Equal Housing lines: the server adds them. The server checks the wording against mortgage advertising rules and may return needs_changes.",
  inputSchema: {
    type: "object",
    properties: {
      postKey: { type: "string" },
      action: { type: "string", enum: ["save_wording", "posted", "skipped"] },
      app: { type: "string", enum: ["facebook", "instagram", "linkedin"], description: "For save_wording." },
      text: { type: "string", maxLength: 2000, description: "For save_wording: the full new post." },
    },
    required: ["postKey", "action"],
    additionalProperties: false,
  },
};

export const SOCIAL_TOOLS: AiToolDefinition[] = [MY_SOCIAL_PLAN_TOOL, SET_SOCIAL_PLAN_TOOL, UPDATE_SOCIAL_POST_TOOL];
export const SOCIAL_TOOL_NAMES = SOCIAL_TOOLS.map((tool) => tool.name);

function present(view: SocialPlanView, postKey?: string): string {
  const page = marketingUrl("/dashboard/social");
  if (!view.profileReady) return JSON.stringify({ error: "profile_incomplete", note: "They need to save their name and NMLS number first.", profilePage: marketingUrl("/onboarding?step=profile") });
  if (!view.answers) {
    return JSON.stringify({ started: false, page, questions: ["Which apps: Facebook, Instagram, LinkedIn?", "Who do they want to reach?", "Will they go on camera?"], audiences: SOCIAL_AUDIENCES });
  }
  const post = view.posts.find((item) => item.key === (postKey ?? view.nextKey));
  if (postKey && !post) return JSON.stringify({ error: "not_found", note: "That post is not in the current plan." });
  if (postKey && post?.status === "locked") return upgradeRequiredResult("paid_only");
  return JSON.stringify({
    started: true,
    page,
    answers: view.answers,
    progress: `${view.doneCount} of ${view.posts.length} done in plan ${view.planNumber}`,
    ...(view.repeating ? { note: "They have been through the whole library, so topics are coming round again." } : {}),
    post: post?.detail
      ? {
          key: post.key,
          title: post.title,
          kind: post.typeLabel,
          status: post.status,
          wording: post.detail.versions.map((version) => ({ app: version.app, text: version.text, linesAddedAtTheEnd: version.disclosures, blanksToFill: version.hasBlanks })),
          photoIdea: post.detail.photo,
          videoScript: post.detail.script ?? null,
          goodToKnow: post.detail.note ?? null,
        }
      : null,
    ...(post ? {} : view.lockedCount > 0 ? { freeWeekDone: true, morePostsComeWith: `a paid plan (${marketingUrl("/pricing")})` } : {}),
    allPosts: view.posts.map((item) => ({ key: item.key, week: item.week, title: item.title, status: item.status })),
  });
}

function answer(result: SocialResult, postKey?: string): string {
  if (result.ok) return present(result.view, postKey);
  if (result.code === "LOCKED") return upgradeRequiredResult("paid_only");
  return JSON.stringify({ error: result.code.toLowerCase(), note: result.error, ...(result.problems ? { problems: result.problems } : {}) });
}

/** The plan is found by the signed-in account, never by anything the model passes. */
export function executeSocialTool(call: AiToolCall, ctx: { userId?: string; paidPlan?: boolean }): string {
  if (!ctx.userId) return JSON.stringify({ error: "not_signed_in" });
  const role = readDb().accounts.find((account) => account.id === ctx.userId)?.role ?? "mlo";
  const viewer: SocialViewer = { sub: ctx.userId, role, status: ctx.paidPlan ? "active" : "none" };
  const postKey = typeof call.input.postKey === "string" ? call.input.postKey.trim().slice(0, 120) : undefined;

  if (call.toolName === "my_social_plan") return present(socialPlanView(viewer), postKey || undefined);
  if (call.toolName === "set_social_plan") {
    const answers = parseSocialAnswers(call.input);
    if (!answers) return JSON.stringify({ error: "missing_answers", note: "Ask for the apps, who they want to reach and whether they will go on camera." });
    return answer(saveSocialAnswers(viewer, answers));
  }
  if (call.toolName !== "update_social_post" || !postKey) return JSON.stringify({ error: "postKey and action are required." });
  const { action, app, text } = call.input;
  if (action === "posted" || action === "skipped") return answer(finishSocialPost(viewer, postKey, action));
  if (action !== "save_wording" || typeof app !== "string" || typeof text !== "string" || !text.trim()) {
    return JSON.stringify({ error: "app and text are required to save wording." });
  }
  return answer(saveSocialEdit(viewer, { key: postKey, app, text, ownWords: false }), postKey);
}
