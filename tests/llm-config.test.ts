import assert from "node:assert/strict";
import test from "node:test";
import { DEFAULT_GEMINI_MODEL, llmConfigFromEnv } from "../src/lib/research/llm";

test("GEMINI_API_KEY with no LLM_PROVIDER uses Gemini 3.5 Flash-Lite", () => {
  const config = llmConfigFromEnv({
    GEMINI_API_KEY: "test-key",
    OPENAI_API_KEY: "should-not-win",
  });
  assert.equal(config?.provider, "gemini");
  assert.equal(config?.model, DEFAULT_GEMINI_MODEL);
  assert.equal(DEFAULT_GEMINI_MODEL, "gemini-3.5-flash-lite");
});

test("GEMINI_MODEL overrides the default Gemini model", () => {
  const config = llmConfigFromEnv({
    GEMINI_API_KEY: "test-key",
    GEMINI_MODEL: "gemini-3-flash",
  });
  assert.equal(config?.model, "gemini-3-flash");
});

test("an explicit LLM_PROVIDER still wins over GEMINI_API_KEY", () => {
  const config = llmConfigFromEnv({
    LLM_PROVIDER: "openai",
    GEMINI_API_KEY: "test-key",
    OPENAI_API_KEY: "sk-test",
  });
  assert.equal(config?.provider, "openai");
});

test("no API key leaves the LLM unconfigured so the deterministic brief is used", () => {
  assert.equal(llmConfigFromEnv({}), null);
});
