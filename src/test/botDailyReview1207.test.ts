// Daily bot review 2026-12-07: shared reels, goodbyes after hours, Secret Santa ad.
import { describe, it, expect } from "vitest";
import {
  buildHistoryWithPhotos,
  decideAutoReply,
  isGoodbye,
  stripSketchSystemText,
  UNSEEN_SHARE_TAG,
  type ThreadRow,
} from "../../supabase/functions/meta-webhook/botReply";
import { adsLines, socialPromptBlock } from "../../supabase/functions/gemini-proxy/socialChannel";

const row = (o: Partial<ThreadRow>): ThreadRow => ({
  meta_message_id: "m", direction: "in", text: null, attachments: null, unsupported: false, sent_at: "2026-12-07T15:00:00.000Z", ...o,
});

describe("shared post / reel", () => {
  const reel = row({ meta_message_id: "a", attachments: [{ type: "ig_reel", url: "https://www.instagram.com/reel/x/" }] });
  it("the history says it cannot be seen and takes no photo number", () => {
    const h = buildHistoryWithPhotos([reel, row({ meta_message_id: "b", text: "ამ მაიკას თუ დამიმზადებთ?" })]);
    expect(h.turns).toEqual([
      { role: "user", content: UNSEEN_SHARE_TAG },
      { role: "user", content: "ამ მაიკას თუ დამიმზადებთ?" },
    ]);
    expect(h.photos).toEqual({ paths: [], pending: [] });
  });
  it("audio and story mentions stay out, as before", () => {
    const h = buildHistoryWithPhotos([row({ attachments: [{ type: "audio", url: "u" }] }), row({ attachments: [{ type: "story_mention", url: "u" }] })]);
    expect(h.turns).toEqual([]);
  });
  it("a copied tag never reaches the customer; the prompt rule names the same tag", () => {
    expect(stripSketchSystemText(`${UNSEEN_SHARE_TAG} გამომიგზავნეთ ფოტო`)).toBe("გამომიგზავნეთ ფოტო");
    expect(socialPromptBlock("instagram", "off_hours", { infoOnly: true, sketches: true })).toContain(UNSEEN_SHARE_TAG);
  });
});

describe("goodbye after hours", () => {
  it.each(["ჯერ იყოს, თუ გადავწყვეტ დაგიკავშირდებით.მადლობა<3", "კარგი დიდი მადლობა ხვალამდე", "მადლობა ❤️", "Thank you!"])("%s", (t) => {
    expect(isGoodbye(t)).toBe(true);
  });
  it.each(["კარგი", "ოკ", "და ფასი?", "მადლობა, L ზომა იყოს", "მადლობა, 2 ცალი", "კარგი მადლობა, როდის იქნება მზად", "❤️", "", null])("not: %s", (t) => {
    expect(isGoodbye(t)).toBe(false);
  });

  const now = new Date("2026-12-07T15:00:40.000Z"); // Mon 19:00
  const outRows = [{ meta_message_id: "o1", text: "გავაფორმოთ შეკვეთა ?", sent_at: "2026-12-07T07:45:00.000Z" }];
  const decide = (...thread: ThreadRow[]) => decideAutoReply({
    settings: { enabled: true, schedule: "off_hours" }, now, handedOff: false, outRows, botSends: [], tokenSet: true,
    trigger: thread[thread.length - 1], thread, offPeriodTakeover: true, operatorClosing: { outRows, botSends: [] },
  });
  it("a goodbye in an operator's conversation → silence; a question → the note", () => {
    expect(decide(row({ text: "თუ გადავწყვეტ დაგიკავშირდებით. მადლობა" }))).toEqual({ action: "skip", reason: "goodbye" });
    expect(decide(row({ text: "და ფასი?" }))).toEqual({ action: "closed" });
    expect(decide(row({ meta_message_id: "q", text: "და ფასი?", sent_at: "2026-12-07T14:59:50.000Z" }), row({ text: "მადლობა" }))).toEqual({ action: "closed" });
  });
});

it("the December Messenger ads are known", () => {
  expect(adsLines("Corporate | YOUR LOGO hoodies + tees | Messenger").join("\n")).toContain("THIS customer opened the chat from our ad: საახალწლო საჩუქარი გუნდს");
  expect(adsLines("Secret Santa | shh Santa tee + hoodie | Messenger").join("\n")).toContain("THIS customer opened the chat from our ad: Secret Santa");
});
