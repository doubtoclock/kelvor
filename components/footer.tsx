import Link from "next/link";
import { LINKS, MAIL, NAV } from "@/lib/content";
import { FinaleBoard } from "./finale-board";

export function Footer() {
  return (
    <footer>
      <div className="foot">
        <nav aria-label="Footer">
          <ul>
            {NAV.map(([label, href]) => (
              <li key={href}><Link href={href}>{label}</Link></li>
            ))}
          </ul>
        </nav>
        <ul className="reach">
          <li><a href={`mailto:${MAIL}`}>{MAIL}</a></li>
          <li><a href={LINKS.linkedin}>LinkedIn</a></li>
          <li><a href={LINKS.x}>X</a></li>
        </ul>
      </div>
      <FinaleBoard before={<p>India, working globally</p>} after={<p>© 2026 Kelvor</p>} />
    </footer>
  );
}
