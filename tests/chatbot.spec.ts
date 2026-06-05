import { test, expect, APIRequestContext } from "@playwright/test";
import * as fs from "fs";
import * as path from "path";
import { normalizeText, readJsonFile } from "../utils/fileUtils";
import OpenAI from "openai";

const openai = new OpenAI({
  apiKey: process.env.OPENAI_API_KEY,
});
const OPENAI_MODEL = "gpt-4.1";

const CHATBOT_URL = process.env.CHATBOT_URL || "";

type ChatPrompt = {
  id: string;
  question: string;
  requiredKeywords?: string[];
  requiresCodeBlock?: boolean;
};

// Load prompts from JSON; each gets its own .md baseline
const CHAT_PROMPTS: ChatPrompt[] = readJsonFile<ChatPrompt[]>(
  path.resolve(__dirname, "..", "data", "chatbot-prompts.json"),
);

// 1) Call the chatbot endpoint and get Markdown
async function getChatMarkdown(
  request: APIRequestContext,
  prompt: string,
): Promise<string> {
  const res = await request.post(CHATBOT_URL, {
    data: {
      messages: [
        {
          role: "user",
          content: prompt,
        },
      ],
    },
  });

  const markdown = await res.text();
  return markdown;
}

// 2) Simple helper to read/write baseline
function loadBaseline(filePath: string): string | null {
  if (!fs.existsSync(filePath)) return null;
  return fs.readFileSync(filePath, "utf8");
}

function saveBaseline(filePath: string, content: string): void {
  const dir = path.dirname(filePath);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
  fs.writeFileSync(filePath, content, "utf8");
}

// 3) Deterministic pre-checks — run before any LLM call
function runDeterministicChecks(
  markdown: string,
  prompt: ChatPrompt,
): string[] {
  const failures: string[] = [];

  if (prompt.requiresCodeBlock && !markdown.includes("```")) {
    failures.push("Response must contain a code block but none was found");
  }

  for (const kw of prompt.requiredKeywords ?? []) {
    if (!markdown.toLowerCase().includes(kw.toLowerCase())) {
      failures.push(`Response missing required keyword: "${kw}"`);
    }
  }

  return failures;
}

// 4) Rubric-based multi-criteria judge
type RubricScore = {
  accuracy: number;
  completeness: number;
  code_quality: number;
  task_success: number;
};

async function judgeWithRubric(
  baselineMarkdown: string,
  newMarkdown: string,
  prompt: string,
): Promise<{ pass: boolean; scores: RubricScore; reasoning: string }> {
  const systemPrompt = `
You are an evaluator of API documentation chatbot responses.
Compare the NEW answer to the BASELINE answer for the same USER QUESTION.
Treat BASELINE as one good example, not the only correct answer.

Score each dimension from 0 to 3:
- accuracy: 3=fully correct, 2=minor issues, 1=notable inaccuracies, 0=seriously wrong or contradicts baseline
- completeness: 3=covers all critical steps/concepts from baseline, 2=minor omissions, 1=missing important steps, 0=missing critical content
- code_quality: 3=code is correct and runnable (or no code expected), 2=minor code issues, 1=code has errors, 0=code is unusable. Score 3 if neither baseline nor new answer contains code.
- task_success: 3=developer would definitely succeed, 2=likely succeed with minor confusion, 1=might struggle, 0=would fail

Return ONLY valid JSON in this exact format, no other text:
{"accuracy":N,"completeness":N,"code_quality":N,"task_success":N,"reasoning":"one sentence"}
`;

  const userPrompt = `
USER QUESTION:
${prompt}

BASELINE MARKDOWN:
---
${baselineMarkdown}
---

NEW MARKDOWN:
---
${newMarkdown}
---
`;

  const completion = await openai.chat.completions.create({
    model: OPENAI_MODEL,
    max_tokens: 256,
    temperature: 0,
    response_format: { type: "json_object" },
    messages: [
      { role: "system", content: systemPrompt },
      { role: "user", content: userPrompt },
    ],
  });

  const raw = completion.choices[0]?.message?.content ?? "";
  console.log("Rubric judge response:", raw);

  // Strip markdown code fences in case the model wraps its output
  const text = raw
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/\s*```$/, "")
    .trim();

  let scores: RubricScore;
  let reasoning: string;

  try {
    const parsed = JSON.parse(text);
    const clamp = (v: unknown) =>
      typeof v === "number" && v >= 0 && v <= 3 ? Math.round(v) : 0;
    scores = {
      accuracy: clamp(parsed.accuracy),
      completeness: clamp(parsed.completeness),
      code_quality: clamp(parsed.code_quality),
      task_success: clamp(parsed.task_success),
    };
    reasoning = typeof parsed.reasoning === "string" ? parsed.reasoning : "";
  } catch {
    return {
      pass: false,
      scores: {
        accuracy: 0,
        completeness: 0,
        code_quality: 0,
        task_success: 0,
      },
      reasoning: `Judge returned unparseable response: ${raw}`,
    };
  }

  const total =
    scores.accuracy +
    scores.completeness +
    scores.code_quality +
    scores.task_success;
  const anyBelowMin = Object.values(scores).some((s) => s < 1);
  const pass = total >= 9 && !anyBelowMin;

  return { pass, scores, reasoning };
}

test.beforeEach(async ({ request }, testInfo) => {
  testInfo.setTimeout(testInfo.timeout + 60_000);
});

test.describe.parallel("Verify Chatbot Responses", () => {
  for (const chatPrompt of CHAT_PROMPTS) {
    const { id, question } = chatPrompt;

    test(`Chatbot Markdown matches baseline within threshold - ${id}`, async ({
      request,
    }) => {
      const actualMarkdown = await getChatMarkdown(request, question);

      const actualMarkdownPath = path.resolve(
        __dirname,
        "..",
        "snapshots/actual-response",
        `${id}.md`,
      );
      saveBaseline(actualMarkdownPath, actualMarkdown);

      const baselinePath = path.resolve(
        __dirname,
        "..",
        "snapshots/chat-snapshots",
        `${id}.md`,
      );
      const existingBaseline = loadBaseline(baselinePath);

      // First-ever run for this prompt: create baseline and fail once
      if (!existingBaseline) {
        saveBaseline(baselinePath, actualMarkdown);
        test.fail(
          true,
          `Baseline created for chatbot output '${id}'; re-run the test.`,
        );
        return;
      }

      const normActual = normalizeText(actualMarkdown);
      const normBaseline = normalizeText(existingBaseline);

      // Layer 1: deterministic pre-checks (fast, no LLM cost)
      const deterministicFailures = runDeterministicChecks(
        normActual,
        chatPrompt,
      );
      expect(
        deterministicFailures,
        `Deterministic checks failed for '${id}':\n${deterministicFailures.join("\n")}`,
      ).toHaveLength(0);

      // Layer 2: rubric-based LLM judge
      const { pass, scores, reasoning } = await judgeWithRubric(
        normBaseline,
        normActual,
        question,
      );
      const total =
        scores.accuracy +
        scores.completeness +
        scores.code_quality +
        scores.task_success;

      expect(
        pass,
        `Rubric judge failed for '${id}' (total: ${total}/12)\n` +
          `Scores: accuracy=${scores.accuracy} completeness=${scores.completeness} ` +
          `code_quality=${scores.code_quality} task_success=${scores.task_success}\n` +
          `Reasoning: ${reasoning}`,
      ).toBe(true);
    });
  }
});
