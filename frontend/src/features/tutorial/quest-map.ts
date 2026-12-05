import type { GuideRole } from "./lessons";
import { chapters, type PracticeStep } from "./practice";

export const tracks: Record<
  GuideRole,
  { label: string; destination: string; description: string }
> = {
  OWNER: {
    label: "Owner",
    destination: "/dashboard",
    description: "Set up locations, build the team, and run your restaurant.",
  },
  MANAGER: {
    label: "Manager",
    destination: "/dashboard",
    description: "Run service and review the branches assigned to you.",
  },
  WAITER: {
    label: "Waiter",
    destination: "/waiter/orders",
    description: "Take orders, manage visits, and serve ready tickets.",
  },
  GUEST: {
    label: "Guest",
    destination: "/#demo",
    description: "Explore the menu, order at the table, and leave feedback.",
  },
  ADMIN: {
    label: "Platform admin",
    destination: "/admin",
    description: "Review platform activity, account access, and payments.",
  },
};

const office: GuideRole[] = ["OWNER", "MANAGER"];
const floor: GuideRole[] = [...office, "WAITER"];
const everyone: GuideRole[] = ["OWNER", "MANAGER", "WAITER", "GUEST"];
const existing = new Map(
  chapters.flatMap((chapter) => chapter.steps).map((step) => [step.id, step]),
);

function sample(...ids: string[]) {
  return ids.map((id) => {
    const step = existing.get("practice-" + id);
    if (!step) throw new Error("Unknown practice task " + id);
    return step;
  });
}

type Mission = {
  id: string;
  title: string;
  badge: string;
  why: string;
  roles: readonly GuideRole[];
  lessons: readonly string[];
  steps: readonly PracticeStep[];
};

const choice = (
  id: string,
  title: string,
  scene: string,
  detail: string,
  options: string[],
  answer: number,
  success: string,
): PracticeStep => ({
  id: "quest-" + id,
  title,
  scene,
  detail,
  speaker: "Gingy",
  line: detail,
  success,
  exercise: {
    kind: "choices",
    answer,
    options: options.map((label, index) => ({
      label,
      hint:
        index === answer ? undefined : "Think about " + scene.toLowerCase() + ". Try another way.",
    })),
  },
});

export const missions: readonly Mission[] = [
  {
    id: "account",
    title: "Open your account",
    badge: "Cardamom key",
    roles: ["OWNER"],
    lessons: ["signup", "confirm", "login", "recovery", "reset"],
    why: "Get into your own workspace and know how to get back in.",
    steps: [
      ...sample("email", "confirm"),
      choice(
        "recovery",
        "Get back into your account",
        "Sign in",
        "You already have an account, but forgot the password.",
        ["Create another account", "Use Forgot password", "Ask a guest for their table code"],
        1,
        "Open the reset link from your inbox, choose a new password, and sign in again.",
      ),
    ],
  },
  {
    id: "overview",
    title: "Tour the workspace",
    badge: "Bay leaf compass",
    roles: office,
    lessons: ["overview"],
    why: "Choose the branch and dates before reading the numbers.",
    steps: [
      choice(
        "scope",
        "Find today's branch activity",
        "Overview",
        "You manage more than one branch. How do you look at this branch’s numbers today?",
        ["Select the branch and date range", "Change the branch name", "Use Order feedback"],
        0,
        "The dashboard and section shortcuts help you open the right service, kitchen, or feedback screen.",
      ),
    ],
  },
  {
    id: "locations",
    title: "Build your restaurant",
    badge: "Turmeric storefront",
    roles: ["OWNER"],
    lessons: ["restaurant", "branch", "guest-form", "feedback-preview"],
    why: "Keep the restaurant’s shared menu and each branch’s service organized.",
    steps: [
      ...sample("restaurant", "branch"),
      choice(
        "archive",
        "Find an archived location",
        "Restaurants directory",
        "An old branch is out of the active list. You want to see it before deciding whether to restore it.",
        [
          "Add a new branch with the same name",
          "Include archived locations",
          "Regenerate a table QR",
        ],
        1,
        "Use Include archived locations, then Restore if the plan and location allow it. Guest form is where you customize the feedback welcome and thank-you.",
      ),
    ],
  },
  {
    id: "tables",
    title: "Set the tables",
    badge: "Sesame QR",
    roles: office,
    lessons: ["table", "feedback-preview"],
    why: "Give guests the right menu and keep printed codes up to date.",
    steps: [
      ...sample("qr"),
      choice(
        "rotate",
        "Replace a printed code",
        "Tables & QR",
        "You regenerated a table’s QR code. What goes on the table now?",
        [
          "The old printed code",
          "The six-digit visit code printed permanently",
          "The newly generated QR code",
        ],
        2,
        "Print the replacement code. Use View QR sheet when you need codes for a whole branch.",
      ),
    ],
  },
  {
    id: "menu",
    title: "Write the menu",
    badge: "Star anise special",
    roles: ["OWNER"],
    lessons: ["menu", "stock"],
    why: "Guests need clear prices, choices, allergens, and stock before they order.",
    steps: [
      ...sample("menu", "stock"),
      choice(
        "modifiers",
        "Add a required choice",
        "Menu · Choices & allergens",
        "A dish requires exactly one spice level. Where do you set that and show an allergen note?",
        ["Choices & allergens", "Update guest wait", "Pause QR orders"],
        0,
        "Set the group’s minimum and maximum to one. Edit prep times and photos on the catalog item and companion dishes through Suggest with this item.",
      ),
    ],
  },
  {
    id: "team",
    title: "Build the team",
    badge: "Clove service pin",
    roles: ["OWNER"],
    lessons: ["staff", "managers"],
    why: "Give teammates the right branch access and attribute service correctly.",
    steps: [
      ...sample("staff", "performance"),
      choice(
        "manager",
        "Give a manager branch access",
        "Managers",
        "A new manager should oversee one branch.",
        [
          "Share the owner’s password",
          "Create the manager and assign their branch",
          "Create a platform admin",
        ],
        1,
        "Use Managers to assign, suspend access, or restore it. Waiters use their own sign-in and assignments.",
      ),
    ],
  },
  {
    id: "visits",
    title: "Open and close a visit",
    badge: "Cinnamon table",
    roles: floor,
    lessons: ["visit", "close-check", "waiter-order"],
    why: "A visit connects the table code, requests, tickets, and final check.",
    steps: [
      ...sample("visit", "check"),
      choice(
        "requests",
        "Handle a bill request",
        "Table service",
        "You see a bill request while the table has an open ticket.",
        [
          "Review the shared check and finish open tickets",
          "Close the visit immediately",
          "Regenerate the table QR",
        ],
        0,
        "Handle outstanding tickets before closing the check. Confirm any changes through the existing table controls.",
      ),
    ],
  },
  {
    id: "guest",
    title: "Be the guest",
    badge: "Ginger guest pass",
    roles: everyone,
    lessons: ["guest-menu", "receipt", "guest-review", "legacy-feedback"],
    why: "See the same QR ordering and feedback flow your guests use.",
    steps: [
      ...sample("order"),
      choice(
        "receipt",
        "Check a dropped submission",
        "Guest order receipt",
        "The connection dropped after you pressed Place order. What avoids sending the same ticket twice?",
        ["Place an identical second order", "Use Check submission", "Regenerate the table QR"],
        1,
        "Check the existing submission, then use the receipt to follow the order or print a slip. The table menu can show the shared check and requests.",
      ),
      ...sample("review"),
    ],
  },
  {
    id: "kitchen",
    title: "Run the kitchen",
    badge: "Paprika pass",
    roles: office,
    lessons: ["kitchen", "corrections"],
    why: "Confirm orders, keep waiters informed, and record corrections.",
    steps: [
      ...sample("kitchen"),
      choice(
        "void",
        "Correct one ticket line",
        "Kitchen · Ticket adjustments",
        "Only one line needs to come off the ticket. What keeps the other dishes in place?",
        ["Cancel the whole ticket", "Void the line with a reason", "Mark the ticket served"],
        1,
        "Void the affected line with a reason. Use Assign waiter or Update guest wait when the handoff changes.",
      ),
    ],
  },
  {
    id: "waiter",
    title: "Serve like a pro",
    badge: "Saffron service",
    roles: ["WAITER"],
    lessons: ["waiter-login", "waiter-queue", "waiter-order"],
    why: "Find confirmed tickets, take staff orders, and get delivery credit.",
    steps: [
      choice(
        "waiter-access",
        "Open your service queue",
        "Waiter workspace",
        "Where do you find the guest tickets the kitchen accepted?",
        [
          "The owner’s Subscription page",
          "Service queue in your assigned branch",
          "The public sign-up page",
        ],
        1,
        "Take order is for a staff ticket. Use Tables for requests, Kitchen to check prep, and History for past tickets.",
      ),
      ...sample("serve"),
    ],
  },
  {
    id: "history",
    title: "Look back at orders",
    badge: "Fennel ledger",
    roles: floor,
    lessons: ["history", "waiter-order"],
    why: "Find a ticket’s timeline and the slip guests actually saw.",
    steps: [
      choice(
        "history",
        "Find a past slip",
        "Order history",
        "A guest needs a copy of a served ticket.",
        [
          "Search the order history and open its receipt",
          "Open a new visit",
          "Start a new guest review",
        ],
        0,
        "The original prices, item choices, and ticket corrections are kept in the order history.",
      ),
    ],
  },
  {
    id: "feedback",
    title: "Listen to guests",
    badge: "Tamarind listener",
    roles: office,
    lessons: ["feedback"],
    why: "Organize real reviews and give follow-up work an owner.",
    steps: [
      ...sample("followup"),
      choice(
        "export",
        "Export the filtered reviews",
        "Feedback · Export CSV",
        "You filtered this branch’s unresolved feedback. What do you use to take the results with you?",
        ["Print order slip", "Export CSV", "Download the plan comparison"],
        1,
        "Export CSV uses the available feedback filters. Review statuses and internal notes support staff follow-up.",
      ),
    ],
  },
  {
    id: "insights",
    title: "Ask the AI",
    badge: "Coriander lens",
    roles: office,
    lessons: ["insights"],
    why: "Find themes in your reviews and check the evidence before acting.",
    steps: [...sample("insights")],
  },
  {
    id: "billing",
    title: "Grow and protect",
    badge: "Peppercorn vault",
    roles: ["OWNER"],
    lessons: ["billing"],
    why: "Understand allowances, payment states, grace, and workspace backups.",
    steps: [
      ...sample("capacity"),
      choice(
        "payments",
        "Separate the two payments",
        "Subscription · Test checkout",
        "A guest just asked for the bill at a table. Where is that amount settled?",
        [
          "Through the subscription sandbox",
          "At the restaurant using the shared check",
          "By downloading the workspace backup",
        ],
        1,
        "Test checkout is only for a plan. Check payment activity, renewal, grace, and locked resources in Subscription.",
      ),
    ],
  },
  {
    id: "settings",
    title: "Make it yours",
    badge: "Mace nameplate",
    roles: ["OWNER", "MANAGER", "ADMIN"],
    lessons: ["settings", "admin-settings"],
    why: "Know where to change your profile or regain access after a password change.",
    steps: [
      choice(
        "settings",
        "Update your profile",
        "Account settings",
        "Your display name is wrong. Where should you edit it?",
        ["Settings", "Restaurants · Edit details", "Tables & QR"],
        0,
        "Your account Settings control the display name and password. Use the role’s own sign-in after changing a password.",
      ),
    ],
  },
  {
    id: "admin",
    title: "Platform control",
    badge: "Nutmeg audit seal",
    roles: ["ADMIN"],
    lessons: ["admin-login", "admin", "admin-payments", "admin-settings"],
    why: "Review platform operations without treating guest data as admin content.",
    steps: [
      choice(
        "admin-privacy",
        "Know the privacy boundary",
        "Platform administration",
        "Which task belongs in the platform workspace?",
        [
          "Read private restaurant guest feedback",
          "Review owner access and audit activity",
          "Void a guest’s ticket",
        ],
        1,
        "Platform administration is for account access, directory metadata, subscriptions, and payments. Owner and manager tools handle private feedback.",
      ),
      choice(
        "admin-verify",
        "Verify a payment",
        "Platform · Payments",
        "A sandbox payment needs manual verification. What does the verification dialog ask for?",
        ["A table code", "A guest password", "A gateway validation ID"],
        2,
        "The server checks the gateway record before granting access. Subscription payments are separate from restaurant checks.",
      ),
    ],
  },
];

export function questsFor(role: GuideRole) {
  const relevant = missions.filter((mission) => mission.roles.includes(role));
  const first = role === "WAITER" ? "waiter" : role === "ADMIN" ? "admin" : null;
  return first
    ? [
        ...relevant.filter((mission) => mission.id === first),
        ...relevant.filter((mission) => mission.id !== first),
      ]
    : relevant;
}
