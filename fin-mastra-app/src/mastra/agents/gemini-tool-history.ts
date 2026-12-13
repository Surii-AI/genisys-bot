import type { CompatRule } from "@mastra/core/processors";

type Prompt = Parameters<NonNullable<CompatRule["applyToPrompt"]>>[0]["prompt"];
type AssistantMessage = Extract<Prompt[number], { role: "assistant" }>;
type AssistantPart = AssistantMessage["content"][number];
type ToolCallPart = Extract<AssistantPart, { type: "tool-call" }>;
type ToolMessage = Extract<Prompt[number], { role: "tool" }>;

const isToolCall = (part: AssistantPart): part is ToolCallPart =>
  part.type === "tool-call";
const isToolResult = (part: { type: string }): part is Extract<
  AssistantPart,
  { type: "tool-result" }
> => part.type === "tool-result";

/**
 * Gemini 3.8 Flash rejects a replayed assistant step that mixes
 * provider-executed tool calls (e.g. server:GOOGLE_SEARCH_WEB) with client
 * tool calls (HTTP 400 "Corrupted tool call context"). Split such a step into
 * one assistant message per tool call, keeping each call's results in a
 * `tool` message right after it, so the replayed history stays sequential.
 */
export const geminiSplitMixedToolSteps: CompatRule = {
  name: "gemini-split-mixed-provider-and-client-tool-steps",
  applyToPrompt({ prompt, model, apiProviderId }) {
    const isGoogle =
      apiProviderId === "google" ||
      (typeof model === "string" && model.startsWith("google/"));
    if (!isGoogle) return undefined;

    let changed = false;
    const next: Prompt = [];

    for (let i = 0; i < prompt.length; i++) {
      const message = prompt[i];
      if (message.role !== "assistant" || !Array.isArray(message.content)) {
        next.push(message);
        continue;
      }

      const calls = message.content.filter(isToolCall);
      const hasProviderCall = calls.some((part) => part.providerExecuted === true);
      const hasClientCall = calls.some((part) => part.providerExecuted !== true);
      if (!hasProviderCall || !hasClientCall) {
        next.push(message);
        continue;
      }

      const nonToolParts = message.content.filter(
        (part) => part.type !== "tool-call" && part.type !== "tool-result",
      );
      const inlineResults = message.content.filter(isToolResult);
      const following = prompt[i + 1];
      const followingResults =
        following?.role === "tool" && Array.isArray(following.content)
          ? following.content.filter(isToolResult)
          : [];
      const results = [...inlineResults, ...followingResults];

      for (const [index, call] of calls.entries()) {
        next.push({
          ...message,
          content: [...(index === 0 ? nonToolParts : []), call],
        });
        const callResults = results.filter(
          (part) => part.toolCallId === call.toolCallId,
        );
        if (callResults.length > 0) {
          next.push({ role: "tool", content: callResults } as ToolMessage);
        } else if (index < calls.length - 1) {
          // Prevent consecutive Gemini `model` turns; an empty user turn is
          // accepted by Gemini (verified live).
          next.push({ role: "user", content: [] });
        }
      }

      if (following?.role === "tool" && Array.isArray(following.content)) i++;
      changed = true;
    }

    return changed ? next : undefined;
  },
};
