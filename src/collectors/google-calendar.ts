import { prisma } from "../db/client";
import { isGoogleCalendarConfigured } from "../lib/validateEnv";

// Token cache (module-scope)
let cachedAccessToken: string | null = null;
let tokenExpiresAt = 0;

interface TokenResponse {
  access_token: string;
  expires_in: number;
  token_type: string;
}

/** Reset token cache (exported for testing only) */
export function resetTokenCache(): void {
  cachedAccessToken = null;
  tokenExpiresAt = 0;
}

/** Get a valid access token, refreshing if needed (with 5-min buffer) */
export async function getAccessToken(): Promise<string> {
  const now = Date.now();
  if (cachedAccessToken && now < tokenExpiresAt - 5 * 60 * 1000) {
    return cachedAccessToken;
  }

  const clientId = process.env.GOOGLE_CLIENT_ID!;
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET!;
  const refreshToken = process.env.GOOGLE_REFRESH_TOKEN!;

  const body = new URLSearchParams({
    client_id: clientId,
    client_secret: clientSecret,
    refresh_token: refreshToken,
    grant_type: "refresh_token",
  });

  const res = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: body.toString(),
  });

  if (!res.ok) {
    const text = await res.text();
    throw new Error(`Google OAuth2 token refresh failed (${res.status}): ${text}`);
  }

  const data = (await res.json()) as TokenResponse;
  cachedAccessToken = data.access_token;
  tokenExpiresAt = now + data.expires_in * 1000;
  return cachedAccessToken;
}

interface CalendarEventAttendee {
  self?: boolean;
  responseStatus?: string;
}

interface GoogleCalendarEvent {
  id: string;
  summary?: string;
  status?: string;
  start?: { dateTime?: string; date?: string };
  end?: { dateTime?: string; date?: string };
  attendees?: CalendarEventAttendee[];
}

interface CalendarEventsResponse {
  items?: GoogleCalendarEvent[];
  nextPageToken?: string;
}

export async function collectCalendarEvents(): Promise<void> {
  if (!isGoogleCalendarConfigured()) {
    console.warn("[Google Calendar] Credentials not configured, skipping");
    return;
  }

  const calendarId = process.env.GOOGLE_CALENDAR_ID ?? "primary";
  const accessToken = await getAccessToken();

  // 初回取得期間の上限（CALENDAR_INITIAL_FETCH_DAYS、デフォルト90日）
  const initialFetchDays = parseInt(process.env.CALENDAR_INITIAL_FETCH_DAYS ?? "90", 10);

  const timeMax = new Date();

  // 最新イベントを確認して差分同期の timeMin を決定
  const latestEvent = await prisma.calendarEvent.findFirst({
    where: { calendarId },
    orderBy: { syncedAt: 'desc' },
  });

  const timeMin = new Date();
  if (latestEvent) {
    // エッジケースを避けるために少し重複して取得（5分間のマージン）
    timeMin.setTime(latestEvent.syncedAt.getTime() - 5 * 60 * 1000);
  } else {
    // 初回取得：CELENDAR_INITIAL_FETCH_DAYS 日分のイベントのみ取得
    timeMin.setDate(timeMin.getDate() - initialFetchDays);
    console.log(`[Google Calendar] 初回取得: 過去${initialFetchDays}日分のイベントを取得します`);
  }

  const baseUrl = `https://www.googleapis.com/calendar/v3/calendars/${encodeURIComponent(calendarId)}/events`;
  const params = new URLSearchParams({
    timeMin: timeMin.toISOString(),
    timeMax: timeMax.toISOString(),
    singleEvents: "true",
    showDeleted: "true",
    maxResults: "250",
  });

  let pageToken: string | undefined;
  let syncedCount = 0;

  do {
    if (pageToken) params.set("pageToken", pageToken);

    const res = await fetch(`${baseUrl}?${params.toString()}`, {
      headers: { Authorization: `Bearer ${accessToken}` },
    });

    if (!res.ok) {
      const text = await res.text();
      throw new Error(`Google Calendar API error (${res.status}): ${text}`);
    }

    const data = (await res.json()) as CalendarEventsResponse;
    const items = data.items ?? [];

    for (const event of items) {
      if (event.status === "cancelled") {
        // Soft delete if exists
        const existingEvent = await prisma.calendarEvent.findUnique({ where: { id: event.id } });
        if (existingEvent) {
          await prisma.calendarEvent.update({
            where: { id: event.id },
            data: { isDeleted: true, syncedAt: new Date() },
          });
          syncedCount++;
        }
        continue;
      }

      const isAllDay = !event.start?.dateTime;
      const startTime = event.start?.dateTime
        ? new Date(event.start.dateTime)
        : event.start?.date
          ? new Date(event.start.date)
          : null;
      const endTime = event.end?.dateTime
        ? new Date(event.end.dateTime)
        : event.end?.date
          ? new Date(event.end.date)
          : null;

      if (!startTime || !endTime) continue;

      const attendees = event.attendees ?? [];
      const attendeeCount = attendees.length;
      const selfAttendee = attendees.find((a) => a.self);
      // selfAttendee が未定義（招待されていない会議）は "unknown" にして accepted フィルタで除外させる
      const attendeeStatus = selfAttendee?.responseStatus ?? (attendees.length === 0 ? "accepted" : "unknown");

      await prisma.calendarEvent.upsert({
        where: { id: event.id },
        create: {
          id: event.id,
          calendarId,
          summary: event.summary ?? "(no title)",
          startTime,
          endTime,
          isAllDay,
          attendeeCount,
          attendeeStatus,
        },
        update: {
          summary: event.summary ?? "(no title)",
          startTime,
          endTime,
          isAllDay,
          attendeeCount,
          attendeeStatus,
          isDeleted: false,
          syncedAt: new Date(),
        },
      });
      syncedCount++;
    }

    pageToken = data.nextPageToken;
  } while (pageToken);

  console.log(`[Google Calendar] Synced ${syncedCount} events`);
}
