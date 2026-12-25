import { beforeEach, describe, expect, it, vi } from "vitest";

const { isAdmin, openMunchVideo } = vi.hoisted(() => ({ isAdmin: vi.fn(), openMunchVideo: vi.fn() }));

vi.mock("@/server/admin", () => ({ isAdmin }));
vi.mock("@/server/munchVideos", () => ({ openMunchVideo }));

import { GET } from "./route";

function get(query: string): Promise<Response> {
  return GET(new Request(`https://gokaku.me/api/admin/social/video?${query}`));
}

beforeEach(() => {
  isAdmin.mockReset().mockResolvedValue(true);
  openMunchVideo.mockReset().mockResolvedValue(new Response("video"));
});

describe("GET /api/admin/social/video", () => {
  it("hides the videos from everyone but administrators", async () => {
    isAdmin.mockResolvedValue(false);
    expect((await get("date=2026-12-26&edition=en")).status).toBe(404);
    expect(openMunchVideo).not.toHaveBeenCalled();
  });

  it.each(["", "date=2026-12-26", "date=tomorrow&edition=en", "date=2026-12-26&edition=fr"])("rejects the query %j", async (query) => {
    expect((await get(query)).status).toBe(404);
    expect(openMunchVideo).not.toHaveBeenCalled();
  });

  it("returns the stored video", async () => {
    const response = await get("date=2026-12-26&edition=zh-plain");
    expect(openMunchVideo).toHaveBeenCalledWith("2026-12-26", "zh-plain");
    expect(response.headers.get("content-type")).toBe("video/mp4");
    expect(await response.text()).toBe("video");
  });

  it("answers not found when no video is stored", async () => {
    openMunchVideo.mockResolvedValue(null);
    expect((await get("date=2026-12-26&edition=en")).status).toBe(404);
  });
});
