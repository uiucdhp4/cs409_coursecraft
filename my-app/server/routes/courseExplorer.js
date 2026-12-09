import { Router } from "express";

const EXPLORER_ORIGIN = "https://courses.illinois.edu";
const router = Router();

router.get(/.*/, async (req, res) => {
  try {
    const relativePath = req.path.replace(/^\//, "");
    const targetUrl = new URL(
      `/cisapp/explorer/${relativePath}`,
      EXPLORER_ORIGIN
    );

    if (req.url.includes("?")) {
      targetUrl.search = req.url.slice(req.url.indexOf("?"));
    }

    const upstream = await fetch(targetUrl, {
      headers: {
        Accept: "application/xml, text/xml, */*",
      },
    });

    const body = await upstream.text();
    res.status(upstream.status);
    res.set(
      "Content-Type",
      upstream.headers.get("content-type") || "application/xml; charset=utf-8"
    );
    return res.send(body);
  } catch {
    return res.status(502).json({
      error: "Could not reach the UIUC Course Explorer.",
    });
  }
});

export default router;
