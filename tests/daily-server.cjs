// Test-only, disposable local server. Never contacts Vercel or real storage.
const http = require("node:http"),
  { wardrobe } = require(process.cwd() + "/server/wardrobe.cjs");
const db = new Map();
let n = 0;
const handler = wardrobe(
  {
    async read(k) {
      return structuredClone(db.get(k));
    },
    async write(state, etag, k) {
      if (db.get(k)?.etag !== etag) throw Error("invalid");
      db.set(k, { state: structuredClone(state), etag: String(++n) });
    },
    async remove(k) {
      db.delete(k);
    },
  },
  require("node:crypto")
    .createHash("sha256")
    .update("b".repeat(64))
    .digest("hex"),
);
http
  .createServer(async (req, res) => {
    if (req.url.startsWith("/api/wardrobe")) {
      req.query = Object.fromEntries(
        new URL(req.url, "http://localhost").searchParams,
      );
      let data = "";
      for await (const c of req) data += c;
      req.body = data ? JSON.parse(data) : null;
      res.status = (n) => {
        res.statusCode = n;
        return res;
      };
      res.json = (v) => {
        res.setHeader("Content-Type", "application/json");
        res.end(JSON.stringify(v));
      };
      await handler(req, res);
      return;
    }
    if (req.url.split("?")[0] === "/" || req.url.startsWith("/static/")) {
      let r = await fetch("http://127.0.0.1:3177" + req.url);
      res.setHeader("Content-Type", r.headers.get("Content-Type"));
      return res.end(Buffer.from(await r.arrayBuffer()));
    }
    res.statusCode = 404;
    res.end();
  })
  .listen(process.env.DEVICE_TEST ? 3182 : 3181, "127.0.0.1");
if(process.env.DEVICE_TEST){
  http.createServer((req,res)=>{
    res.setHeader("Content-Type","text/html");
    res.end('<iframe width="375" height="820" src="http://127.0.0.1:3182/"></iframe>');
  }).listen(3179,"127.0.0.1");
}
