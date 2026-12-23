import { ContactForm } from "@/components/contact-form";
import { Cover } from "@/components/cover";
import { Footer } from "@/components/footer";
import { HeroBoard } from "@/components/hero-board";
import { Loader } from "@/components/loader";
import { Rise } from "@/components/motion";
import { Process } from "@/components/process";
import { Services } from "@/components/services";
import { Team } from "@/components/team";
import { Work } from "@/components/work";
import { FOUNDERS, MAIL, PROJECTS, STEPS } from "@/lib/content";

export default function Home() {
  return (
    <>
      <Loader />
      <main id="main">
        <HeroBoard>
          <Rise as="h1" lines={["We design", "and build", "software."]} />
          <p className="lead">Kelvor is a four-person tech studio in India. We make web apps, mobile products and AI tools, from first idea to launch.</p>
          <p className="act">
            <a className="btn" href="#contact">Start a project</a>
            <a className="more" href="#work">See our work</a>
          </p>
        </HeroBoard>

        <Work projects={PROJECTS} />

        <Services title={<Rise id="services-title" lines={["What we do"]} />} />

        <Process steps={STEPS} title="How a project runs" />

        <Cover>
          <Rise lines={["Launch isn’t", "the last move."]} />
          <p className="lead">In carrom, sinking the red piece only counts once you follow it with another. We stay after launch too: watch it in use, fix what trips people up, ship the next version.</p>
        </Cover>

        <section className="team" id="team" aria-labelledby="team-title">
          <div className="team-head">
            <Rise id="team-title" lines={["Four people,", "start to finish."]} />
            <p className="lead">There’s no account manager in between. The people you talk to are the people who design and build it.</p>
          </div>
          <Team people={FOUNDERS} />
        </section>

        <section className="contact" id="contact" aria-labelledby="contact-title">
          <Rise id="contact-title" lines={["Tell us what", "you’re making."]} />
          <div className="contact-by">
            <p className="lead">An idea, a rough sketch or a product that needs work. One of the four of us will write back.</p>
            <p className="mail">Or write to <a href={`mailto:${MAIL}`}>{MAIL}</a></p>
          </div>
          <ContactForm />
        </section>
      </main>
      <Footer />
    </>
  );
}
