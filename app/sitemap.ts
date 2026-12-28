import type { MetadataRoute } from "next";

const ORIGIN = "https://heelhitch.apps.grok.bot";

export default function sitemap(): MetadataRoute.Sitemap {
  return [
    { url: `${ORIGIN}/`, changeFrequency: "weekly", priority: 1 },
    { url: `${ORIGIN}/privacy.html`, changeFrequency: "monthly", priority: 0.4 },
  ];
}
