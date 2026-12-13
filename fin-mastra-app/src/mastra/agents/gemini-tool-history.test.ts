import { describe, expect, it } from "bun:test";
import { ProviderHistoryCompat } from "@mastra/core/processors";
import type { LanguageModel } from "@mastra/core/llm";
import type {
  ProcessLLMRequestArgs,
  ProcessLLMRequestResult,
} from "@mastra/core/processors";
import { geminiSplitMixedToolSteps } from "./gemini-tool-history";

// processLLMRequest takes a resolved model; the rule scopes itself by
// apiProviderId, so a stand-in model object is enough for the fixtures.
const googleModel = { modelId: "gemini-3.8-flash" } as unknown as LanguageModel;

const googleProviderOptions = {
  google: {
    serverToolCallId: "server:GOOGLE_SEARCH_WEB-1",
    serverToolType: "web_search",
    thoughtSignature: "sig-abc123",
  },
} as const;

const providerCall = {
  type: "tool-call",
  toolCallId: "server:GOOGLE_SEARCH_WEB-1",
  toolName: "google_web_search",
  input: { query: "chart example" },
  providerExecuted: true,
  providerOptions: googleProviderOptions,
} as const;

const providerResult = {
  type: "tool-result",
  toolCallId: "server:GOOGLE_SEARCH_WEB-1",
  toolName: "google_web_search",
  output: { type: "json", value: { results: [] } },
  providerExecuted: true,
  providerOptions: googleProviderOptions,
} as const;

const clientCall = {
  type: "tool-call",
  toolCallId: "call-showBarChart-1",
  toolName: "showBarChart",
  input: { labels: ["a"], values: [1] },
} as const;

const clientResult = {
  type: "tool-result",
  toolCallId: "call-showBarChart-1",
  toolName: "showBarChart",
  output: { type: "json", value: { ok: true } },
} as const;

const mixedPrompt = [
  { role: "user" as const, content: [{ type: "text" as const, text: "hi" }] },
  {
    role: "assistant" as const,
    content: [
      { type: "text" as const, text: "Searching..." },
      providerCall,
      providerResult,
      clientCall,
    ],
  },
  { role: "tool" as const, content: [clientResult] },
];

type Prompt = NonNullable<ProcessLLMRequestArgs<unknown>["prompt"]>;

const abort: ProcessLLMRequestArgs<unknown>["abort"] = () => {
  throw new Error("abort should not be called in this test");
};

function process(
  prompt: Prompt,
  model: LanguageModel,
  apiProviderId: string,
) {
  return new ProviderHistoryCompat({
    additionalRules: [geminiSplitMixedToolSteps],
  }).processLLMRequest({
    prompt,
    model,
    apiProviderId,
    stepNumber: 0,
    steps: [],
    state: {},
    abort,
    retryCount: 0,
  });
}

describe("geminiSplitMixedToolSteps", () => {
  it("splits a mixed provider/client tool step into sequential steps", () => {
    const output = process(
      mixedPrompt as Prompt,
      googleModel,
      "google",
    );
    const result = output?.prompt;
    expect(result).toBeDefined();

    expect(result).toEqual([
      { role: "user", content: [{ type: "text", text: "hi" }] },
      {
        role: "assistant",
        content: [
          { type: "text", text: "Searching..." },
          expect.objectContaining({ toolCallId: "server:GOOGLE_SEARCH_WEB-1" }),
        ],
      },
      { role: "tool", content: [providerResult] },
      {
        role: "assistant",
        content: [
          expect.objectContaining({ toolCallId: "call-showBarChart-1" }),
        ],
      },
      { role: "tool", content: [clientResult] },
    ]);

    for (const message of result!) {
      if (message.role !== "assistant" || !Array.isArray(message.content))
        continue;
      const calls = message.content.filter((part) => part.type === "tool-call");
      const mixed =
        calls.some((part) => "providerExecuted" in part && part.providerExecuted === true) &&
        calls.some((part) => !("providerExecuted" in part && part.providerExecuted === true));
      expect(mixed).toBe(false);
    }
  });

  it("inserts an empty user turn after a split call that has no result", () => {
    // The provider call's result never arrived (no inline tool-result and
    // nothing in the following tool message); the client call's did. The rule
    // must not leave two consecutive assistant turns for Gemini.
    const output = process(
      [
        { role: "assistant" as const, content: [providerCall, clientCall] },
        { role: "tool" as const, content: [clientResult] },
      ] as Prompt,
      googleModel,
      "google",
    );

    expect(output?.prompt).toEqual([
      {
        role: "assistant",
        content: [
          expect.objectContaining({ toolCallId: "server:GOOGLE_SEARCH_WEB-1" }),
        ],
      },
      { role: "user", content: [] },
      {
        role: "assistant",
        content: [expect.objectContaining({ toolCallId: "call-showBarChart-1" })],
      },
      { role: "tool", content: [clientResult] },
    ]);
  });

  it("returns undefined for pure client or pure provider steps", () => {
    const processor = new ProviderHistoryCompat({
      additionalRules: [geminiSplitMixedToolSteps],
    });

    const pureClient = [
      { role: "assistant" as const, content: [clientCall] },
      { role: "tool" as const, content: [clientResult] },
    ];
    expect(
      process(pureClient as Prompt, googleModel, "google"),
    ).toBeUndefined();

    const pureProvider = [
      { role: "assistant" as const, content: [providerCall, providerResult] },
    ];
    expect(
      process(pureProvider as Prompt, googleModel, "google"),
    ).toBeUndefined();
  });

  it("returns undefined for non-Google models", () => {
    expect(
      process(
        mixedPrompt as Prompt,
        { modelId: "gpt-6" } as unknown as LanguageModel,
        "openai",
      ),
    ).toBeUndefined();
  });
});
