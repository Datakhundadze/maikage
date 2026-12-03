// Owner 2026-12-02: the DM bot sends product cards (photo + price) when asked for models.
import { describe, it, expect } from "vitest";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import {
  CARD_MARKER_PREFIX,
  MAX_CARDS_PER_REPLY,
  PRODUCT_CARD_SLUGS,
  cardUrl,
  parseCardSlugs,
  sendProductCards,
} from "../../supabase/functions/meta-webhook/productCards";
import { cleanBotReply } from "../../supabase/functions/meta-webhook/botReply";
import { countSketchRows } from "../../supabase/functions/meta-webhook/sketchFlow";
import { socialPromptBlock } from "../../supabase/functions/gemini-proxy/socialChannel";

describe("product cards", () => {
  it("every slug has a card file in public/bot-cards", () => {
    for (const s of PRODUCT_CARD_SLUGS) {
      expect(existsSync(path.resolve(__dirname, `../../public/bot-cards/${s}.jpg`)), s).toBe(true);
    }
    expect(cardUrl("hoodie-gildan")).toBe("https://maika.ge/bot-cards/hoodie-gildan.jpg");
  });

  it("parses known slugs only, in order, deduplicated and capped", () => {
    const raw = "აი, ჰუდები:\n```maika-cards\nhoodie-gildan\nHOODIE-JEL-STANDARD, nope\nhoodie-gildan\n```";
    expect(parseCardSlugs(raw)).toEqual(["hoodie-gildan", "hoodie-jel-standard"]);
    const many = "```maika-cards\n" + PRODUCT_CARD_SLUGS.join("\n") + "\n```";
    expect(parseCardSlugs(many)).toHaveLength(MAX_CARDS_PER_REPLY);
    expect(parseCardSlugs("no block hoodie-gildan")).toEqual([]);
    expect(parseCardSlugs("```maika-cards\ncap")).toEqual(["cap"]);
  });

  it("the block never reaches the customer as text", () => {
    expect(cleanBotReply("აი, ჰუდები:\n```maika-cards\nhoodie-gildan\n```")).toBe("აი, ჰუდები:");
  });

  it("card records are never counted as sketches", () => {
    expect(countSketchRows([{ text: `${CARD_MARKER_PREFIX}cap` }])).toEqual({ generate: 0, text: 0 });
  });

  it("records before sending, marks the mid, stops at the first failure", async () => {
    const calls: string[] = [];
    let n = 0;
    const sent = await sendProductCards("k", "psid", ["cap", "apron", "tote-bag"], {
      recordSend: async (_k, kind, text) => { calls.push(`record ${kind} ${text}`); return `r${n}`; },
      markSent: async (id, mid) => { calls.push(`mark ${id} ${mid}`); },
      sendImage: async (_to, url) => { n++; calls.push(`img ${url}`); return n < 3 ? { ok: true, messageId: `m${n}` } : { ok: false, status: 400 }; },
      log: () => {},
    });
    expect(sent).toBe(2);
    expect(calls).toEqual([
      "record sketch card:cap", "img https://maika.ge/bot-cards/cap.jpg", "mark r0 m1",
      "record sketch card:apron", "img https://maika.ge/bot-cards/apron.jpg", "mark r1 m2",
      "record sketch card:tote-bag", "img https://maika.ge/bot-cards/tote-bag.jpg",
    ]);
  });

  it("the DM rules tell the model to send cards with only listed slugs", () => {
    const block = socialPromptBlock("messenger", "sunday", { infoOnly: true });
    expect(block).toContain("```maika-cards");
    for (const s of PRODUCT_CARD_SLUGS) expect(block).toContain(s);
    expect(block).not.toContain("Until product photos can be sent here");
  });

  it("autoReply wires the cards after the text", () => {
    const src = readFileSync(path.resolve(__dirname, "../../supabase/functions/meta-webhook/autoReply.ts"), "utf8");
    expect(src).toContain("if (deps.cards) cardSlugs = parseCardSlugs(raw);");
    const idx = readFileSync(path.resolve(__dirname, "../../supabase/functions/meta-webhook/index.ts"), "utf8");
    expect(idx).toContain("cards: { sendImage: graphSendImage }");
  });
});

describe("bot label create retry (2026-12-03)", () => {
  it("retries Graph's transient codes 1/2 once", () => {
    const idx = readFileSync(path.resolve(__dirname, "../../supabase/functions/meta-webhook/index.ts"), "utf8");
    expect(idx).toContain("if (!res.ok && (made?.error?.code === 1 || made?.error?.code === 2)) {");
  });
});
