import Link from "next/link";
import type { Project } from "@/lib/content";
import { Visual } from "./visual";

/** Projects as a plain grid: the all-projects page, and the home page without JavaScript or with reduced motion. */
export function Tiles({ projects, as: Name = "h2" }: { projects: Project[]; as?: "h2" | "h3" }) {
  return (
    <ul className="tiles">
      {projects.map((p) => (
        <li key={p.slug}>
          <Link href={`/work/${p.slug}`}>
            <div className="tile" style={{ background: p.look.ground }}><Visual p={p} /></div>
            <Name className="wide">{p.name}</Name>
            <p>{p.line}</p>
          </Link>
        </li>
      ))}
    </ul>
  );
}
