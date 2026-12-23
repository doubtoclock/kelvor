import type { Metadata } from "next";
import { Footer } from "@/components/footer";
import { Rise } from "@/components/motion";
import { Tiles } from "@/components/tiles";
import { PROJECTS } from "@/lib/content";

export const metadata: Metadata = { title: "All work", description: "Every product Kelvor has designed and built." };

export default function WorkPage() {
  return (
    <>
      <main id="main" className="case all">
        <div className="case-head"><Rise as="h1" lines={["All work"]} /></div>
        <Tiles projects={PROJECTS} />
      </main>
      <Footer />
    </>
  );
}
