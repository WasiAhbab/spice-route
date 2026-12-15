"use client";

import { useRef, useState } from "react";
import {
  ArrowRight,
  Bell,
  ChefHat,
  CircleCheck,
  ClipboardList,
  Play,
  RotateCcw,
  Smartphone,
  Utensils,
} from "lucide-react";
import { GuidePortrait } from "./guide-art";
import "../styles/demo-shift.css";

const roles = ["Guest", "Kitchen", "Waiter"] as const;
type Role = (typeof roles)[number];
const roleIcons = { Guest: Smartphone, Kitchen: ChefHat, Waiter: Utensils };

const story = [
  {
    role: "Guest",
    speaker: "Gingy",
    status: ["Order placed", "অর্ডার পাঠানো হয়েছে"],
    action: ["Place the order", "অর্ডার পাঠান"],
    guide: [
      "You’re at Table 4. Send the biryani and lime soda to the kitchen.",
      "আপনি ৪ নম্বর টেবিলে। বিরিয়ানি আর লাইম সোডার অর্ডার রান্নাঘরে পাঠান।",
    ],
  },
  {
    role: "Kitchen",
    speaker: "Cooky",
    status: ["Kitchen accepted", "রান্নাঘর গ্রহণ করেছে"],
    action: ["Accept ticket", "টিকিট গ্রহণ করুন"],
    guide: [
      "Switch to Kitchen. This is the ticket the guest just sent. Accept it to start the handoff.",
      "রান্নাঘরের দৃশ্যে যান। অতিথির পাঠানো টিকিটটি গ্রহণ করুন।",
    ],
  },
  {
    role: "Kitchen",
    speaker: "Cooky",
    status: ["Preparing", "প্রস্তুত হচ্ছে"],
    action: ["Start preparing", "প্রস্তুতি শুরু করুন"],
    guide: [
      "Start preparing so the guest and waiter can see the same update.",
      "প্রস্তুতি শুরু করুন, যাতে অতিথি ও ওয়েটার একই খবর দেখতে পান।",
    ],
  },
  {
    role: "Kitchen",
    speaker: "Cooky",
    status: ["Ready to serve", "পরিবেশনের জন্য প্রস্তুত"],
    action: ["Mark ready", "প্রস্তুত চিহ্নিত করুন"],
    guide: [
      "Mark the ticket ready when the biryani leaves the kitchen.",
      "বিরিয়ানি তৈরি হলে টিকিটটি প্রস্তুত চিহ্নিত করুন।",
    ],
  },
  {
    role: "Waiter",
    speaker: "Gingy",
    status: ["Delivered to Table 4", "৪ নম্বর টেবিলে পরিবেশন করা হয়েছে"],
    action: ["Mark served", "পরিবেশিত চিহ্নিত করুন"],
    guide: [
      "Switch to Waiter and deliver this order to Table 4.",
      "ওয়েটারের দৃশ্যে গিয়ে ৪ নম্বর টেবিলে অর্ডার পৌঁছে দিন।",
    ],
  },
  {
    role: "Guest",
    speaker: "Gingy",
    status: ["Missing drink reported", "পানীয় না পাওয়ার খবর পাঠানো হয়েছে"],
    action: ["Flag missing lime soda", "লাইম সোডা না পাওয়ার খবর দিন"],
    guide: [
      "Back at the table, the guest notices the drink is missing. Send the waiter a request.",
      "টেবিলে ফিরে অতিথি দেখলেন পানীয়টি আসেনি। ওয়েটারকে জানান।",
    ],
  },
  {
    role: "Waiter",
    speaker: "Cooky",
    status: ["Drink delivered", "পানীয় পৌঁছে দেওয়া হয়েছে"],
    action: ["Deliver the missing drink", "বাকি পানীয়টি পৌঁছে দিন"],
    guide: [
      "Switch to Waiter. You can see the table and the missing drink. Bring it over and clear the request.",
      "ওয়েটারের দৃশ্যে গিয়ে টেবিল ও বাকি পানীয়টি দেখে সেটি পৌঁছে দিন।",
    ],
  },
] as const;

export function DemoShift({
  bangla,
  embedded = false,
  showGuides = true,
}: {
  bangla: boolean;
  embedded?: boolean;
  showGuides?: boolean;
}) {
  const [started, setStarted] = useState(false);
  const [role, setRole] = useState<Role>("Guest");
  const [step, setStep] = useState(0);
  const heading = useRef<HTMLHeadingElement>(null);
  const index = bangla ? 1 : 0;
  const roleName = (value: Role) =>
    bangla ? { Guest: "অতিথি", Kitchen: "রান্নাঘর", Waiter: "ওয়েটার" }[value] : value;
  const instruction = story[step];
  const status = step > 0 ? story[step - 1].status[index] : bangla ? "অর্ডারের খসড়া" : "Draft order";
  const roleStatus =
    role === "Guest" || step > 0
      ? status
      : bangla
        ? "অর্ডারের অপেক্ষায়"
        : "Waiting for the guest order";

  function start() {
    setStep(0);
    setRole("Guest");
    setStarted(true);
    heading.current?.focus({ preventScroll: true });
  }

  return (
    <section
      className={embedded ? "demo-shift demo-shift-embedded" : "demo-shift wrap"}
      id="demo-shift"
      lang={bangla ? "bn" : "en"}
      data-quest-locale={bangla ? "bn" : "en"}
      aria-labelledby="demo-shift-title"
    >
      <header>
        {embedded && !started && showGuides && (
          <div className="demo-shift-portraits" aria-hidden="true">
            <GuidePortrait speaker="Cooky" />
            <GuidePortrait speaker="Gingy" />
          </div>
        )}
        <div>
          {!embedded && (
            <p className="tutorial-eyebrow">
              <ChefHat size={18} aria-hidden="true" />{" "}
              {bangla ? "রেস্তোরাঁ গাইড অনুশীলন" : "Restaurant guide practice"}
            </p>
          )}
          <h2 id="demo-shift-title" ref={heading} tabIndex={-1}>
            {bangla ? "একটি ডেমো শিফট চালান" : "Run a demo shift"}
          </h2>
          <p>
            {bangla
              ? "অতিথি, রান্নাঘর ও ওয়েটারের ভূমিকায় একই অর্ডারটি শুরু থেকে শেষ পর্যন্ত সামলান।"
              : "Follow one order from the table to the kitchen and back again with Cooky and Gingy."}
          </p>
        </div>
        <button type="button" className="tutorial-button tutorial-gold" onClick={start}>
          {started ? (
            <RotateCcw size={16} aria-hidden="true" />
          ) : (
            <Play size={16} aria-hidden="true" />
          )}
          {started
            ? bangla
              ? "আবার শুরু করুন"
              : "Restart demo"
            : bangla
              ? "ডেমো শুরু করুন"
              : "Start demo shift"}
        </button>
      </header>
      {started && (
        <>
          <div
            className="demo-shift-roles"
            role="group"
            aria-label={bangla ? "ভূমিকা বেছে নিন" : "Choose a role"}
          >
            {roles.map((value) => {
              const Icon = roleIcons[value];
              return (
                <button
                  type="button"
                  key={value}
                  aria-pressed={role === value}
                  onClick={() => setRole(value)}
                >
                  <Icon size={17} aria-hidden="true" /> {roleName(value)}
                </button>
              );
            })}
          </div>
          <div className="demo-shift-grid">
            <article className="demo-ticket" aria-label={roleName(role)}>
              <div className="demo-ticket-head">
                <div>
                  <small>{bangla ? "অনুশীলনের টেবিল ৪" : "Practice table 4"}</small>
                  <h3>SR-104</h3>
                </div>
                <span className="demo-ticket-status" role="status">
                  {roleStatus}
                </span>
              </div>
              {(role === "Guest" || step > 0) && (
                <ul className="demo-ticket-items">
                  <li>
                    <strong>{bangla ? "চিকেন বিরিয়ানি" : "Chicken biryani"}</strong>
                    <span>× 1</span>
                  </li>
                  <li>
                    <strong>{bangla ? "লাইম সোডা" : "Lime soda"}</strong>
                    <span>× 1</span>
                  </li>
                </ul>
              )}
              {step === 6 && (
                <p className="demo-ticket-alert">
                  <Bell size={16} aria-hidden="true" />{" "}
                  {bangla
                    ? "৪ নম্বর টেবিলে লাইম সোডা বাকি আছে।"
                    : "Table 4 is still waiting for its lime soda."}
                </p>
              )}
              {instruction && role === instruction.role && (
                <button type="button" className="tutorial-button" onClick={() => setStep(step + 1)}>
                  {instruction.action[index]} <ArrowRight size={16} aria-hidden="true" />
                </button>
              )}
              {instruction && role !== instruction.role && (
                <button
                  type="button"
                  className="tutorial-button"
                  onClick={() => setRole(instruction.role)}
                >
                  {bangla
                    ? `${roleName(instruction.role)} দৃশ্যে যান`
                    : `Switch to ${instruction.role}`}{" "}
                  <ArrowRight size={16} aria-hidden="true" />
                </button>
              )}
            </article>
            <div className="demo-shift-coach" data-portraits={showGuides} aria-live="polite">
              {showGuides && <GuidePortrait speaker={instruction?.speaker ?? "Gingy"} />}
              <div>
                <strong>{instruction?.speaker ?? "Gingy"}</strong>
                <p>
                  {instruction?.guide[index] ??
                    (bangla
                      ? "অর্ডার পরিবেশন হয়েছে, আর বাকি পানীয়টিও পৌঁছে গেছে। শিফট শেষ!"
                      : "The meal and the missing drink made it to Table 4. Shift complete!")}
                </p>
                <small>
                  {bangla
                    ? `${step} / ${story.length} ধাপ শেষ`
                    : `${step} / ${story.length} steps complete`}
                </small>
                <progress
                  max={story.length}
                  value={step}
                  aria-label={bangla ? "ডেমোর অগ্রগতি" : "Demo shift progress"}
                />
              </div>
            </div>
          </div>
          {step > 0 && (
            <details className="demo-shift-log">
              <summary>
                <ClipboardList size={16} aria-hidden="true" />{" "}
                {bangla ? "অর্ডারের ঘটনাক্রম" : "Order activity"}
              </summary>
              <ol>
                {story.slice(0, step).map((event) => (
                  <li key={event.action[0]}>
                    <CircleCheck size={15} aria-hidden="true" /> {event.status[index]}
                  </li>
                ))}
              </ol>
            </details>
          )}
        </>
      )}
    </section>
  );
}
