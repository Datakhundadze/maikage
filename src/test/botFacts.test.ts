// Owner 2026-12-02: live bot facts + unknown questions.
import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";
import { extractUnknownBlocks, formatFactsBlock, UNKNOWN_QUESTION_RULE } from "../../supabase/functions/gemini-proxy/botFacts";

describe("formatFactsBlock", () => {
  it("keeps the scope's facts and 'all', drops empty ones", () => {
    const b = formatFactsBlock([
      { fact: "GILDAN ჰუდი ყველაზე ოვერსაიზია", scope: "all" },
      { fact: "მხოლოდ მეილში", scope: "email" },
      { fact: "  ", scope: "all" },
      { fact: "DM-ში", scope: "dm" },
    ], "dm");
    expect(b).toContain("- GILDAN ჰუდი ყველაზე ოვერსაიზია");
    expect(b).toContain("- DM-ში");
    expect(b).not.toContain("მხოლოდ მეილში");
    expect(b).toContain("OWNER-CONFIRMED FACTS");
  });
  it("is empty without facts", () => {
    expect(formatFactsBlock([], "site")).toBe("");
    expect(formatFactsBlock([{ fact: "x", scope: "email" }], "site")).toBe("");
  });
});

describe("extractUnknownBlocks", () => {
  it("strips the block and returns the question", () => {
    const r = extractUnknownBlocks("ამ დეტალს გადავამოწმებთ და დაგიზუსტებთ.\n```maika-unknown\nშეიძლება ტყავზე ბეჭდვა?\n```");
    expect(r.text).toBe("ამ დეტალს გადავამოწმებთ და დაგიზუსტებთ.");
    expect(r.questions).toEqual(["შეიძლება ტყავზე ბეჭდვა?"]);
  });
  it("leaves text without a block untouched", () => {
    const t = "GILDAN ჰუდი 80₾.\n```maika-mockup\n{}\n```";
    expect(extractUnknownBlocks(t)).toEqual({ text: t, questions: [] });
  });
  it("handles an unclosed block", () => {
    expect(extractUnknownBlocks("ok\n```maika-unknown\nრა?").questions).toEqual(["რა?"]);
  });
});

describe("wiring", () => {
  const src = readFileSync(path.resolve(__dirname, "../../supabase/functions/gemini-proxy/index.ts"), "utf8");
  it("faq-chat gets facts + the unknown rule, before CALLER", () => {
    expect(src).toContain("${faqKb}${stockBlock}${factsBlock}${UNKNOWN_QUESTION_RULE}\\n\\nCALLER: ${caller}");
    expect(UNKNOWN_QUESTION_RULE).toContain("```maika-unknown");
    // owner test 2026-12-02: „ტანსაცმელს აუთოვებთ და ცელოფანში ახვევთ?" got an invented „დიახ"
    expect(UNKNOWN_QUESTION_RULE).toContain("you do NOT know it");
  });
  it("the block is stripped before callback / logs / response, and never filed in eval mode", () => {
    expect(src).toContain("const unknownRun = extractUnknownBlocks(bankSafeTextWithUnknown);");
    expect(src).toContain("const bankSafeText = unknownRun.text;");
    expect(src).toContain("if (unknownRun.questions.length > 0 && !faqEvalMode) {");
  });
  it("e-mail and admin drafts get the facts too", () => {
    expect(src).toContain('${FAQ_KB}${await getFactsBlock("email").catch(() => "")}');
    expect(src).toContain('${FAQ_KB}${await getFactsBlock("dm").catch(() => "")}');
  });
});
