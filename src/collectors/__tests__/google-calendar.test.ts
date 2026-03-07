/* eslint-disable @typescript-eslint/no-explicit-any, @typescript-eslint/no-unused-vars */
import { describe, it, expect, vi, beforeEach } from "vitest";

import { prismaMock, resetPrismaMock } from "../../test/prisma-mock";

vi.mock("../../db/client", () => ({ prisma: prismaMock }));

const fetchMock = vi.fn();
vi.stubGlobal("fetch", fetchMock);

import { collectCalendarEvents, getAccessToken, resetTokenCache } from "../google-calendar";

const TOKEN_RESPONSE = {
  ok: true,
  json: async () => ({
    access_token: "test-access-token",
    expires_in: 3600,
    token_type: "Bearer",
  }),
  text: async () => "",
};

function makeEventsResponse(items: unknown[], nextPageToken?: string) {
  return {
    ok: true,
    json: async () => ({ items, nextPageToken }),
    text: async () => "",
  };
}

const baseEvent = {
  id: "evt-1",
  summary: "Team Meeting",
  status: "confirmed",
  start: { dateTime: "2026-02-21T10:00:00+09:00" },
  end: { dateTime: "2026-02-21T11:00:00+09:00" },
  attendees: [
    { self: true, responseStatus: "accepted" },
    { responseStatus: "accepted" },
    { responseStatus: "accepted" },
  ],
};

describe("google-calendar collector", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    resetTokenCache();
    process.env.GOOGLE_CLIENT_ID = "test-client-id";
    process.env.GOOGLE_CLIENT_SECRET = "test-client-secret";
    process.env.GOOGLE_REFRESH_TOKEN = "test-refresh-token";
    process.env.GOOGLE_CALENDAR_ID = "primary";
  });

  it("1. credentials 未設定なら fetch が呼ばれずスキップ", async () => {
    delete process.env.GOOGLE_CLIENT_ID;

    await collectCalendarEvents();

    expect(fetchMock).not.toHaveBeenCalled();
    expect(prismaMock.calendarEvent.upsert).not.toHaveBeenCalled();
  });

  it("2. トークン更新失敗（HTTP 401）でエラーをスロー", async () => {
    fetchMock.mockResolvedValueOnce({
      ok: false,
      status: 401,
      text: async () => "Unauthorized",
    });

    await expect(collectCalendarEvents()).rejects.toThrow(
      "Google OAuth2 token refresh failed (401)"
    );
    expect(prismaMock.calendarEvent.upsert).not.toHaveBeenCalled();
  });

  it("3. cancelled イベントは upsert されない", async () => {
    const cancelledEvent = { ...baseEvent, id: "evt-cancelled", status: "cancelled" };
    fetchMock
      .mockResolvedValueOnce(TOKEN_RESPONSE)
      .mockResolvedValueOnce(makeEventsResponse([cancelledEvent]));

    prismaMock.calendarEvent.upsert.mockResolvedValue({} as any);

    await collectCalendarEvents();

    expect(prismaMock.calendarEvent.upsert).not.toHaveBeenCalled();
  });

  it("4. 終日イベントは isAllDay=true で保存される", async () => {
    const allDayEvent = {
      id: "evt-allday",
      summary: "Holiday",
      status: "confirmed",
      start: { date: "2026-02-21" },
      end: { date: "2026-02-22" },
      attendees: [],
    };
    fetchMock
      .mockResolvedValueOnce(TOKEN_RESPONSE)
      .mockResolvedValueOnce(makeEventsResponse([allDayEvent]));

    prismaMock.calendarEvent.upsert.mockResolvedValue({} as any);

    await collectCalendarEvents();

    expect(prismaMock.calendarEvent.upsert).toHaveBeenCalledWith(
      expect.objectContaining({
        create: expect.objectContaining({ isAllDay: true }),
      })
    );
  });

  it("5. attendeeCount=2 のイベントが正しく保存される", async () => {
    const oneOnOneEvent = {
      ...baseEvent,
      id: "evt-1on1",
      attendees: [
        { self: true, responseStatus: "accepted" },
        { responseStatus: "accepted" },
      ],
    };
    fetchMock
      .mockResolvedValueOnce(TOKEN_RESPONSE)
      .mockResolvedValueOnce(makeEventsResponse([oneOnOneEvent]));

    prismaMock.calendarEvent.upsert.mockResolvedValue({} as any);

    await collectCalendarEvents();

    expect(prismaMock.calendarEvent.upsert).toHaveBeenCalledWith(
      expect.objectContaining({
        create: expect.objectContaining({ attendeeCount: 2 }),
      })
    );
  });

  it("6. nextPageToken がある場合に複数ページをフェッチ", async () => {
    const event1 = { ...baseEvent, id: "evt-page1" };
    const event2 = { ...baseEvent, id: "evt-page2" };

    fetchMock
      .mockResolvedValueOnce(TOKEN_RESPONSE)
      .mockResolvedValueOnce(makeEventsResponse([event1], "next-token-abc"))
      .mockResolvedValueOnce(makeEventsResponse([event2]));

    prismaMock.calendarEvent.upsert.mockResolvedValue({} as any);

    await collectCalendarEvents();

    // Token + page1 + page2 = 3 calls
    expect(fetchMock).toHaveBeenCalledTimes(3);
    expect(prismaMock.calendarEvent.upsert).toHaveBeenCalledTimes(2);
  });

  it("7. self の responseStatus が attendeeStatus に反映される", async () => {
    const tentativeEvent = {
      ...baseEvent,
      id: "evt-tentative",
      attendees: [
        { self: true, responseStatus: "tentative" },
        { responseStatus: "accepted" },
      ],
    };
    fetchMock
      .mockResolvedValueOnce(TOKEN_RESPONSE)
      .mockResolvedValueOnce(makeEventsResponse([tentativeEvent]));

    prismaMock.calendarEvent.upsert.mockResolvedValue({} as any);

    await collectCalendarEvents();

    expect(prismaMock.calendarEvent.upsert).toHaveBeenCalledWith(
      expect.objectContaining({
        create: expect.objectContaining({ attendeeStatus: "tentative" }),
      })
    );
  });

  it("8. 参加者リストに self がいない場合は attendeeStatus が unknown になる", async () => {
    // 自分が招待されていない会議（self フラグなし）
    const noSelfEvent = {
      ...baseEvent,
      id: "evt-no-self",
      attendees: [
        { responseStatus: "accepted" },
        { responseStatus: "accepted" },
      ],
    };
    fetchMock
      .mockResolvedValueOnce(TOKEN_RESPONSE)
      .mockResolvedValueOnce(makeEventsResponse([noSelfEvent]));

    prismaMock.calendarEvent.upsert.mockResolvedValue({} as any);

    await collectCalendarEvents();

    expect(prismaMock.calendarEvent.upsert).toHaveBeenCalledWith(
      expect.objectContaining({
        create: expect.objectContaining({ attendeeStatus: "unknown" }),
      })
    );
  });

  it("9. トークンキャッシュ有効時は OAuth2 エンドポイントを呼ばない", async () => {
    // First call: sets the cache
    fetchMock
      .mockResolvedValueOnce(TOKEN_RESPONSE)
      .mockResolvedValueOnce(makeEventsResponse([]));

    await collectCalendarEvents();
    expect(fetchMock).toHaveBeenCalledTimes(2);

    // Second call: token still valid, should not call OAuth2 endpoint
    fetchMock.mockResolvedValueOnce(makeEventsResponse([]));

    await collectCalendarEvents();
    // Only 1 new call (events API), NOT the token endpoint
    expect(fetchMock).toHaveBeenCalledTimes(3);
    expect(fetchMock).not.toHaveBeenNthCalledWith(
      3,
      "https://oauth2.googleapis.com/token",
      expect.anything()
    );
  });
});

describe("getAccessToken", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    resetTokenCache();
    process.env.GOOGLE_CLIENT_ID = "test-client-id";
    process.env.GOOGLE_CLIENT_SECRET = "test-client-secret";
    process.env.GOOGLE_REFRESH_TOKEN = "test-refresh-token";
  });

  it("成功時にアクセストークンを返す", async () => {
    fetchMock.mockResolvedValueOnce(TOKEN_RESPONSE);

    const token = await getAccessToken();
    expect(token).toBe("test-access-token");
  });
});
