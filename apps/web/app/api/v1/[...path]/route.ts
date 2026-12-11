import { NextRequest, NextResponse } from "next/server";

const backendBase = (process.env.INTERNAL_API_URL || "http://127.0.0.1:8080").replace(/\/$/, "");

async function proxy(
  request: NextRequest,
  context: { params: Promise<{ path: string[] }> }
) {
  const { path } = await context.params;
  const targetUrl = `${backendBase}/api/v1/${path.join("/")}${request.nextUrl.search}`;

  const forwardHeaders = new Headers();
  const accept = request.headers.get("accept");
  forwardHeaders.set("Accept", accept || "*/*");
  const cookie = request.headers.get("cookie");
  if (cookie) forwardHeaders.set("cookie", cookie);
  const csrf = request.headers.get("x-csrf-token");
  if (csrf) forwardHeaders.set("x-csrf-token", csrf);
  const contentType = request.headers.get("content-type");
  if (contentType) forwardHeaders.set("content-type", contentType);
  const forwardedFor = request.headers.get("x-forwarded-for");
  if (forwardedFor) forwardHeaders.set("x-forwarded-for", forwardedFor);
  const realIp = request.headers.get("x-real-ip");
  if (realIp) forwardHeaders.set("x-real-ip", realIp);

  let body: ArrayBuffer | undefined;
  if (request.method !== "GET" && request.method !== "HEAD") {
    body = await request.arrayBuffer();
  }

  try {
    const upstream = await fetch(targetUrl, {
      method: request.method,
      headers: forwardHeaders,
      body,
      cache: "no-store"
    });

    const responseHeaders = new Headers();
    const resType = upstream.headers.get("Content-Type");
    if (resType) {
      responseHeaders.set("Content-Type", resType);
    }
    const cacheCtrl = upstream.headers.get("Cache-Control");
    if (cacheCtrl) {
      responseHeaders.set("Cache-Control", cacheCtrl);
    }
    const contentDisp = upstream.headers.get("Content-Disposition");
    if (contentDisp) {
      responseHeaders.set("Content-Disposition", contentDisp);
    }
    const etag = upstream.headers.get("ETag");
    if (etag) {
      responseHeaders.set("ETag", etag);
    }

    const setCookies =
      typeof upstream.headers.getSetCookie === "function"
        ? upstream.headers.getSetCookie()
        : [];
    for (const c of setCookies) {
      responseHeaders.append("Set-Cookie", c);
    }

    const raw = await upstream.arrayBuffer();
    return new NextResponse(raw, {
      status: upstream.status,
      headers: responseHeaders
    });
  } catch {
    return NextResponse.json(
      { error: { code: "api_unreachable", message: "Backend API is currently unavailable" } },
      { status: 503 }
    );
  }
}

export const GET = proxy;
export const POST = proxy;
export const PUT = proxy;
export const PATCH = proxy;
export const DELETE = proxy;
