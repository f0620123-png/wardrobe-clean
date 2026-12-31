import { get, put, del } from "@vercel/blob";
import { wardrobe } from "../server/wardrobe.cjs";
const path = (kind) =>
  kind === "devices"
    ? "wardrobe/devices-v1.json"
    : kind?.startsWith("photos/")
      ? "wardrobe/" + kind + ".json"
      : kind === "access"
        ? "wardrobe/access-v1.json"
        : "wardrobe/v1.json";
export default wardrobe(
  {
    async read(kind) {
      const result = await get(path(kind), {
        access: "private",
        useCache: false,
        headers: { "accept-encoding": "identity" },
      });
      if (!result) return null;
      if (!result.blob.etag) throw Error("Missing revision");
      return {
        state: await new Response(result.stream).json(),
        etag: result.blob.etag,
      };
    },
    async remove(kind) {
      await del(path(kind));
    },
    async write(state, etag, kind) {
      await put(path(kind), JSON.stringify(state), {
        access: "private",
        addRandomSuffix: false,
        contentType: "application/json",
        ...(etag ? { ifMatch: etag } : { allowOverwrite: false }),
      });
    },
  },
  process.env.WARDROBE_OWNER_SHA256,
);
