import { ChefHat, MessageSquareHeart, Smartphone } from "lucide-react";
import { ServicePreview } from "./service-preview";
import "../styles/product-demo.css";

const experiences = [
  {
    Icon: Smartphone,
    label: "At the table",
    description: "Leave the kind of review a guest would see after a meal.",
  },
  { Icon: ChefHat, label: "In the kitchen", description: "Move a ticket from received to served." },
  {
    Icon: MessageSquareHeart,
    label: "In the workspace",
    description: "See the feedback and service activity an owner can review.",
  },
];

export function ProductDemo() {
  return (
    <section className="marketing-demo" id="demo" aria-labelledby="demo-title">
      <div className="marketing-container marketing-demo-inner">
        <div className="marketing-demo-copy" data-reveal>
          <p className="marketing-kicker">Interactive demo</p>
          <h2 id="demo-title">Take a look around.</h2>
          <p>Try a table review, run a kitchen ticket, and see how the shift looks to an owner.</p>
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
        </div>
        <ServicePreview />
      </div>
    </section>
  );
}
