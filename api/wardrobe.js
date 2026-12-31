import { get, put } from "@vercel/blob";
import { wardrobe } from "../server/wardrobe.cjs";
const path = "wardrobe/v1.json";
export default wardrobe(
  {
    async read() {
      const result = await get(path, { access: "private", useCache: false });
      if (!result) return null;
      return {
        state: await new Response(result.stream).json(),
        etag: result.blob.etag,
      };
    },
    async write(state, etag) {
      await put(path, JSON.stringify(state), {
        access: "private",
        addRandomSuffix: false,
        contentType: "application/json",
        ...(etag ? { ifMatch: etag } : { allowOverwrite: false }),
      });
    },
  },
  process.env.WARDROBE_OWNER_SHA256,
);
