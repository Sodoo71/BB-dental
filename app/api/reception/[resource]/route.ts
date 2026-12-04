import { requireUser } from "@/lib/auth";
import { ApiError, body, json, safe, sameOrigin } from "@/lib/http";
import { grantedByOverride, requireApiModule } from "@/lib/permissions";
import {
  RECEPTION_ROLES,
  receptionAction,
  receptionData,
} from "@/lib/reception";
type Context = { params: Promise<{ resource: string }> };

/**
 * Reception work is open to RECEPTION and ADMIN, or to anyone an admin has
 * explicitly granted the module for. A switched-off module returns 403.
 */
async function receptionActor(resource: string) {
  const actor = await requireUser();
  if (
    !(RECEPTION_ROLES as readonly string[]).includes(actor.role) &&
    !grantedByOverride(actor, "reception", resource)
  )
    throw new ApiError(403, "Энэ үйлдлийг хийх эрхгүй.");
  requireApiModule(actor, "reception", resource);
  return actor;
}

export async function GET(req: Request, ctx: Context) {
  return safe(async () => {
    const { resource } = await ctx.params;
    return json(
      await receptionData(
        await receptionActor(resource),
        resource,
        new URL(req.url).searchParams,
      ),
    );
  });
}
export async function POST(req: Request, ctx: Context) {
  return safe(async () => {
    sameOrigin(req);
    const { resource } = await ctx.params;
    const actor = await receptionActor(resource);
    return json(await receptionAction(actor, resource, await body(req)));
  });
}
