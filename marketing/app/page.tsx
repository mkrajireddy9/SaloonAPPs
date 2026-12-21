import Image from "next/image";
import portrait from "../../mobile/assets/halo.png";
import {
  ArrowRight,
  ArrowUpRight,
  ArrowDown,
  CalendarDays,
  Scissors,
  Clock,
  Store,
  ChartNoAxesCombined,
  Users,
  Sparkles,
  BookHeart,
  CircleCheck,
} from "lucide-react";
import { links, recommended } from "./config";
import { loadSite } from "./data";
import { Nav, Effects } from "./Nav";
import { HeroArt } from "./Previews";
import { Stats, Showcase, Studio, Pricing } from "./Sections";

export const revalidate = 120;
const features = [
  [
    CalendarDays,
    "Online booking",
    "Choose a branch, service, stylist and time. Follow requests through confirmation.",
    "slots",
  ],
  [
    Store,
    "Salon management",
    "Run the day from one place, from the first appointment to the last invoice.",
    "studio",
  ],
  [
    Users,
    "Staff management",
    "Give reception and stylists their own access. Set working days and time off.",
    "staff",
  ],
  [
    ChartNoAxesCombined,
    "Business analytics",
    "Track confirmed revenue, cancellations and service demand.",
    "chart",
  ],
  [
    BookHeart,
    "Customer experience",
    "Carry client preferences and visit history into the next consultation.",
    "stylist",
  ],
  [
    Scissors,
    "Service menu",
    "Set prices, discounts and availability before clients book.",
    "detail",
  ],
  [
    Sparkles,
    "AI Hairstyle Studio",
    "Explore hairstyle suggestions and previews where enabled.",
    "ai",
  ],
] as const;
function Features({ ai }: { ai: boolean }) {
  return (
    <section id="features" className="wrap block reveal">
      <div className="kicker">Features</div>
      <h2>
        From first search to <em>next visit.</em>
      </h2>
      <div className="bento">
        {features
          .filter((f) => ai || f[3] !== "ai")
          .map(([Icon, title, text, id]) => (
            <a
              key={id}
              href={id === "ai" ? "#ai-studio" : "#showcase"}
              className={"feature " + id}
            >
              <div>
                <Icon />
                <h3>{title}</h3>
                <p>{text}</p>
              </div>
              {id === "slots" ? (
                <div className="chips">
                  <span>10:00</span>
                  <span>10:30</span>
                  <span>11:15</span>
                </div>
              ) : id === "chart" ? (
                <div className="miniBars">
                  {[40, 75, 50, 88, 63, 100, 82].map((h) => (
                    <i key={h} style={{ height: h + "%" }} />
                  ))}
                </div>
              ) : id === "staff" ? (
                <div className="chips">
                  <span>Reception</span>
                  <span>Stylist</span>
                </div>
              ) : id === "ai" ? (
                <div className="looks">
                  {["airy", "gloss", "lob"].map((style) => (
                    <Image
                      key={style}
                      src={"/hair-" + style + ".svg"}
                      width={64}
                      height={64}
                      alt=""
                    />
                  ))}
                </div>
              ) : (
                <Image
                  className="photo"
                  alt=""
                  fill
                  sizes="(max-width:700px) 92vw, 33vw"
                  src={"/" + id + ".webp"}
                />
              )}
            </a>
          ))}
      </div>
    </section>
  );
}
export default async function Home() {
  const { counts, plans, ai } = await loadSite();
  return (
    <>
      <a className="skip" href="#main">
        Skip to content
      </a>
      <Nav customer={links.customer} ai={ai} />
      <Effects />
      <main id="main">
        <section className="hero" id="home">
          <div className="heroFrame">
            <div className="portrait">
              <Image src={portrait} alt="" fill priority sizes="100vw" />
            </div>
            <div className="wrap lead">
              <div className="intro">
                <div className="kicker">
                  <Sparkles size={16} /> Salon booking & management
                </div>
                <h1>
                  Everything your
                  <br /> salon needs,
                  <br /> <em>in one place.</em>
                </h1>
                <p>
                  Discover salons and book a stylist you love. Run your salon’s
                  schedule, team and billing with Halo.
                </p>
                <div className="actions">
                  <a className="btn" href={links.partner}>
                    Become a salon partner <ArrowUpRight />
                  </a>
                  <a className="btn outline" href="#showcase">
                    Explore Halo <ArrowDown />
                  </a>
                </div>
              </div>
              <div className="art">
                <HeroArt />
                <small>Product preview · Sample data</small>
              </div>
              <div className="scrollCue" aria-hidden="true">
                <ArrowDown /> Scroll to explore
              </div>
              <div className="chapter" aria-hidden="true">
                <span>01</span>
                <i />
                <span>02</span>
              </div>
            </div>
          </div>
        </section>
        {counts ? (
          <Stats counts={counts} />
        ) : (
          <div className="journey">
            <div className="wrap">
              <b>For customers</b>
              {[
                "Discover salons",
                "Choose a service",
                "Book a visit",
                "Manage appointments",
              ].map((t) => (
                <span key={t}>
                  <ArrowRight />
                  {t}
                </span>
              ))}
            </div>
          </div>
        )}
        <Features ai={ai} />
        <Showcase ai={ai} customer={links.customer} salon={links.salon} />
        <section className="wrap block reveal" id="how-it-works">
          <div className="kicker">How it works</div>
          <h2>
            Open your salon on <em>Halo.</em>
          </h2>
          <div className="walkthrough">
            <div className="frames" aria-hidden="true">
              {["studio", "detail", "stylist"].map((name) => (
                <Image
                  key={name}
                  src={"/" + name + ".webp"}
                  alt=""
                  fill
                  sizes="(max-width: 760px) 90vw, 45vw"
                />
              ))}
              <div className="finishFrame">
                <HeroArt />
              </div>
            </div>
            <ol className="steps">
              {[
                [
                  "Register your salon",
                  "Send your salon name and location for approval. Check your email for access details.",
                ],
                [
                  "Build your menu",
                  "Add services and prices, set working hours and invite your team.",
                ],
                [
                  "Receive bookings",
                  "Review requests, confirm times and see who’s coming in today.",
                ],
                [
                  "Plan what’s next",
                  "Compare bookings by service and see how much each branch brings in.",
                ],
              ].map(([t, p], i) => (
                <li key={t}>
                  <b>0{i + 1}</b>
                  <h3>{t}</h3>
                  <p>{p}</p>
                </li>
              ))}
            </ol>
          </div>
        </section>
        {ai && <Studio />}
        <Pricing
          plans={plans}
          recommended={recommended}
          partner={links.partner}
          demo={links.demo}
        />
        <section className="wrap block about reveal" id="about">
          <div className="storyImage">
            <Image
              src="/stylist.webp"
              alt="A stylist cutting a client’s hair in a salon"
              fill
              sizes="(max-width:700px) 92vw, 45vw"
            />
          </div>
          <div>
            <div className="kicker">About Halo</div>
            <h2>
              More time for <em>the chair.</em>
            </h2>
            <p>
              Halo connects the people booking a visit with the team behind it.
              Clients can check their appointments from home. Reception can see
              the day’s bookings, and stylists can prepare for their next
              client.
            </p>
            <p>
              <CircleCheck /> A shared schedule for the team
            </p>
            <p>
              <Clock /> A record of past visits for each customer
            </p>
            <a className="textLink" href={links.demo}>
              Request a walkthrough <ArrowUpRight />
            </a>
          </div>
        </section>
        <section className="end" id="start">
          <div className="orbit" />
          <div className="wrap">
            <h2>
              Ready to grow your salon <em>with Halo?</em>
            </h2>
            <div className="actions">
              <a className="btn" href={links.partner}>
                Become a salon partner <ArrowUpRight />
              </a>
              <a className="btn outline" href="#pricing">
                Explore plans
              </a>
            </div>
            <a href={links.customer}>
              Looking for a salon? Sign in to book <ArrowRight />
            </a>
          </div>
        </section>
      </main>
      <footer className="wrap" id="contact">
        <div>
          <a className="brand" href="#home">
            <span>h⁺</span>Halo Salon
          </a>
          <p>© {new Date().getFullYear()} Halo Salon</p>
        </div>
        <div>
          <b>Product</b>
          <a href="#features">Features</a>
          <a href="#showcase">Explore Halo</a>
          <a href="#pricing">Pricing</a>
        </div>
        <div>
          <b>Contact</b>
          <a href={links.demo}>Request a demo</a>
          <a href={links.salon}>Salon login</a>
          <a href={links.customer}>Customer login</a>
        </div>
        <div>
          <b>Legal</b>
          <a href={links.privacy}>Privacy policy</a>
          <a href={links.terms}>Terms of service</a>
        </div>
      </footer>
    </>
  );
}
