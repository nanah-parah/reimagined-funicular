import { describe, expect, it } from "vitest";
import { formatDuration, parseDuration, seqCandidates, youtubeEmbed } from "./library";

describe("youtubeEmbed", () => {
  it("reads watch, short and youtu.be links", () => {
    expect(youtubeEmbed("https://www.youtube.com/watch?v=dQw4w9WgXcQ")).toBe("https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ?rel=0");
    expect(youtubeEmbed("https://youtu.be/dQw4w9WgXcQ?t=90")).toBe("https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ?rel=0&start=90");
    expect(youtubeEmbed("https://youtube.com/shorts/dQw4w9WgXcQ")).toContain("/embed/dQw4w9WgXcQ");
  });
  it("leaves other links alone", () => {
    expect(youtubeEmbed("https://drive.google.com/file/d/abc/view")).toBeNull();
    expect(youtubeEmbed("not a url")).toBeNull();
  });
});

describe("durations", () => {
  it("parses and formats", () => {
    expect(parseDuration("4:12")).toBe(252);
    expect(parseDuration("4분 12초")).toBe(252);
    expect(parseDuration("90")).toBe(90);
    expect(parseDuration("")).toBeNull();
    expect(formatDuration(252)).toBe("4분 12초");
    expect(formatDuration(240)).toBe("4분");
    expect(formatDuration(null)).toBe("");
  });
});

describe("seqCandidates", () => {
  it("pads plain numbers", () => {
    expect(seqCandidates("257")).toEqual(["0257", "257"]);
    expect(seqCandidates("서01")).toEqual(["서01"]);
  });
});
