import type { AiAssistantContextDefinition, AiProviderStatus } from "./ai-core-types";
import { getOpenAiRuntime } from "./connection-settings";

type ProviderDraftInput = {
  context: AiAssistantContextDefinition;
  prompt: string;
  systemSafety: string[];
};

type ProviderDraftResult = {
  mode: "SAFE_FALLBACK" | "OPENAI";
  answer: string;
  status: "FALLBACK" | "COMPLETED" | "FAILED";
};

export type OpenAiRuntime = Awaited<ReturnType<typeof getOpenAiRuntime>>;
/** Test seams only; production callers pass nothing. */
export type OpenAiDraftDeps = { runtime?: () => Promise<OpenAiRuntime>; fetcher?: typeof fetch };

/**
 * Key precedence is owned by getOpenAiRuntime: a saved dashboard connection wins (its enabled flag is
 * respected, and env is NOT used behind an admin's back); env (OPENAI_API_KEY) is used only when no
 * connection is saved. The key goes only into the outgoing Authorization header and is never returned.
 */
function runtimeReason(runtime: OpenAiRuntime): string {
  if (runtime.error) return "AI connection settings are unavailable.";
  if (runtime.source === "DATABASE" && !runtime.enabled) return "The AI connection is disabled in the dashboard settings.";
  if (!runtime.configured) return "No OpenAI API key is configured in the dashboard or on the server.";
  if (!runtime.enabled) return "OPENAI_API_KEY is present, but AI_CORE_ENABLE_EXTERNAL_CALLS is not true.";
  return "OpenAI provider is configured and external calls are enabled.";
}

/** Env-only snapshot for synchronous callers. Prefer getOpenAiProviderStatusResolved, which also sees the saved key. */
export function getOpenAiProviderStatus(): AiProviderStatus {
  const configured = Boolean(process.env.OPENAI_API_KEY);
  const callsEnabled = process.env.AI_CORE_ENABLE_EXTERNAL_CALLS === "true";
  return {
    provider: "openai",
    configured,
    externalCallsEnabled: callsEnabled,
    model: configured ? process.env.AI_CORE_OPENAI_MODEL || process.env.OPENAI_MODEL || "gpt-4.1-mini" : null,
    baseUrl: (process.env.AI_CORE_OPENAI_BASE_URL || "https://api.openai.com/v1").replace(/\/+$/, ""),
    mode: configured && callsEnabled ? "ready" : "safe-fallback",
    reason: configured
      ? callsEnabled
        ? "OpenAI provider is configured on the server and external calls are explicitly enabled."
        : "OPENAI_API_KEY is present, but AI_CORE_ENABLE_EXTERNAL_CALLS is not true."
      : "OPENAI_API_KEY is not configured on the server.",
  };
}

/** Same shape as getOpenAiProviderStatus, but reflects the saved dashboard key as well as env. */
export async function getOpenAiProviderStatusResolved(): Promise<AiProviderStatus> {
  const runtime = await getOpenAiRuntime("core");
  return {
    provider: "openai",
    configured: runtime.configured,
    externalCallsEnabled: runtime.enabled,
    model: runtime.configured ? runtime.model : null,
    baseUrl: runtime.baseUrl,
    mode: runtime.apiKey ? "ready" : "safe-fallback",
    reason: runtimeReason(runtime),
  };
}

function fallbackAnswer(input: ProviderDraftInput, reason: string) {
  return [
    `AI Core استقبل الطلب داخل سياق ${input.context.title}.`,
    `لم يتم تنفيذ اتصال خارجي: ${reason}`,
    "يمكنني الآن تجهيز خطة قراءة، قائمة أدوات مقترحة، أو مسودة تحتاج مراجعة بشرية قبل أي إجراء.",
  ].join("\n");
}

export async function generateOpenAiDraft(input: ProviderDraftInput, deps: OpenAiDraftDeps = {}): Promise<ProviderDraftResult> {
  const runtime = await (deps.runtime ?? (() => getOpenAiRuntime("core")))();
  if (!runtime.apiKey) {
    return {
      mode: "SAFE_FALLBACK",
      status: "FALLBACK",
      answer: fallbackAnswer(input, runtimeReason(runtime)),
    };
  }

  try {
    const response = await (deps.fetcher ?? fetch)(`${runtime.baseUrl}/responses`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${runtime.apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: runtime.model,
        input: [
          `Role: ${input.context.systemRole}`,
          `Safety rules: ${input.systemSafety.join(" | ")}`,
          `User request: ${input.prompt}`,
        ].join("\n\n"),
      }),
    });

    if (!response.ok) {
      return {
        mode: "SAFE_FALLBACK",
        status: "FAILED",
        answer: fallbackAnswer(input, `OpenAI API returned ${response.status}.`),
      };
    }

    const json = await response.json().catch(() => null) as { output_text?: string } | null;
    return {
      mode: "OPENAI",
      status: "COMPLETED",
      answer: json?.output_text?.trim() || fallbackAnswer(input, "OpenAI response did not include output_text."),
    };
  } catch {
    return {
      mode: "SAFE_FALLBACK",
      status: "FAILED",
      answer: fallbackAnswer(input, "OpenAI request failed safely."),
    };
  }
}
