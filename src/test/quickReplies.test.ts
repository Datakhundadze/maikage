import { describe, it, expect } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { parseChoices, buildQuickReplies, colorSlug, MAX_QUICK_REPLIES } from "../../supabase/functions/meta-webhook/quickReplies";
import { COLOR_KA } from "../../supabase/functions/meta-webhook/orderCatalog";
import { sendQuickRepliesBody } from "../../supabase/functions/meta-webhook/botReply";

describe("quick replies (owner 2026-12-04)", () => {
  it("parses colours, keeping only catalog names", () => {
    const raw = "რომელი ფერი გნებავთ?\n```maika-choices\ncolors: Black, Dark Green, Nope, Green, Black\n```";
    expect(parseChoices(raw)).toEqual({ kind: "colors", values: ["Black", "Dark Green", "Green"] });
  });
  it("parses sizes and caps at 13", () => {
    expect(parseChoices("```maika-choices\nsizes: S, M, L, XL, XXL\n```")).toEqual({ kind: "sizes", values: ["S", "M", "L", "XL", "XXL"] });
    const many = Array.from({ length: 20 }, (_, i) => `X${i}`).join(", ");
    expect(parseChoices("```maika-choices\nsizes: " + many + "\n```")!.values.length).toBe(MAX_QUICK_REPLIES);
  });
  it("no block / empty / unknown kind → null", () => {
    expect(parseChoices("plain text")).toBeNull();
    expect(parseChoices("```maika-choices\ncolors: Nope\n```")).toBeNull();
    expect(parseChoices("```maika-choices\nmodels: a, b\n```")).toBeNull();
  });
  it("builds Georgian colour titles with a swatch, and size buttons", () => {
    const qr = buildQuickReplies({ kind: "colors", values: ["Dark Green"] });
    expect(qr).toEqual([{ content_type: "text", title: "მუქი მწვანე", payload: "COLOR:Dark Green", image_url: "https://maika.ge/bot-colors/dark-green.png" }]);
    expect(buildQuickReplies({ kind: "sizes", values: ["M"] })).toEqual([{ content_type: "text", title: "M", payload: "SIZE:M" }]);
  });
  it("every catalog colour has a swatch file", () => {
    for (const name of Object.keys(COLOR_KA)) {
      expect(fs.existsSync(path.resolve(__dirname, "../../public/bot-colors", `${colorSlug(name)}.png`)), name).toBe(true);
    }
  });
  it("send body = text body + quick_replies", () => {
    const b = sendQuickRepliesBody("messenger", "123", "hi", [{ content_type: "text", title: "M", payload: "SIZE:M" }]);
    expect((b.message as Record<string, unknown>).quick_replies).toHaveLength(1);
    expect((b.message as Record<string, unknown>).text).toBe("hi");
  });
});

describe("choicesAsText (2026-12-04)", () => {
  it("lists Georgian colour names / sizes for chats without buttons", async () => {
    const { choicesAsText } = await import("../../supabase/functions/meta-webhook/quickReplies");
    expect(choicesAsText({ kind: "colors", values: ["Black", "Dark Green"] })).toBe("ფერები: შავი, მუქი მწვანე");
    expect(choicesAsText({ kind: "sizes", values: ["S", "M"] })).toBe("ზომები: S, M");
  });
});
