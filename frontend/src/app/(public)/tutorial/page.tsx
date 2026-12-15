import type { Metadata } from "next";
import { TutorialHub } from "@/features/tutorial/components/tutorial-hub";

export const metadata: Metadata = {
  title: "Restaurant guide | Spice Route tutorial",
  description:
    "Learn Spice Route with Cooky and Gingy in an interactive restaurant practice shift.",
};

export default function Page() {
  return <TutorialHub />;
}
