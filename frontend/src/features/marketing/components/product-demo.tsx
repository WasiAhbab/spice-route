"use client";

import { Bell, ChefHat, ChevronDown, Smartphone } from "lucide-react";
import { DemoShift } from "@/features/tutorial/components/demo-shift";
import { useTutorialProgress } from "@/features/tutorial/progress";
import { ServicePreview } from "./service-preview";
import "../styles/product-demo.css";

const experiences = [
  {
    Icon: Smartphone,
    label: "At the table",
    description: "Send a biryani and a lime soda from Table 4.",
  },
  {
    Icon: ChefHat,
    label: "In the kitchen",
    description: "Accept the order, start cooking, and mark it ready.",
  },
  {
    Icon: Bell,
    label: "On the floor",
    description: "Serve the table and follow up on a missing drink.",
  },
];

export function ProductDemo() {
  const { language, mascots } = useTutorialProgress();
  return (
    <section className="marketing-demo" id="demo" aria-labelledby="demo-title">
      <div className="marketing-container marketing-demo-inner">
        <div className="marketing-demo-copy" data-reveal>
          <h2 id="demo-title">One order, three roles.</h2>
          <p>Try a shift with Cooky and Gingy. No account needed.</p>
        </div>
        <DemoShift bangla={language === "bn"} embedded showGuides={mascots} />
        <div className="marketing-demo-support">
          <ul className="marketing-demo-steps">
            {experiences.map(({ Icon, label, description }) => (
              <li key={label}>
                <span>
                  <Icon size={21} aria-hidden="true" />
                </span>
                <div>
                  <strong>{label}</strong>
                  <p>{description}</p>
                </div>
              </li>
            ))}
          </ul>
          <details className="marketing-demo-review">
            <summary>
              Try leaving a guest review <ChevronDown size={17} aria-hidden="true" />
            </summary>
            <ServicePreview />
          </details>
        </div>
      </div>
    </section>
  );
}
