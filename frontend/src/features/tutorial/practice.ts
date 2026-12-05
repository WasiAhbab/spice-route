import type { GuideSpeaker } from "./lessons";

type Choice = { label: string; hint?: string };
export type PracticeStep = {
  id: string;
  title: string;
  speaker: GuideSpeaker;
  line: string;
  scene: string;
  detail: string;
  success: string;
  exercise:
    | { kind: "choices"; options: readonly Choice[]; answer: number }
    | { kind: "actions"; labels: readonly string[]; states: readonly string[] }
    | { kind: "field"; label: string; example: string; button: string; format?: "code" | "price" }
    | { kind: "rating" };
};

type Chapter = { title: string; stamp: string; steps: readonly PracticeStep[] };

export const chapters: readonly Chapter[] = [
  {
    title: "The welcome mat",
    stamp: "Keys to the kitchen",
    steps: [
      {
        id: "practice-email",
        title: "Start the sign-up",
        speaker: "Gingy",
        line: "I’m Gingy. I keep the floor moving, the team in the loop, and the guests coming back. First stop: your inbox.",
        scene: "Create your workspace",
        detail: "Use the sample address to request a confirmation link.",
        exercise: {
          kind: "field",
          label: "Practice email",
          example: "owner@example.test",
          button: "Request practice link",
        },
        success: "Your sample link is ready. Open the practice email to continue.",
      },
      {
        id: "practice-confirm",
        title: "Open the confirmation",
        speaker: "Cooky",
        line: "I’m Cooky. I run the pass, from the first ticket to the last plate. But we need a kitchen before I can fire anything.",
        scene: "Practice inbox",
        detail: "Find the Spice Route email that lets you set a password and make your account.",
        exercise: {
          kind: "choices",
          options: [
            {
              label: "Reset your Spice Route password",
              hint: "That one is for existing owner or manager accounts.",
            },
            { label: "Confirm your Spice Route email" },
            {
              label: "An order is ready",
              hint: "A ticket notification doesn’t confirm an account.",
            },
          ],
          answer: 1,
        },
        success:
          "In the live app, the confirmation page asks for your name and a new password, then signs you in.",
      },
    ],
  },
  {
    title: "Set the room",
    stamp: "First table",
    steps: [
      {
        id: "practice-restaurant",
        title: "Name your restaurant",
        speaker: "Gingy",
        line: "The restaurant keeps your shared menu. The branch is where your team will serve it.",
        scene: "Restaurants · New location",
        detail: "Try naming your practice restaurant.",
        exercise: {
          kind: "field",
          label: "Restaurant name",
          example: "Saffron & Lime",
          button: "Add practice restaurant",
        },
        success: "Your practice restaurant is ready to hold a branch.",
      },
      {
        id: "practice-branch",
        title: "Open your first location",
        speaker: "Gingy",
        line: "Give the location a name your team can recognize during a busy shift.",
        scene: "Restaurants · Branches",
        detail: "Add a branch to the practice restaurant.",
        exercise: {
          kind: "field",
          label: "Branch name",
          example: "Old Town",
          button: "Add practice branch",
        },
        success: "Your branch is ready for tables, staff assignments, and service.",
      },
      {
        id: "practice-qr",
        title: "Set a table and check its QR",
        speaker: "Gingy",
        line: "The label belongs on the table. The QR takes the guest straight to its menu.",
        scene: "Tables & QR · Window table",
        detail: "Create a table and open its QR preview.",
        exercise: {
          kind: "actions",
          labels: ["Add table", "View QR"],
          states: ["Ready to add", "Table saved", "QR preview opened"],
        },
        success: "In the live workspace, this preview can be printed for the table.",
      },
    ],
  },
  {
    title: "Build the menu",
    stamp: "Specials board",
    steps: [
      {
        id: "practice-menu",
        title: "Price the house special",
        speaker: "Cooky",
        line: "Let’s put the saffron biryani on the board. A clear price and prep time make life easier on both sides of the pass.",
        scene: "Menu · Saffron biryani",
        detail: "The sample dish is in Rice dishes. Add a price in taka.",
        exercise: {
          kind: "field",
          label: "Price (৳)",
          example: "320",
          button: "Save practice dish",
          format: "price",
        },
        success:
          "The dish is on the practice menu. On a real item, you can also add photos, choices, and allergens.",
      },
      {
        id: "practice-stock",
        title: "Handle a sold-out dish",
        speaker: "Cooky",
        line: "Old Town is out of today’s special. Keep it available where the other branch can still make it.",
        scene: "Stock · Old Town",
        detail: "Which action keeps the dish in the catalog?",
        exercise: {
          kind: "choices",
          options: [
            { label: "Remove the catalog item", hint: "Removal takes it out of every branch." },
            { label: "Mark it out of stock at Old Town" },
            {
              label: "Pause all QR orders",
              hint: "That pauses new guest orders for the whole branch.",
            },
          ],
          answer: 1,
        },
        success:
          "The branch stock switch is the right tool here. Branch prices can also override the shared catalog price.",
      },
    ],
  },
  {
    title: "Run the lunch shift",
    stamp: "From pass to plate",
    steps: [
      {
        id: "practice-visit",
        title: "Open the table for guests",
        speaker: "Gingy",
        line: "There’s a party at the window. Open their visit before sharing the code.",
        scene: "Table service · Window table",
        detail: "A table visit starts when staff open it or place the first staff ticket.",
        exercise: {
          kind: "actions",
          labels: ["Open visit", "Share sample code"],
          states: ["Table available", "Visit open · 482619", "Code shared with guests"],
        },
        success: "The sample visit code is 482619. You’ll use it on the guest menu next.",
      },
      {
        id: "practice-order",
        title: "Send a guest order",
        speaker: "Cooky",
        line: "The guest has one biryani in the cart. The table’s six digits send it to the right place.",
        scene: "Guest menu · One biryani",
        detail: "Enter the practice visit code from the previous step.",
        exercise: {
          kind: "field",
          label: "Visit code",
          example: "482619",
          button: "Send practice order",
          format: "code",
        },
        success:
          "Ticket SR-104 is incoming. The guest can follow the status and wait estimate on their receipt.",
      },
      {
        id: "practice-kitchen",
        title: "Fire the ticket",
        speaker: "Cooky",
        line: "Accept it first so the waiter can see it. Then tell the team when prep begins and when the dish is ready.",
        scene: "Kitchen · SR-104 · Window table",
        detail: "Move the ticket through each stage as the kitchen completes it.",
        exercise: {
          kind: "actions",
          labels: ["Accept order", "Start preparing", "Mark ready"],
          states: ["Incoming", "Accepted · visible to the waiter", "Preparing", "Ready to serve"],
        },
        success: "The plate is ready at the pass. It’s time to hand it to the floor.",
      },
      {
        id: "practice-serve",
        title: "Claim it and serve it",
        speaker: "Gingy",
        line: "Claim the ticket so the team knows who’s taking it. Mark it served once it reaches the table.",
        scene: "Service queue · SR-104",
        detail: "A manager can also assign the ticket to a waiter from Kitchen.",
        exercise: {
          kind: "actions",
          labels: ["Claim ticket", "Mark served"],
          states: ["Ready · unassigned", "Assigned to you", "Served · feedback available"],
        },
        success:
          "You earned delivery credit for this ticket. Its receipt now lets the guests leave a review.",
      },
      {
        id: "practice-check",
        title: "Close the shared check",
        speaker: "Gingy",
        line: "The guests asked for the bill. Check the table’s tickets before you close the visit.",
        scene: "Table service · Shared check",
        detail:
          "The ticket has been served. Review the check and close it after payment at the restaurant.",
        exercise: {
          kind: "actions",
          labels: ["View check", "Close visit"],
          states: ["Bill requested", "One served ticket · balance shown", "Visit closed"],
        },
        success: "The old code is finished. Open a new visit when the next party sits down.",
      },
    ],
  },
  {
    title: "Hear the guests",
    stamp: "Good listener",
    steps: [
      {
        id: "practice-review",
        title: "Leave a guest rating",
        speaker: "Gingy",
        line: "Let’s see the shift from the other side of the table. How was your visit?",
        scene: "Order feedback · SR-104",
        detail:
          "Pick an overall rating. Real reviews can include a separate waiter rating and a comment.",
        exercise: { kind: "rating" },
        success:
          "The practice review is in the inbox. In Spice Route, the owner and assigned manager can review it.",
      },
      {
        id: "practice-followup",
        title: "Follow up on a concern",
        speaker: "Gingy",
        line: "A guest mentions a long wait. Make sure the rest of the team can see that someone is following up.",
        scene: "Feedback · Review queue",
        detail: "Pick the best next action for this individual response.",
        exercise: {
          kind: "choices",
          options: [
            { label: "Open Review and save a status with a note" },
            {
              label: "Regenerate the table QR",
              hint: "This is about the response, not the table code.",
            },
            { label: "Change the menu price", hint: "Read and handle the guest’s concern first." },
          ],
          answer: 0,
        },
        success:
          "The status and internal note belong in the review inbox. Use Export CSV if you need your filtered results.",
      },
      {
        id: "practice-insights",
        title: "Look for a pattern",
        speaker: "Cooky",
        line: "One wait can be an exception. If several guests mention it, I want to know.",
        scene: "AI insights · Old Town",
        detail: "Generate the sample report, then open the saved result.",
        exercise: {
          kind: "actions",
          labels: ["Generate sample report", "Open saved report"],
          states: [
            "Feedback date range selected",
            "Theme found · wait time",
            "Report opened with supporting feedback",
          ],
        },
        success:
          "Use the real report’s feedback examples to decide what to improve. Your plan controls new report usage.",
      },
    ],
  },
  {
    title: "Run the workspace",
    stamp: "Shift captain",
    steps: [
      {
        id: "practice-staff",
        title: "Give your team the right access",
        speaker: "Gingy",
        line: "Give each person the access they need for the job and branch they work in.",
        scene: "Workspace · Team",
        detail: "A new teammate needs to take orders and mark deliveries at Old Town.",
        exercise: {
          kind: "choices",
          options: [
            {
              label: "Create a platform admin",
              hint: "Platform administration is separate from restaurant service.",
            },
            {
              label: "Give them the owner’s login",
              hint: "Use the teammate’s own account so orders can be attributed.",
            },
            { label: "Add a waiter and assign Old Town" },
          ],
          answer: 2,
        },
        success:
          "Their waiter sign-in leads to the service queue. Managers have their own branch assignments.",
      },
      {
        id: "practice-performance",
        title: "Read waiter performance",
        speaker: "Gingy",
        line: "A useful scorecard starts with checking who actually delivered the order.",
        scene: "Staff & service · Scorecards",
        detail: "Where should an owner find served counts and waiter reviews for a date range?",
        exercise: {
          kind: "choices",
          options: [
            { label: "Kitchen · Incoming", hint: "Incoming tickets haven’t been delivered yet." },
            { label: "Staff & service · Waiter performance" },
            {
              label: "Tables & QR · Directory",
              hint: "The table directory is for QR and table setup.",
            },
          ],
          answer: 1,
        },
        success: "Use the branch and date filters to read deliveries and feedback in context.",
      },
      {
        id: "practice-capacity",
        title: "Plan the next branch",
        speaker: "Cooky",
        line: "More tables mean more plates. Check how much room the workspace has before planning the opening.",
        scene: "Subscription · Workspace usage",
        detail: "Where can an owner check allowances and download a workspace backup?",
        exercise: {
          kind: "choices",
          options: [
            { label: "Subscription" },
            {
              label: "Guest feedback",
              hint: "That page can export reviews, while the workspace backup is in Subscription.",
            },
            { label: "Order receipt", hint: "A receipt describes one guest order." },
          ],
          answer: 0,
        },
        success:
          "You’ve completed the practice shift. Keep the guides handy when you open your own dining room.",
      },
    ],
  },
];
