import { getCloudflareContext } from "@opennextjs/cloudflare";

type HealthRow = {
  ok: number;
};

export async function GET() {
  try {
    const { env } = await getCloudflareContext({ async: true });
    const healthRow = await env.DB.prepare("SELECT 1 AS ok").first<HealthRow>();

    if (healthRow?.ok !== 1) {
      return Response.json(
        { status: "error", d1: "unavailable" },
        { status: 503 }
      );
    }

    return Response.json({ status: "ok", d1: "ok" });
  } catch (error) {
    console.error("Health check failed", error);
    return Response.json(
      { status: "error", d1: "unavailable" },
      { status: 503 }
    );
  }
}
