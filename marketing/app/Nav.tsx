"use client";
import { useState, useRef, useEffect } from "react";
import { Menu, X, ArrowUpRight } from "lucide-react";
export function Nav({ customer, ai }: { customer: string; ai: boolean }) {
  const [open, setOpen] = useState(false);
  const button = useRef<HTMLButtonElement>(null);
  const header = useRef<HTMLElement>(null);
  useEffect(() => {
    function onScroll() {
      header.current?.classList.toggle("glass", scrollY > 15);
    }
    function outside(e: Event) {
      if (!header.current?.contains(e.target as Node)) setOpen(false);
    }
    function escape(e: KeyboardEvent) {
      if (e.key === "Escape" && open) {
        setOpen(false);
        button.current?.focus();
      }
    }
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    document.addEventListener("keydown", escape);
    document.addEventListener("pointerdown", outside);
    document.addEventListener("focusin", outside);
    return () => {
      window.removeEventListener("scroll", onScroll);
      document.removeEventListener("keydown", escape);
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("focusin", outside);
    };
  }, [open]);
  return (
    <header ref={header} className={open ? "expanded glass" : ""}>
      <div
        className="wrap mast"
        onClick={(e) => {
          if ((e.target as Element).closest("a")) setOpen(false);
        }}
      >
        <a className="brand" href="#home">
          <span>h⁺</span>Halo Salon
        </a>
        <button
          className="menu"
          aria-expanded={open}
          aria-controls="nav"
          aria-label={open ? "Close menu" : "Open menu"}
          ref={button}
          onClick={() => setOpen(!open)}
        >
          {open ? <X /> : <Menu />}
        </button>
        <nav id="nav" aria-label="Main">
          {[
            "Home",
            "Features",
            "How it works",
            ...(ai ? ["AI Studio"] : []),
            "Pricing",
            "About",
            "Contact",
          ].map((title) => (
            <a
              key={title}
              href={"#" + title.toLowerCase().replaceAll(" ", "-")}
            >
              {title}
            </a>
          ))}
          <a className="login" href={customer}>
            Login
          </a>
        </nav>
        <a className="btn small" href="#start">
          Get started <ArrowUpRight />
        </a>
      </div>
    </header>
  );
}

const clamp = (n: number) => Math.min(1, Math.max(0, n));
const ease = (n: number) => n * n * (3 - 2 * n);

export function Effects() {
  useEffect(() => {
    const reduced = matchMedia("(prefers-reduced-motion: reduce)");
    const fine = matchMedia("(pointer:fine) and (min-width:901px)");
    const hero = document.querySelector<HTMLElement>(".hero")!;
    const frame = hero.querySelector<HTMLElement>(".heroFrame")!;
    const scene = hero.querySelector<HTMLElement>(".scene")!;
    const walk = document.querySelector<HTMLElement>(".walkthrough")!;
    const steps = Array.from(walk.querySelectorAll("li"));
    const nodes = Array.from(
      document.querySelectorAll<HTMLElement>(
        ".hero .art, main h2, .feature, #showcase .wrap, #ai-studio, .steps li, .plans article, .storyImage, .about>div:last-child, .end",
      ),
    );
    let request = 0;
    let x = 0,
      y = 0;
    const update = () => {
      request = 0;
      if (reduced.matches) return;
      const h = window.innerHeight;
      // Measure before writing styles. Progress is reversible, including when the page is restored mid-scroll.
      const heroBox = hero.getBoundingClientRect();
      const travel = heroBox.height - frame.offsetHeight;
      const progress = travel > 1 ? clamp(-heroBox.top / travel) : 1;
      const rects = nodes.map((node) => {
        // Use layout positions, so a card's own transform cannot affect its progress.
        let top = -window.scrollY;
        for (
          let p: HTMLElement | null = node;
          p;
          p = p.offsetParent as HTMLElement | null
        )
          top += p.offsetTop;
        return { top, height: node.offsetHeight };
      });
      const boxes = steps.map((step) => step.getBoundingClientRect());
      const active = boxes.reduce(
        (current, box, i) => (box.top < h * 0.54 ? i : current),
        0,
      );
      const length = document.documentElement.scrollHeight - h;
      if (heroBox.bottom >= -h) {
        hero.style.setProperty("--scroll", progress.toFixed(4));
        hero.style.setProperty(
          "--product",
          ease(clamp((progress - 0.08) / 0.76)).toFixed(4),
        );
        scene.style.setProperty("--x", x + "deg");
        scene.style.setProperty("--y", y + "deg");
      }
      document.documentElement.style.setProperty(
        "--read",
        String(clamp(window.scrollY / Math.max(length, 1))),
      );
      walk.dataset.step = String(active);
      walk.style.setProperty(
        "--step-progress",
        String(clamp((h * 0.54 - boxes[active].top) / boxes[active].height)),
      );
      steps.forEach((step, i) =>
        step.classList.toggle("current", i === active),
      );
      nodes.forEach((node, i) => {
        const { top, height } = rects[i];
        const stagger =
          innerWidth > 900 && node.matches(".feature,.plans article")
            ? rects.filter((r, j) => j < i && Math.abs(r.top - top) < 6)
                .length * 34
            : 0;
        const start = clamp((h - top - stagger) / Math.min(h * 0.38, 290));
        const reveal = length - window.scrollY < 3 ? 1 : ease(start);
        const through = clamp((h - top) / (h + height));
        node.style.setProperty("--enter", reveal.toFixed(4));
        node.style.setProperty("--travel", through.toFixed(4));
      });
    };
    function queue() {
      if (!request && !reduced.matches) request = requestAnimationFrame(update);
    }
    function pointer(event: PointerEvent) {
      if (
        !fine.matches ||
        reduced.matches ||
        window.scrollY > hero.offsetHeight
      )
        return;
      x = (event.clientX / innerWidth - 0.5) * 14;
      y = (0.5 - event.clientY / innerHeight) * 10;
      queue();
    }
    const resize = new ResizeObserver(queue);
    resize.observe(document.body);
    window.addEventListener("pointermove", pointer, { passive: true });
    window.addEventListener("scroll", queue, { passive: true });
    window.addEventListener("resize", queue);
    reduced.addEventListener("change", queue);
    update();
    return () => {
      cancelAnimationFrame(request);
      resize.disconnect();
      reduced.removeEventListener("change", queue);
      window.removeEventListener("scroll", queue);
      window.removeEventListener("resize", queue);
      window.removeEventListener("pointermove", pointer);
    };
  }, []);
  return null;
}
