import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { BoostDemo } from "@/components/demos/boost";
import { CafeDemo } from "@/components/demos/cafe";
import { MedioDemo } from "@/components/demos/medio";
import { Footer } from "@/components/footer";
import { Rise } from "@/components/motion";
import { PROJECTS } from "@/lib/content";

const DEMOS: Record<string, typeof MedioDemo> = { medio: MedioDemo, cafemitra: CafeDemo, "boost-ai": BoostDemo };

type Props = { params: Promise<{ slug: string }> };

export function generateStaticParams() {
  return PROJECTS.map((p) => ({ slug: p.slug }));
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const p = PROJECTS.find((x) => x.slug === slug);
  return p ? { title: p.name, description: p.text } : {};
}

export default async function ProjectPage({ params }: Props) {
  const { slug } = await params;
  const at = PROJECTS.findIndex((x) => x.slug === slug);
  if (at < 0) notFound();
  const p = PROJECTS[at];
  const next = PROJECTS[(at + 1) % PROJECTS.length];
  const Demo = DEMOS[slug];
  const tall = p.shots.filter((s) => s.h > s.w);
  const wide = p.shots.filter((s) => s.h <= s.w);

  return (
    <>
      <main id="main" className="case">
        <div className="case-head">
          <Rise as="h1" lines={[p.name]} />
          <p className="line wide">{p.line}</p>
          <div>
            <p className="lead">{p.intro}</p>
            <p className="meta">{p.scope}, {p.year}</p>
          </div>
        </div>

        {Demo && p.demo && (
          <section className="try" id="try" aria-labelledby="try-title">
            <Demo>
              <h2 id="try-title">Try it</h2>
              <p className="text">{p.demo}</p>
            </Demo>
          </section>
        )}

        {tall.length > 0 && (
          <ul className={`phones n${tall.length}`}>
            {tall.map((s) => (
              <li key={s.src}>
                <figure>
                  <Image src={s.src} width={s.w} height={s.h} alt={s.alt} sizes="(max-width: 700px) 70vw, 24vw" />
                  <figcaption>{s.caption}</figcaption>
                </figure>
              </li>
            ))}
          </ul>
        )}

        <dl className="points">
          {p.points.map(([t, d]) => (
            <div key={t}>
              <dt>{t}</dt>
              <dd>{d}</dd>
            </div>
          ))}
        </dl>

        {(wide.length > 0 || p.video) && (
          <div className="screens">
            {wide.map((s) => (
              <figure key={s.src}>
                <Image src={s.src} width={s.w} height={s.h} alt={s.alt} sizes="(max-width: 860px) 100vw, 86vw" />
                <figcaption>{s.caption}</figcaption>
              </figure>
            ))}
            {p.video && (
              <figure>
                <video src={p.video.src} poster={p.video.poster} controls muted playsInline preload="none" aria-label={p.video.caption} />
                <figcaption>{p.video.caption}</figcaption>
              </figure>
            )}
          </div>
        )}

        <Link className="next" href={`/work/${next.slug}`}>
          <span>Next project</span>
          <b className="wide">{next.name}</b>
        </Link>
      </main>
      <Footer />
    </>
  );
}
