import type { MetadataRoute } from "next";
import { PROJECTS } from "@/lib/content";

const BASE = "https://www.kelvor.co.in";
export default function sitemap(): MetadataRoute.Sitemap {
  return [{ url: BASE }, { url: `${BASE}/work` }, ...PROJECTS.map((p) => ({ url: `${BASE}/work/${p.slug}` }))];
}
