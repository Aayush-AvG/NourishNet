  "use client";

  import {
    useEffect,
    useMemo,
    useRef,
    useState,
    type FormEvent,
    type ReactNode,
  } from "react";

  /* ============================================================
    NourishNet — Next.js (App Router) page.tsx + Tailwind CSS
    Drop this file at: app/page.tsx
    - No tailwind.config changes needed (theme uses arbitrary values)
    - No next.config changes needed (hero image is a CSS background)
    - Data is stored in the visitor's browser (localStorage demo)
  ============================================================ */

  /* ---------- Types ---------- */

  type Tab = "donate" | "receive" | "volunteer";

  type Donation = {
    id: string;
    food: string;
    quantity: number;
    category: string;
    location: string;
    contact: string;
    deadline: string;
    description: string;
    createdAt: string;
    status?: "Available" | "Claimed";
  };

  type FoodRequest = {
    id: string;
    name: string;
    kind: string;
    people: number;
    need: string;
    location: string;
    contact: string;
    neededBy: string;
    notes: string;
    createdAt: string;
  };

  type Volunteer = {
    id: string;
    name: string;
    contact: string;
    area: string;
    role: string;
    availability: string;
    vehicle: boolean;
    message: string;
    createdAt: string;
  };

  /* ---------- Theme / shared class strings ---------- */

  const serif = "font-[family-name:var(--font-playfair)]";
  const glass =
    "bg-white/30 backdrop-blur-[18px] border border-white/75 shadow-[0_12px_35px_rgba(45,75,49,0.07)]";
  const glassBtn =
    "inline-flex items-center justify-center gap-2 rounded-[14px] border border-white/80 bg-white/30 px-5 py-3 font-bold text-[#284b34] shadow-[0_5px_18px_rgba(45,75,49,0.06)] backdrop-blur-[18px] transition hover:-translate-y-0.5 hover:bg-white/65 hover:shadow-[0_10px_25px_rgba(45,75,49,0.12)]";
  const primaryBtn =
    "inline-flex items-center justify-center gap-2 rounded-[14px] border border-[#426b4c] bg-[#426b4c] px-6 py-3.5 font-bold text-white transition hover:-translate-y-0.5 hover:bg-[#284b34]";
  const orangeBtn =
    "inline-flex items-center justify-center gap-2 rounded-[14px] border border-[#d58a52] bg-[#d58a52] px-6 py-3.5 font-bold text-white transition hover:-translate-y-0.5 hover:bg-[#bf7539]";
  const inputCls =
    "w-full rounded-xl border border-[#5b785d]/20 bg-white/50 px-3.5 py-3 text-[13px] text-[#26382b] outline-none transition placeholder:text-[#788579]/70 focus:border-[#779d7c] focus:ring-[3px] focus:ring-[#649166]/10";
  const statusChip =
    "whitespace-nowrap rounded-full bg-[#e6f0e4] px-2.5 py-1 text-[10px] font-bold text-[#426b4c]";
  const deleteBtn =
    "rounded-[9px] bg-[#be5041]/10 px-3 py-1.5 text-[11px] font-bold text-[#a3483c] transition hover:bg-[#be5041]/20";

  const SECTION_IDS = ["home", "roles", "impact", "how", "join"] as const;

  /* ---------- Helpers ---------- */

  const uid = () =>
    typeof crypto !== "undefined" && crypto.randomUUID
      ? crypto.randomUUID()
      : Date.now().toString() + Math.random().toString(16).slice(2);

  function formatDate(value?: string) {
    if (!value) return "Not specified";
    const d = new Date(value);
    if (Number.isNaN(d.getTime())) return "Not specified";
    return d.toLocaleString("en-IN", {
      day: "numeric",
      month: "short",
      hour: "2-digit",
      minute: "2-digit",
    });
  }

  const validPhone = (v: string) => {
    const digits = v.replace(/\D/g, "");
    return digits.length >= 7 && digits.length <= 15;
  };

  const isFuture = (v: string) => {
    const d = new Date(v);
    return !!v && !Number.isNaN(d.getTime()) && d > new Date();
  };

  function useStored<T>(key: string) {
    const [items, setItems] = useState<T[]>([]);
    const [ready, setReady] = useState(false);

    useEffect(() => {
      try {
        const raw = JSON.parse(localStorage.getItem(key) || "[]");
        if (Array.isArray(raw)) setItems(raw);
      } catch {
        /* ignore corrupt data */
      }
      setReady(true);
    }, [key]);

    const update = (fn: (prev: T[]) => T[]) => {
      setItems((prev) => {
        const next = fn(prev);
        try {
          localStorage.setItem(key, JSON.stringify(next));
        } catch {
          /* storage unavailable */
        }
        return next;
      });
    };

    return [items, update, ready] as const;
  }

  /* ---------- Small UI pieces ---------- */

  function SectionHeading({
    eyebrow,
    title,
    text,
  }: {
    eyebrow: string;
    title: string;
    text: string;
  }) {
    return (
      <div className="mx-auto mb-10 max-w-[620px] text-center">
        <div className="mb-3 text-[11px] font-extrabold uppercase tracking-[2px] text-[#426b4c]">
          {eyebrow}
        </div>
        <h2 className={`${serif} mb-3 text-[clamp(30px,4vw,43px)] font-semibold leading-tight`}>
          {title}
        </h2>
        <p className="leading-[1.8] text-[#788579]">{text}</p>
      </div>
    );
  }

  function Field({
    label,
    htmlFor,
    children,
  }: {
    label: string;
    htmlFor: string;
    children: ReactNode;
  }) {
    return (
      <div className="mb-4">
        <label htmlFor={htmlFor} className="mb-2 block text-xs font-bold text-[#526454]">
          {label}
        </label>
        {children}
      </div>
    );
  }

  function EmptyState({ title, text }: { title: string; text: string }) {
    return (
      <div className="px-4 py-10 text-center text-[13px] leading-[1.8] text-[#788579]">
        <span className="mb-3 block text-[37px]">🍽️</span>
        <strong>{title}</strong>
        <p>{text}</p>
      </div>
    );
  }

  const recordCls =
    "rounded-[17px] border border-white/80 bg-white/[0.32] p-4 transition hover:bg-white/55";

  /* ============================================================
    PAGE
  ============================================================ */

  export default function Home() {
    const [donations, setDonations, donationsReady] = useStored<Donation>("NourishNet_donations");
    const [requests, setRequests] = useStored<FoodRequest>("NourishNet_requests");
    const [volunteers, setVolunteers] = useStored<Volunteer>("NourishNet_volunteers");

    const [tab, setTab] = useState<Tab>("donate");
    const [filter, setFilter] = useState("All");
    const [search, setSearch] = useState("");
    const [active, setActive] = useState<string>("home");
    const [toast, setToast] = useState("");
    const [toastOn, setToastOn] = useState(false);
    const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

    /* smooth scrolling */
    useEffect(() => {
      document.documentElement.style.scrollBehavior = "smooth";
      return () => {
        document.documentElement.style.scrollBehavior = "";
      };
    }, []);

    /* scroll-spy for sidebar */
    useEffect(() => {
      const observer = new IntersectionObserver(
        (entries) => {
          entries.forEach((e) => {
            if (e.isIntersecting) setActive(e.target.id);
          });
        },
        { rootMargin: "-40% 0px -50% 0px" }
      );
      SECTION_IDS.forEach((id) => {
        const el = document.getElementById(id);
        if (el) observer.observe(el);
      });
      return () => observer.disconnect();
    }, []);

    function showToast(message: string) {
      setToast(message);
      setToastOn(true);
      if (toastTimer.current) clearTimeout(toastTimer.current);
      toastTimer.current = setTimeout(() => setToastOn(false), 3000);
    }

    function goTo(nextTab: Tab) {
      setTab(nextTab);
      setSearch("");
      setFilter("All");
      document.getElementById("join")?.scrollIntoView({ behavior: "smooth", block: "start" });
    }

    function scrollToFeed() {
      if (typeof window !== "undefined" && window.innerWidth < 1024) {
        document.getElementById("feed")?.scrollIntoView({ behavior: "smooth", block: "start" });
      }
    }

    /* ---------- Derived stats ---------- */

    const stats = useMemo(() => {
      const meals = donations.reduce((s, d) => s + Number(d.quantity || 0), 0);
      const locations = new Set(donations.map((d) => (d.location || "").trim().toLowerCase()));
      const categories = new Set(donations.map((d) => d.category));
      return {
        donations: donations.length,
        meals,
        locations: locations.size,
        categories: categories.size,
        requests: requests.length,
        volunteers: volunteers.length,
      };
    }, [donations, requests, volunteers]);

    const q = search.trim().toLowerCase();

    const donateFeed = donations.filter((d) => {
      const okFilter = filter === "All" || d.category === filter;
      const okSearch = [d.food, d.location, d.category].some((v) =>
        String(v || "").toLowerCase().includes(q)
      );
      return okFilter && okSearch;
    });

    const availableFood = donations.filter(
      (d) =>
        d.status !== "Claimed" &&
        [d.food, d.location, d.category].some((v) => String(v || "").toLowerCase().includes(q))
    );

    /* ---------- Submit handlers ---------- */

    function submitDonation(e: FormEvent<HTMLFormElement>) {
      e.preventDefault();
      const form = e.currentTarget;
      if (!form.reportValidity()) return;
      const data = new FormData(form);

      const food = String(data.get("food") || "").trim();
      const quantity = Number(data.get("quantity"));
      const category = String(data.get("category") || "");
      const location = String(data.get("location") || "").trim();
      const contact = String(data.get("contact") || "").trim();
      const deadline = String(data.get("deadline") || "");

      if (!food || !location || !contact || !category)
        return showToast("Please fill in all required fields.");
      if (!Number.isInteger(quantity) || quantity < 1 || quantity > 100000)
        return showToast("Please enter a valid quantity.");
      if (!validPhone(contact)) return showToast("Please enter a valid contact number.");
      if (!isFuture(deadline)) return showToast("Please select a future pickup deadline.");

      setDonations((prev) => [
        {
          id: uid(),
          food,
          quantity,
          category,
          location,
          contact,
          deadline,
          description: String(data.get("description") || "").trim(),
          createdAt: new Date().toISOString(),
          status: "Available",
        },
        ...prev,
      ]);

      form.reset();
      setFilter("All");
      setSearch("");
      showToast("🎉 Donation successfully submitted!");
      scrollToFeed();
    }

    function submitRequest(e: FormEvent<HTMLFormElement>) {
      e.preventDefault();
      const form = e.currentTarget;
      if (!form.reportValidity()) return;
      const data = new FormData(form);

      const name = String(data.get("name") || "").trim();
      const kind = String(data.get("kind") || "");
      const people = Number(data.get("people"));
      const need = String(data.get("need") || "Any");
      const location = String(data.get("location") || "").trim();
      const contact = String(data.get("contact") || "").trim();
      const neededBy = String(data.get("neededBy") || "");

      if (!name || !kind || !location || !contact)
        return showToast("Please fill in all required fields.");
      if (!Number.isInteger(people) || people < 1 || people > 100000)
        return showToast("Please enter how many people need food.");
      if (!validPhone(contact)) return showToast("Please enter a valid contact number.");
      if (!isFuture(neededBy)) return showToast("Please select a future date and time.");

      setRequests((prev) => [
        {
          id: uid(),
          name,
          kind,
          people,
          need,
          location,
          contact,
          neededBy,
          notes: String(data.get("notes") || "").trim(),
          createdAt: new Date().toISOString(),
        },
        ...prev,
      ]);

      form.reset();
      showToast("🤝 Request submitted! Donors can now see it.");
      scrollToFeed();
    }

    function submitVolunteer(e: FormEvent<HTMLFormElement>) {
      e.preventDefault();
      const form = e.currentTarget;
      if (!form.reportValidity()) return;
      const data = new FormData(form);

      const name = String(data.get("name") || "").trim();
      const contact = String(data.get("contact") || "").trim();
      const area = String(data.get("area") || "").trim();
      const role = String(data.get("role") || "");
      const availability = String(data.get("availability") || "");

      if (!name || !contact || !area || !role || !availability)
        return showToast("Please fill in all required fields.");
      if (!validPhone(contact)) return showToast("Please enter a valid contact number.");

      setVolunteers((prev) => [
        {
          id: uid(),
          name,
          contact,
          area,
          role,
          availability,
          vehicle: data.get("vehicle") === "on",
          message: String(data.get("message") || "").trim(),
          createdAt: new Date().toISOString(),
        },
        ...prev,
      ]);

      form.reset();
      showToast("💚 Welcome to the team, thank you for volunteering!");
      scrollToFeed();
    }

    /* ---------- Actions ---------- */

    function deleteDonation(id: string) {
      if (!confirm("Are you sure you want to delete this donation?")) return;
      setDonations((prev) => prev.filter((d) => d.id !== id));
      showToast("Donation removed.");
    }

    function claimDonation(id: string) {
      setDonations((prev) => prev.map((d) => (d.id === id ? { ...d, status: "Claimed" } : d)));
      showToast("✅ Food claimed! Please contact the donor to arrange pickup.");
    }

    function deleteRequest(id: string) {
      if (!confirm("Are you sure you want to delete this request?")) return;
      setRequests((prev) => prev.filter((r) => r.id !== id));
      showToast("Request removed.");
    }

    function deleteVolunteer(id: string) {
      if (!confirm("Remove this volunteer sign-up?")) return;
      setVolunteers((prev) => prev.filter((v) => v.id !== id));
      showToast("Volunteer removed.");
    }

    /* ---------- Static content ---------- */

    const sidebarItems = [
      { id: "home", icon: "⌂", title: "Home" },
      { id: "roles", icon: "🧭", title: "Ways to help" },
      { id: "impact", icon: "🌱", title: "Impact" },
      { id: "how", icon: "📋", title: "How it works" },
      { id: "join", icon: "🥗", title: "Join NourishNet" },
    ];

    const roles: {
      tab: Tab;
      icon: string;
      title: string;
      text: string;
      cta: string;
      bar: string;
      btn: string;
    }[] = [
      {
        tab: "donate",
        icon: "🥗",
        title: "Donate Food",
        text: "Restaurants, hostels, events and individuals can share surplus food before it goes to waste.",
        cta: "Donate food +",
        bar: "bg-[#426b4c]",
        btn: primaryBtn,
      },
      {
        tab: "receive",
        icon: "🤲",
        title: "Receive Donations",
        text: "NGOs, shelters, community kitchens and families in need can request food or claim what's available nearby.",
        cta: "Receive donations →",
        bar: "bg-[#d58a52]",
        btn: orangeBtn,
      },
      {
        tab: "volunteer",
        icon: "🙌",
        title: "Volunteer for the Change",
        text: "Give a little time to pick up, sort and deliver food, or help spread the word in your area.",
        cta: "Volunteer now →",
        bar: "bg-[#284b34]",
        btn: glassBtn,
      },
    ];

    const tabs: { id: Tab; icon: string; label: string }[] = [
      { id: "donate", icon: "🥗", label: "Donate Food" },
      { id: "receive", icon: "🤲", label: "Receive Donations" },
      { id: "volunteer", icon: "🙌", label: "Volunteer" },
    ];

    const impactCards = [
      { icon: "🍱", value: stats.donations, label: "Donations submitted" },
      { icon: "🍽️", value: stats.meals.toLocaleString("en-IN"), label: "Estimated meal portions" },
      { icon: "📍", value: stats.locations, label: "Unique donor locations" },
      { icon: "💚", value: stats.categories, label: "Food categories shared" },
      { icon: "🤲", value: stats.requests, label: "Requests received" },
      { icon: "🙌", value: stats.volunteers, label: "Volunteers joined" },
    ];

    const filters = [
      { value: "All", label: "All" },
      { value: "Cooked meals", label: "Meals" },
      { value: "Fruits & vegetables", label: "Produce" },
      { value: "Bakery", label: "Bakery" },
      { value: "Other", label: "Other" },
    ];

    const categories = [
      "Cooked meals",
      "Fruits & vegetables",
      "Bakery",
      "Packaged food",
      "Dairy products",
      "Other",
    ];

    const feedTitle =
      tab === "donate" ? "Recent donations" : tab === "receive" ? "Available food" : "Our volunteers";
    const feedSubtitle =
      tab === "donate"
        ? "Explore the community food feed."
        : tab === "receive"
        ? "Claim surplus food shared near you."
        : "The people making NourishNet move.";

    /* ============================================================
      RENDER
    ============================================================ */

    return (
      <div
        className={`relative min-h-screen overflow-x-hidden font-[family-name:var(--font-dm)] text-[#26382b] md:pl-[78px]`}
        style={{
          background:
            "radial-gradient(circle at 10% 10%, #e7efdf 0, transparent 30%), radial-gradient(circle at 90% 35%, #f4eadb 0, transparent 28%), #f8f9f4",
        }}
      >
        {/* ---------- FLOATING SIDEBAR ---------- */}
        <aside
          className={`${glass} fixed bottom-2.5 left-1/2 z-[1000] flex -translate-x-1/2 flex-row items-center gap-2 rounded-3xl px-3 py-2 md:bottom-auto md:left-[17px] md:top-1/2 md:w-[72px] md:-translate-y-1/2 md:translate-x-0 md:flex-col md:gap-4 md:px-[9px] md:py-3.5`}
        >
          <a href="#home" title="NourishNet" className="text-[23px] md:mb-1.5 md:text-3xl">
            🍽️
          </a>
          {sidebarItems.map((item) => (
            <a
              key={item.id}
              href={`#${item.id}`}
              title={item.title}
              className={`grid h-[38px] w-[38px] place-items-center rounded-[15px] text-[17px] text-[#284b34] transition hover:-translate-y-0.5 hover:bg-[#649166]/20 md:h-[45px] md:w-[45px] md:text-xl ${
                active === item.id ? "bg-[#649166]/20" : ""
              }`}
            >
              {item.icon}
            </a>
          ))}
        </aside>

        <main>
          {/* ---------- HERO ---------- */}
          <section
            id="home"
            className="mx-auto grid w-[90%] max-w-[1120px] scroll-mt-24 grid-cols-1 items-center gap-8 py-14 md:grid-cols-[1.05fr_0.95fr] md:gap-11 md:py-[55px] lg:min-h-[590px]"
          >
            <div>
              <div className="mb-5 inline-flex items-center gap-2 rounded-full bg-[#dcebd6]/65 px-4 py-2 text-xs font-bold text-[#426b4c]">
                🌱 A little food can change a life
              </div>

              <h1
                className={`${serif} mb-5 text-[clamp(43px,5.6vw,68px)] font-semibold leading-[1.1] tracking-[-1.5px]`}
              >
                Good food.
                <br />
                Better <span className="text-[#426b4c]">tomorrow.</span>
              </h1>

              <p className="mb-7 max-w-[490px] text-[15px] leading-[1.9] text-[#788579]">
                Every day, perfectly good food goes to waste while people nearby need a meal.
                NourishNet connects surplus food with people who need it. Let&apos;s make every meal
                count.
              </p>

              <div className="flex flex-wrap gap-3">
                <button onClick={() => goTo("donate")} className={primaryBtn}>
                  Donate food <span>→</span>
                </button>
                <button onClick={() => goTo("receive")} className={orangeBtn}>
                  Receive donations
                </button>
                <button onClick={() => goTo("volunteer")} className={glassBtn}>
                  Volunteer for the change
                </button>
              </div>
            </div>

            <div
              className="relative min-h-[340px] rounded-[30px] shadow-[0_22px_55px_rgba(44,70,45,0.13)] sm:min-h-[430px]"
              style={{
                backgroundImage:
                  "linear-gradient(180deg, rgba(30,50,32,0.02), rgba(30,50,32,0.25)), url('https://images.unsplash.com/photo-1547592180-85f173990554?auto=format&fit=crop&w=1100&q=85')",
                backgroundSize: "cover",
                backgroundPosition: "center",
              }}
            >
              <div
                className={`${glass} absolute bottom-6 left-3 w-[220px] rounded-[19px] p-[19px] sm:-left-6`}
              >
                <div className="mb-2 text-[23px]">🥘</div>
                <strong className="text-2xl text-[#284b34]">{stats.donations}+</strong>
                <p className="mt-1 text-xs text-[#58695c]">Food donations recorded on NourishNet</p>
              </div>
            </div>
          </section>

          {/* ---------- THREE WAYS TO JOIN ---------- */}
          <section id="roles" className="mx-auto w-[90%] max-w-[1120px] scroll-mt-24 py-16 md:py-[90px]">
            <SectionHeading
              eyebrow="Choose your role"
              title="Three ways to join the Chain."
              text="Whether you have food to share, need a meal, or simply have time to give, there's a place for you here."
            />

            <div className="grid grid-cols-1 gap-5 md:grid-cols-3">
              {roles.map((r) => (
                <div
                  key={r.tab}
                  className={`${glass} relative flex flex-col overflow-hidden rounded-[22px] p-[30px] transition hover:-translate-y-1.5`}
                >
                  <div className={`absolute inset-x-0 top-0 h-1 ${r.bar}`} />
                  <div className="mb-4 text-[34px]">{r.icon}</div>
                  <h3 className={`${serif} mb-3 text-[22px] font-semibold`}>{r.title}</h3>
                  <p className="mb-6 flex-1 text-[13px] leading-[1.8] text-[#788579]">{r.text}</p>
                  <button onClick={() => goTo(r.tab)} className={r.btn}>
                    {r.cta}
                  </button>
                </div>
              ))}
            </div>
          </section>

          {/* ---------- IMPACT ---------- */}
          <section id="impact" className="mx-auto w-[90%] max-w-[1120px] scroll-mt-24 py-16 md:py-[90px]">
            <SectionHeading
              eyebrow="Small actions, big impact"
              title="Every contribution matters."
              text="Track the difference made by our growing community of donors, receivers and volunteers."
            />

            <div className="grid grid-cols-2 gap-4 md:grid-cols-3 lg:grid-cols-6">
              {impactCards.map((c) => (
                <div
                  key={c.label}
                  className={`${glass} rounded-[20px] px-4 py-6 text-center transition hover:-translate-y-1`}
                >
                  <div className="mb-3 text-[27px]">{c.icon}</div>
                  <h3 className="font-[family-name:var(--font-dm)] text-[29px] font-bold text-[#426b4c]">
                    {c.value}
                  </h3>
                  <p className="mt-1 text-xs text-[#788579]">{c.label}</p>
                </div>
              ))}
            </div>
          </section>

          {/* ---------- HOW IT WORKS ---------- */}
          <section id="how" className="mx-auto w-[90%] max-w-[1120px] scroll-mt-24 py-16 md:py-[90px]">
            <SectionHeading
              eyebrow="Simple process"
              title="How NourishNet works."
              text="Three simple steps to turn surplus food into someone's next meal."
            />

            <div className="grid grid-cols-1 gap-5 md:grid-cols-3">
              {[
                {
                  n: "01",
                  icon: "🥗",
                  title: "Share your food",
                  text: "Restaurants, hostels, events and individuals can submit details about their surplus food.",
                },
                {
                  n: "02",
                  icon: "🤝",
                  title: "Find a connection",
                  text: "NourishNet organizes donation information so NGOs, shelters and families can discover or request available food.",
                },
                {
                  n: "03",
                  icon: "🚚",
                  title: "Deliver with care",
                  text: "Volunteers coordinate pickup and delivery so surplus food reaches the people who need it.",
                },
              ].map((s) => (
                <div
                  key={s.n}
                  className={`${glass} rounded-[22px] p-[30px] transition hover:-translate-y-1.5`}
                >
                  <div className="mb-5 grid h-[43px] w-[43px] place-items-center rounded-[14px] bg-[#e8f0e6] font-extrabold text-[#426b4c]">
                    {s.n}
                  </div>
                  <div className="mb-4 text-[30px]">{s.icon}</div>
                  <h3 className={`${serif} mb-3 text-[22px] font-semibold`}>{s.title}</h3>
                  <p className="text-[13px] leading-[1.8] text-[#788579]">{s.text}</p>
                </div>
              ))}
            </div>
          </section>

          {/* ---------- JOIN: FORMS + FEEDS ---------- */}
          <section id="join" className="mx-auto w-[90%] max-w-[1120px] scroll-mt-24 py-16 md:py-[90px]">
            <SectionHeading
              eyebrow="Be part of the Chain"
              title="Share food. Receive help. Volunteer."
              text="Pick how you want to take part and add your contribution to the NourishNet community."
            />

            {/* Tabs */}
            <div
              role="tablist"
              aria-label="Choose how to take part"
              className={`${glass} mx-auto mb-8 flex w-full max-w-[560px] flex-col gap-1.5 rounded-[20px] p-1.5 sm:flex-row`}
            >
              {tabs.map((t) => (
                <button
                  key={t.id}
                  role="tab"
                  aria-selected={tab === t.id}
                  onClick={() => {
                    setTab(t.id);
                    setSearch("");
                    setFilter("All");
                  }}
                  className={`flex flex-1 items-center justify-center gap-2 rounded-[15px] px-4 py-3 text-[13px] font-bold transition ${
                    tab === t.id
                      ? t.id === "receive"
                        ? "bg-[#d58a52] text-white shadow-md"
                        : "bg-[#426b4c] text-white shadow-md"
                      : "text-[#426b4c] hover:bg-white/60"
                  }`}
                >
                  <span>{t.icon}</span>
                  {t.label}
                </button>
              ))}
            </div>

            <div className="grid grid-cols-1 items-start gap-7 lg:grid-cols-[0.9fr_1.1fr]">
              {/* ---------- FORM CARD ---------- */}
              <div className={`${glass} rounded-3xl p-5 sm:p-[30px]`}>
                {/* DONATE */}
                {tab === "donate" && (
                  <>
                    <h3 className={`${serif} mb-2 text-[25px] font-semibold`}>🥗 Donate surplus food</h3>
                    <p className="mb-6 text-[13px] leading-[1.6] text-[#788579]">
                      Fill in the details below to record your food donation.
                    </p>

                    <form onSubmit={submitDonation} noValidate={false}>
                      <Field label="Food name *" htmlFor="food">
                        <input
                          className={inputCls}
                          type="text"
                          id="food"
                          name="food"
                          placeholder="e.g. Vegetable rice, chapati..."
                          maxLength={80}
                          required
                        />
                      </Field>

                      <div className="grid grid-cols-1 gap-x-3 sm:grid-cols-2">
                        <Field label="Quantity / portions *" htmlFor="quantity">
                          <input
                            className={inputCls}
                            type="number"
                            id="quantity"
                            name="quantity"
                            min={1}
                            max={100000}
                            placeholder="e.g. 30"
                            required
                          />
                        </Field>
                        <Field label="Food category *" htmlFor="category">
                          <select className={inputCls} id="category" name="category" required defaultValue="">
                            <option value="">Select category</option>
                            {categories.map((c) => (
                              <option key={c}>{c}</option>
                            ))}
                          </select>
                        </Field>
                      </div>

                      <Field label="Pickup location *" htmlFor="location">
                        <input
                          className={inputCls}
                          type="text"
                          id="location"
                          name="location"
                          placeholder="Enter area, city or address"
                          maxLength={150}
                          required
                        />
                      </Field>

                      <Field label="Contact number *" htmlFor="contact">
                        <input
                          className={inputCls}
                          type="tel"
                          id="contact"
                          name="contact"
                          placeholder="Enter your contact number"
                          maxLength={20}
                          required
                        />
                      </Field>

                      <Field label="Preferred pickup deadline *" htmlFor="deadline">
                        <input className={inputCls} type="datetime-local" id="deadline" name="deadline" required />
                      </Field>

                      <Field label="Additional information" htmlFor="description">
                        <textarea
                          className={`${inputCls} min-h-[75px] resize-y`}
                          id="description"
                          name="description"
                          placeholder="Preparation time, packaging, dietary information, etc."
                          maxLength={500}
                        />
                      </Field>

                      <button type="submit" className={`${primaryBtn} mt-1.5 w-full`}>
                        Submit donation →
                      </button>
                    </form>
                  </>
                )}

                {/* RECEIVE */}
                {tab === "receive" && (
                  <>
                    <h3 className={`${serif} mb-2 text-[25px] font-semibold`}>🤲 Request food</h3>
                    <p className="mb-6 text-[13px] leading-[1.6] text-[#788579]">
                      Can&apos;t find what you need? Tell donors and volunteers what your community requires.
                    </p>

                    <form onSubmit={submitRequest}>
                      <Field label="Organisation / your name *" htmlFor="r-name">
                        <input
                          className={inputCls}
                          type="text"
                          id="r-name"
                          name="name"
                          placeholder="e.g. Hope Shelter, Sharma family"
                          maxLength={80}
                          required
                        />
                      </Field>

                      <div className="grid grid-cols-1 gap-x-3 sm:grid-cols-2">
                        <Field label="Who are you? *" htmlFor="r-kind">
                          <select className={inputCls} id="r-kind" name="kind" required defaultValue="">
                            <option value="">Select type</option>
                            <option>NGO</option>
                            <option>Shelter / orphanage</option>
                            <option>Community kitchen</option>
                            <option>Individual / family</option>
                            <option>Other</option>
                          </select>
                        </Field>
                        <Field label="People to feed *" htmlFor="r-people">
                          <input
                            className={inputCls}
                            type="number"
                            id="r-people"
                            name="people"
                            min={1}
                            max={100000}
                            placeholder="e.g. 40"
                            required
                          />
                        </Field>
                      </div>

                      <Field label="Food needed" htmlFor="r-need">
                        <select className={inputCls} id="r-need" name="need" defaultValue="Any">
                          <option>Any</option>
                          {categories.map((c) => (
                            <option key={c}>{c}</option>
                          ))}
                        </select>
                      </Field>

                      <Field label="Delivery location *" htmlFor="r-location">
                        <input
                          className={inputCls}
                          type="text"
                          id="r-location"
                          name="location"
                          placeholder="Enter area, city or address"
                          maxLength={150}
                          required
                        />
                      </Field>

                      <Field label="Contact number *" htmlFor="r-contact">
                        <input
                          className={inputCls}
                          type="tel"
                          id="r-contact"
                          name="contact"
                          placeholder="Enter your contact number"
                          maxLength={20}
                          required
                        />
                      </Field>

                      <Field label="Needed by *" htmlFor="r-needed">
                        <input className={inputCls} type="datetime-local" id="r-needed" name="neededBy" required />
                      </Field>

                      <Field label="Additional information" htmlFor="r-notes">
                        <textarea
                          className={`${inputCls} min-h-[75px] resize-y`}
                          id="r-notes"
                          name="notes"
                          placeholder="Dietary needs, storage facilities, access instructions, etc."
                          maxLength={500}
                        />
                      </Field>

                      <button type="submit" className={`${orangeBtn} mt-1.5 w-full`}>
                        Submit request →
                      </button>
                    </form>
                  </>
                )}

                {/* VOLUNTEER */}
                {tab === "volunteer" && (
                  <>
                    <h3 className={`${serif} mb-2 text-[25px] font-semibold`}>🙌 Volunteer for the change</h3>
                    <p className="mb-6 text-[13px] leading-[1.6] text-[#788579]">
                      Give a few hours and help move food from where it&apos;s surplus to where it&apos;s needed.
                    </p>

                    <form onSubmit={submitVolunteer}>
                      <Field label="Full name *" htmlFor="v-name">
                        <input
                          className={inputCls}
                          type="text"
                          id="v-name"
                          name="name"
                          placeholder="Enter your name"
                          maxLength={80}
                          required
                        />
                      </Field>

                      <div className="grid grid-cols-1 gap-x-3 sm:grid-cols-2">
                        <Field label="Contact number *" htmlFor="v-contact">
                          <input
                            className={inputCls}
                            type="tel"
                            id="v-contact"
                            name="contact"
                            placeholder="Enter your contact number"
                            maxLength={20}
                            required
                          />
                        </Field>
                        <Field label="Area / city *" htmlFor="v-area">
                          <input
                            className={inputCls}
                            type="text"
                            id="v-area"
                            name="area"
                            placeholder="Where can you help?"
                            maxLength={100}
                            required
                          />
                        </Field>
                      </div>

                      <div className="grid grid-cols-1 gap-x-3 sm:grid-cols-2">
                        <Field label="How would you like to help? *" htmlFor="v-role">
                          <select className={inputCls} id="v-role" name="role" required defaultValue="">
                            <option value="">Select role</option>
                            <option>Pickup & delivery</option>
                            <option>Food sorting & packing</option>
                            <option>Event coordination</option>
                            <option>Spreading awareness</option>
                          </select>
                        </Field>
                        <Field label="Availability *" htmlFor="v-availability">
                          <select
                            className={inputCls}
                            id="v-availability"
                            name="availability"
                            required
                            defaultValue=""
                          >
                            <option value="">Select availability</option>
                            <option>Weekday mornings</option>
                            <option>Weekday evenings</option>
                            <option>Weekends</option>
                            <option>Flexible / anytime</option>
                          </select>
                        </Field>
                      </div>

                      <label className="mb-4 flex cursor-pointer items-center gap-2.5 text-[13px] font-semibold text-[#526454]">
                        <input
                          type="checkbox"
                          name="vehicle"
                          className="h-4 w-4 accent-[#426b4c]"
                        />
                        I have a vehicle for pickups &amp; deliveries 🛵
                      </label>

                      <Field label="Anything you'd like to add?" htmlFor="v-message">
                        <textarea
                          className={`${inputCls} min-h-[75px] resize-y`}
                          id="v-message"
                          name="message"
                          placeholder="Skills, experience, languages spoken, etc."
                          maxLength={500}
                        />
                      </Field>

                      <button type="submit" className={`${primaryBtn} mt-1.5 w-full`}>
                        Sign me up →
                      </button>
                    </form>
                  </>
                )}

                <p className="mt-3.5 text-center text-[10px] text-[#89958a]">
                  Demo mode: your submission is saved in this browser.
                </p>
              </div>

              {/* ---------- FEED CARD ---------- */}
              <div id="feed" className={`${glass} scroll-mt-28 rounded-3xl p-5 sm:p-[30px]`}>
                <div className="mb-[18px] flex flex-wrap items-center justify-between gap-2.5">
                  <div>
                    <h3 className={`${serif} text-[25px] font-semibold`}>{feedTitle}</h3>
                    <p className="mt-1.5 text-[13px] leading-[1.6] text-[#788579]">{feedSubtitle}</p>
                  </div>
                  <span className={statusChip}>LIVE LOCAL FEED</span>
                </div>

                {tab !== "volunteer" && (
                  <input
                    type="search"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="🔍 Search food or location..."
                    className={`${inputCls} mb-3.5`}
                  />
                )}

                {tab === "donate" && (
                  <div className="mb-[18px] flex flex-wrap gap-2">
                    {filters.map((f) => (
                      <button
                        key={f.value}
                        onClick={() => setFilter(f.value)}
                        className={`rounded-full border border-[#5b785d]/20 px-3.5 py-2 text-[11px] font-bold transition ${
                          filter === f.value
                            ? "bg-[#426b4c] text-white"
                            : "bg-white/30 text-[#426b4c] hover:bg-white/60"
                        }`}
                      >
                        {f.label}
                      </button>
                    ))}
                  </div>
                )}

                {/* DONATE FEED */}
                {tab === "donate" && (
                  <div className="flex max-h-[560px] flex-col gap-3.5 overflow-y-auto pr-1">
                    {!donationsReady || donateFeed.length === 0 ? (
                      <EmptyState
                        title="No donations found."
                        text="Try another filter or submit the first donation!"
                      />
                    ) : (
                      donateFeed.map((d) => (
                        <article key={d.id} className={recordCls}>
                          <div className="flex items-start justify-between gap-2.5">
                            <h4 className="text-[15px] font-semibold text-[#284b34]">🥗 {d.food}</h4>
                            <span
                              className={`${statusChip} ${
                                d.status === "Claimed" ? "!bg-[#f4eadb] !text-[#b06a2f]" : ""
                              }`}
                            >
                              {d.status === "Claimed" ? "Claimed" : "Available"}
                            </span>
                          </div>

                          <div className="mt-3.5 grid grid-cols-1 gap-1.5 text-[11px] text-[#788579] sm:grid-cols-2">
                            <span>📦 {d.quantity} portions</span>
                            <span>🏷️ {d.category}</span>
                            <span>📍 {d.location}</span>
                            <span>📞 {d.contact}</span>
                            <span>⏰ Pickup: {formatDate(d.deadline)}</span>
                          </div>

                          {d.description && (
                            <p className="mt-3 text-[11px] leading-[1.6] text-[#788579]">{d.description}</p>
                          )}

                          <div className="mt-3.5 flex items-center justify-between border-t border-[#506e50]/10 pt-3">
                            <small className="text-[10px] text-[#788579]">Added {formatDate(d.createdAt)}</small>
                            <button className={deleteBtn} onClick={() => deleteDonation(d.id)}>
                              Delete
                            </button>
                          </div>
                        </article>
                      ))
                    )}
                  </div>
                )}

                {/* RECEIVE FEED */}
                {tab === "receive" && (
                  <div className="flex max-h-[640px] flex-col gap-3.5 overflow-y-auto pr-1">
                    {!donationsReady || availableFood.length === 0 ? (
                      <EmptyState
                        title="No food available right now."
                        text="Post a request on the left and donors will see it."
                      />
                    ) : (
                      availableFood.map((d) => (
                        <article key={d.id} className={recordCls}>
                          <div className="flex items-start justify-between gap-2.5">
                            <h4 className="text-[15px] font-semibold text-[#284b34]">🥗 {d.food}</h4>
                            <span className={statusChip}>Available</span>
                          </div>

                          <div className="mt-3.5 grid grid-cols-1 gap-1.5 text-[11px] text-[#788579] sm:grid-cols-2">
                            <span>📦 {d.quantity} portions</span>
                            <span>🏷️ {d.category}</span>
                            <span>📍 {d.location}</span>
                            <span>📞 {d.contact}</span>
                            <span>⏰ Pick up by: {formatDate(d.deadline)}</span>
                          </div>

                          {d.description && (
                            <p className="mt-3 text-[11px] leading-[1.6] text-[#788579]">{d.description}</p>
                          )}

                          <div className="mt-3.5 flex items-center justify-between border-t border-[#506e50]/10 pt-3">
                            <small className="text-[10px] text-[#788579]">Added {formatDate(d.createdAt)}</small>
                            <button
                              onClick={() => claimDonation(d.id)}
                              className="rounded-[9px] bg-[#d58a52] px-3.5 py-1.5 text-[11px] font-bold text-white transition hover:bg-[#bf7539]"
                            >
                              Claim this food
                            </button>
                          </div>
                        </article>
                      ))
                    )}

                    {/* Recent requests */}
                    <div className="mt-3">
                      <h4 className={`${serif} mb-3 text-lg font-semibold`}>Recent requests</h4>
                      {requests.length === 0 ? (
                        <p className="text-[12px] leading-[1.7] text-[#788579]">
                          No requests yet. Be the first to ask for help.
                        </p>
                      ) : (
                        <div className="flex flex-col gap-3">
                          {requests.map((r) => (
                            <article key={r.id} className={recordCls}>
                              <div className="flex items-start justify-between gap-2.5">
                                <h4 className="text-[15px] font-semibold text-[#284b34]">🤲 {r.name}</h4>
                                <span className="whitespace-nowrap rounded-full bg-[#f4eadb] px-2.5 py-1 text-[10px] font-bold text-[#b06a2f]">
                                  {r.kind}
                                </span>
                              </div>

                              <div className="mt-3.5 grid grid-cols-1 gap-1.5 text-[11px] text-[#788579] sm:grid-cols-2">
                                <span>👥 {r.people} people</span>
                                <span>🏷️ {r.need}</span>
                                <span>📍 {r.location}</span>
                                <span>📞 {r.contact}</span>
                                <span>⏰ Needed by: {formatDate(r.neededBy)}</span>
                              </div>

                              {r.notes && (
                                <p className="mt-3 text-[11px] leading-[1.6] text-[#788579]">{r.notes}</p>
                              )}

                              <div className="mt-3.5 flex items-center justify-between border-t border-[#506e50]/10 pt-3">
                                <small className="text-[10px] text-[#788579]">
                                  Added {formatDate(r.createdAt)}
                                </small>
                                <button className={deleteBtn} onClick={() => deleteRequest(r.id)}>
                                  Delete
                                </button>
                              </div>
                            </article>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                )}

                {/* VOLUNTEER FEED */}
                {tab === "volunteer" && (
                  <>
                    <div className="mb-[18px] grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                      {[
                        ["🚚", "Pickup & delivery"],
                        ["📦", "Sorting & packing"],
                        ["📅", "Event coordination"],
                        ["📣", "Spreading awareness"],
                      ].map(([icon, label]) => (
                        <div
                          key={label}
                          className="flex items-center gap-2.5 rounded-[14px] bg-[#e8f0e6]/70 px-3.5 py-3 text-[12px] font-bold text-[#426b4c]"
                        >
                          <span className="text-lg">{icon}</span>
                          {label}
                        </div>
                      ))}
                    </div>

                    <div className="flex max-h-[520px] flex-col gap-3.5 overflow-y-auto pr-1">
                      {volunteers.length === 0 ? (
                        <EmptyState
                          title="No volunteers yet."
                          text="Be the first to sign up and start the movement!"
                        />
                      ) : (
                        volunteers.map((v) => (
                          <article key={v.id} className={recordCls}>
                            <div className="flex items-start justify-between gap-2.5">
                              <h4 className="text-[15px] font-semibold text-[#284b34]">🙌 {v.name}</h4>
                              <span className={statusChip}>{v.role}</span>
                            </div>

                            <div className="mt-3.5 grid grid-cols-1 gap-1.5 text-[11px] text-[#788579] sm:grid-cols-2">
                              <span>📍 {v.area}</span>
                              <span>📞 {v.contact}</span>
                              <span>🕒 {v.availability}</span>
                              <span>{v.vehicle ? "🛵 Has a vehicle" : "🚶 No vehicle"}</span>
                            </div>

                            {v.message && (
                              <p className="mt-3 text-[11px] leading-[1.6] text-[#788579]">{v.message}</p>
                            )}

                            <div className="mt-3.5 flex items-center justify-between border-t border-[#506e50]/10 pt-3">
                              <small className="text-[10px] text-[#788579]">
                                Joined {formatDate(v.createdAt)}
                              </small>
                              <button className={deleteBtn} onClick={() => deleteVolunteer(v.id)}>
                                Remove
                              </button>
                            </div>
                          </article>
                        ))
                      )}
                    </div>
                  </>
                )}
              </div>
            </div>
          </section>

          {/* ---------- MISSION ---------- */}
          <section className="mx-auto w-[90%] max-w-[1120px] pb-16 pt-5 md:pb-[90px]">
            <div className="rounded-[30px] bg-[#e1ebdc]/45 px-6 py-16 text-center sm:px-8">
              <div className="mb-3 text-[11px] font-extrabold uppercase tracking-[2px] text-[#426b4c]">
                Our purpose
              </div>
              <h2 className={`${serif} mb-4 text-[clamp(30px,4vw,42px)] font-semibold leading-tight`}>
                Food belongs on plates,
                <br />
                not in landfills.
              </h2>
              <p className="mx-auto mb-7 max-w-[650px] text-sm leading-[1.9] text-[#788579]">
                NourishNet aims to create a connected community where food donors, NGOs and volunteers
                can work together. By making food redistribution easier, we can reduce avoidable
                waste and help more people access meals.
              </p>
              <div className="flex flex-wrap justify-center gap-3">
                <button onClick={() => goTo("donate")} className={primaryBtn}>
                  Start sharing food →
                </button>
                <button onClick={() => goTo("volunteer")} className={glassBtn}>
                  Volunteer with us
                </button>
              </div>
            </div>
          </section>
        </main>

        {/* ---------- FOOTER ---------- */}
        <footer className="mt-10 border-t border-[#506e50]/10 py-9 pb-24 md:pb-9">
          <div className="mx-auto flex w-[90%] max-w-[1120px] flex-wrap items-center justify-between gap-5">
            <a href="#home" className="text-[21px] font-extrabold text-[#284b34]">
              Nourish<span className="text-[#d58a52]">Net.</span>
            </a>
            <p className="text-xs text-[#788579]">Made with 💚 for a world with less food waste.</p>
            <p className="text-xs text-[#788579]">© 2026 NourishNet Demo</p>
          </div>
        </footer>

        {/* ---------- TOAST ---------- */}
        <div
          role="status"
          aria-live="polite"
          className={`pointer-events-none fixed bottom-20 left-4 right-4 z-[2000] rounded-[15px] border border-white bg-white/90 px-[22px] py-4 text-center text-[13px] font-bold text-[#284b34] shadow-[0_12px_35px_rgba(45,75,49,0.07)] backdrop-blur-[15px] transition duration-300 sm:bottom-6 sm:left-auto sm:right-6 sm:text-left ${
            toastOn ? "translate-y-0 opacity-100" : "translate-y-4 opacity-0"
          }`}
        >
          {toast}
        </div>
      </div>
    );
  }