export type GuideRole = "OWNER" | "MANAGER" | "WAITER" | "ADMIN" | "GUEST";
export type GuideSpeaker = "Cooky" | "Gingy";

export type Lesson = {
  id: string;
  page: string;
  screen: string;
  title: string;
  speaker: GuideSpeaker;
  line: string;
  steps: readonly string[];
  roles?: readonly GuideRole[];
  target?: string;
  verified?: boolean;
};

const owners = ["OWNER"] as const;
const office = ["OWNER", "MANAGER"] as const;
const platform = ["ADMIN"] as const;

export const lessons: readonly Lesson[] = [
  {
    id: "signup",
    page: "/register",
    screen: "Sign up",
    title: "Start with your email",
    speaker: "Gingy",
    line: "First ingredient: an inbox you can open. I’ll meet you after you confirm it.",
    steps: [
      "Enter your email and select Email me a confirmation link.",
      "Open Confirm your Spice Route email within 24 hours. You can resend it or change the address from the confirmation screen.",
      "If the address is already registered, use Sign in or Forgot password.",
    ],
    target: "signup",
    verified: true,
  },
  {
    id: "confirm",
    page: "/confirm-email",
    screen: "Confirm email",
    title: "Create your owner account",
    speaker: "Cooky",
    line: "The link from your inbox opens the account setup. You get to choose the password here.",
    steps: [
      "Open the single-use link from your inbox on the device you want to use.",
      "Enter your name and a password of at least eight characters. Use the eye icons to check both entries.",
      "Select Create account. You’ll land in your workspace or continue to your selected plan.",
    ],
    target: "confirm",
    verified: true,
  },
  {
    id: "login",
    page: "/login",
    screen: "Sign in",
    title: "Find the right sign-in",
    speaker: "Gingy",
    line: "Everyone has their own doorway to the shift.",
    steps: [
      "Owners and managers sign in here with their email and password.",
      "Waiters use Waiter sign-in with the account their owner set up.",
      "Use Forgot password below the password field if you need a new one.",
    ],
    verified: true,
  },
  {
    id: "recovery",
    page: "/forgot-password",
    screen: "Forgot password",
    title: "Recover your account",
    speaker: "Gingy",
    line: "Forgot the password? Your inbox can get you back to the workspace.",
    steps: [
      "Enter the email from your owner or manager account and request a link.",
      "Open Reset your Spice Route password. The link expires after 30 minutes.",
      "Choose and confirm your new password, then sign in again.",
    ],
  },
  {
    id: "reset",
    page: "/reset-password",
    screen: "Reset password",
    title: "Choose a new password",
    speaker: "Gingy",
    line: "You’re back at the door. A fresh password will get you inside.",
    steps: [
      "Open the latest reset link from your inbox.",
      "Enter your new password twice, then select Update password.",
      "Sign in with the new password. Other sessions end after the reset.",
    ],
  },
  {
    id: "overview",
    page: "/dashboard",
    screen: "Overview",
    title: "Get your bearings",
    speaker: "Gingy",
    roles: office,
    line: "Think of this page as the pass. You can see what needs attention before you pick a task.",
    steps: [
      "Use the overview to see activity and feedback. Select a restaurant, branch, or date range where the page offers those filters.",
      "Owners can add their first location from Restaurants. Managers see the branches their owner assigned.",
      "Use the shortcuts to open Table service, Kitchen, or Feedback.",
    ],
  },
  {
    id: "restaurant",
    page: "/dashboard/restaurants",
    screen: "Restaurants",
    title: "Add your first restaurant",
    speaker: "Gingy",
    roles: owners,
    line: "Let’s put your restaurant on the map. One restaurant can have its own menu and several branches.",
    steps: [
      "Select Add restaurant and enter its name.",
      "Save it and choose it in the directory to see its branches.",
      "Use Edit details or Guest form to manage guest-facing details.",
    ],
    target: "restaurant",
    verified: true,
  },
  {
    id: "branch",
    page: "/dashboard/restaurants",
    screen: "Restaurants",
    title: "Set up a branch",
    speaker: "Gingy",
    roles: owners,
    line: "A branch is the place where your tables, people, and tickets meet.",
    steps: [
      "Select a restaurant and choose Add branch.",
      "Give the branch a recognizable name and enter an address if you have one.",
      "Use the branch links to open Tables & QR or Managers. Check capacity if Add branch is unavailable.",
    ],
    target: "branch",
    verified: true,
  },
  {
    id: "guest-form",
    page: "/dashboard/restaurants",
    screen: "Restaurants",
    title: "Customize the guest form",
    speaker: "Gingy",
    roles: owners,
    line: "A small welcome can make feedback feel more personal.",
    steps: [
      "Open Guest form on a restaurant.",
      "Edit the welcome, thank-you, and other guest-facing fields available in the form.",
      "Use Feedback preview from a table’s menu of actions. Archived locations can be shown from the directory and restored when capacity allows.",
    ],
    target: "guest-form",
  },
  {
    id: "menu",
    page: "/dashboard/menu",
    screen: "Menu",
    title: "Put a dish on the menu",
    speaker: "Cooky",
    roles: owners,
    line: "Time for the good stuff. Start with one dish you’d gladly put on the specials board.",
    steps: [
      "Choose the restaurant and select Add item.",
      "Set the item name and price. Choose an existing or common category, or create your own. Pick a prep time and add dietary tags when needed.",
      "Add a photo on the catalog row, then check how the item looks in the guest menu.",
    ],
    target: "menu",
    verified: true,
  },
  {
    id: "stock",
    page: "/dashboard/menu",
    screen: "Menu",
    title: "Manage stock, choices, and item suggestions",
    speaker: "Cooky",
    roles: owners,
    line: "Sold out at one branch? Keep the other kitchens cooking.",
    steps: [
      "Select a branch before changing stock or overriding a price. Edit the catalog row to update the shared item.",
      "Use Choices & allergens for options, price changes, selection limits, and restaurant-provided allergen notes.",
      "Use Suggest with this item to choose the sides or drinks guests see with a particular dish. Search and category or stock filters help find dishes. Removing a catalog item affects all branches and preserves past order slips.",
    ],
  },
  {
    id: "table",
    page: "/dashboard/tables",
    screen: "Tables & QR",
    title: "Give a table a QR code",
    speaker: "Gingy",
    roles: office,
    line: "Pick a table label guests can recognize from their seats.",
    steps: [
      "Choose the branch, enter a label, and select Add table when your role has management access.",
      "Select View QR to open the printable code, Open menu to check it, or View QR sheet for the whole branch.",
      "Use the directory filters and table actions to rename, disable, or regenerate a QR. Regeneration replaces the old code, so print the new one afterward.",
    ],
    target: "table",
    verified: true,
  },
  {
    id: "visit",
    page: "/dashboard/service",
    screen: "Table service",
    title: "Open a table visit",
    speaker: "Gingy",
    roles: office,
    line: "The table QR stays on the table. The six-digit code belongs to this visit.",
    steps: [
      "Choose the branch and open a table from the floor.",
      "Give guests the current six-digit code. They’ll use it to order and view their shared check.",
      "The floor shows requests for a waiter and the bill. Use the visit controls to acknowledge requests as you handle them.",
    ],
    target: "visit",
    verified: true,
  },
  {
    id: "guest-menu",
    page: "/menu/*",
    screen: "Guest menu",
    title: "Order from the table",
    speaker: "Cooky",
    line: "Ask the waiter for the current code, then I’ll help you get that order to the kitchen.",
    steps: [
      "Open the table QR in your browser. Browse categories, choose any required options, and check the allergen information provided by the restaurant.",
      "Review the cart and enter the six-digit code. Add a note or optional contact details if needed.",
      "Keep the receipt after submitting. If the connection drops, use Check submission before placing the order again.",
    ],
    target: "guest-menu",
    verified: true,
  },
  {
    id: "kitchen",
    page: "/dashboard/kitchen",
    screen: "Kitchen",
    title: "Move a ticket through the kitchen",
    speaker: "Cooky",
    roles: office,
    line: "I’ll call the stages. You move the ticket when the kitchen is actually there.",
    steps: [
      "Choose the branch. Under Incoming, use Accept order so the ticket appears in the waiter’s confirmed queue.",
      "Use Start preparing when work begins and Mark ready when the food is ready to leave the pass.",
      "Use Assign waiter when you know who will deliver it. A waiter can also claim a confirmed ticket.",
    ],
    target: "kitchen",
    verified: true,
  },
  {
    id: "corrections",
    page: "/dashboard/kitchen",
    screen: "Kitchen",
    title: "Handle delays and corrections",
    speaker: "Cooky",
    roles: office,
    line: "A delay happens. A clear update keeps everyone on the same page.",
    steps: [
      "Use Update guest wait on the ticket to share a revised wait range on the receipt.",
      "If an item must come off, select Void and give a reason. Use Cancel ticket for the full ticket when appropriate.",
      "Order history retains the original lines and corrections.",
    ],
  },
  {
    id: "waiter-login",
    page: "/waiter/login",
    screen: "Waiter sign-in",
    title: "Sign in for your shift",
    speaker: "Gingy",
    line: "Your owner sets up your account and chooses which branches you can serve.",
    steps: [
      "Use the waiter sign-in page with the credentials your owner provided.",
      "Pick an assigned branch in the workspace.",
      "If you have no branch or can’t sign in, ask the owner to check your assignment or account.",
    ],
    verified: true,
  },
  {
    id: "waiter-queue",
    page: "/waiter/orders",
    screen: "Waiter workspace",
    title: "Claim and serve a ticket",
    speaker: "Cooky",
    roles: ["WAITER"],
    line: "The dish leaves the pass, then you get the credit for serving it.",
    steps: [
      "Choose the branch and open Service queue. Guest QR tickets appear after the kitchen accepts them.",
      "Claim an available order or look for one assigned to you. Ready to serve shows tickets you can deliver.",
      "Deliver the order, then use Mark served. The guest can now leave order feedback.",
    ],
    target: "waiter-queue",
    verified: true,
  },
  {
    id: "waiter-order",
    page: "/waiter/orders",
    screen: "Waiter workspace",
    title: "Take a staff order and manage tables",
    speaker: "Gingy",
    roles: ["WAITER"],
    line: "If the guests want to order through you, start right from the floor.",
    steps: [
      "Use Take order, select the table, build the ticket, and review it before sending.",
      "Tables shows visits and guest requests. The first staff order can open a visit for a table.",
      "Kitchen shows the branch’s live ticket board. History is where you can look up past tickets.",
    ],
    target: "waiter-order",
    verified: true,
  },
  {
    id: "receipt",
    page: "/order/*",
    screen: "Order receipt",
    title: "Follow the order and shared check",
    speaker: "Gingy",
    line: "The receipt is your status board right at the table.",
    steps: [
      "Follow the stages and estimated wait as the kitchen updates the ticket.",
      "View or print the order slip. Return to the table menu for another round or to request a waiter or the bill.",
      "Leave order feedback after the ticket is marked served. Pay at the restaurant.",
    ],
  },
  {
    id: "guest-review",
    page: "/feedback/order/*",
    screen: "Order feedback",
    title: "Rate the visit and the waiter",
    speaker: "Gingy",
    line: "Tell the team what went well and what could make the next visit better.",
    steps: [
      "Open Leave feedback from a served receipt.",
      "Rate the visit. If the receipt names a waiter, you can also rate them separately.",
      "Add comments or contact details if you want to, then submit. Each ticket accepts one response.",
    ],
    target: "guest-review",
    verified: true,
  },
  {
    id: "legacy-feedback",
    page: "/feedback/*",
    screen: "Table feedback",
    title: "Use a feedback-only QR",
    speaker: "Gingy",
    line: "Some tables still have a code just for feedback. You can share a review right there.",
    steps: [
      "Scan the feedback QR or open the link the restaurant gave you.",
      "Complete the ratings and any optional comment or contact fields.",
      "Select Submit to send your review to the restaurant.",
    ],
    verified: true,
  },
  {
    id: "feedback-preview",
    page: "/feedback/*/preview",
    screen: "Feedback preview",
    title: "Preview the guest feedback form",
    speaker: "Gingy",
    line: "This is the place to check your welcome message and see what guests are asked.",
    steps: [
      "In Tables & QR, open the table’s actions and choose Feedback preview.",
      "Review the wording, ratings, and optional fields the guest will see.",
      "Open Guest form in Restaurants if you want to change the restaurant’s wording.",
    ],
  },
  {
    id: "close-check",
    page: "/dashboard/service",
    screen: "Table service",
    title: "Close a shared check",
    speaker: "Cooky",
    roles: office,
    line: "One table can order several rounds. The shared check brings them together.",
    steps: [
      "Open the table check to review tickets and the amount due at the restaurant.",
      "Handle pending tickets before closing the visit. A closed visit’s code is no longer usable.",
      "Use Shift summary for served totals and closed checks. Pause QR orders during a rush and resume when ready.",
    ],
    target: "close-check",
    verified: true,
  },
  {
    id: "history",
    page: "/dashboard/orders",
    screen: "Order history",
    title: "Find a past ticket",
    speaker: "Cooky",
    roles: office,
    line: "The kitchen moves fast. History gives you time to look at what happened.",
    steps: [
      "Select a branch and narrow the list using the available status, date, or search controls.",
      "Open a ticket to see its timeline, item snapshots, corrections, and assigned waiter.",
      "Use the receipt or print action when you need a copy.",
    ],
  },
  {
    id: "feedback",
    page: "/dashboard/feedback",
    screen: "Feedback",
    title: "Review and follow up on feedback",
    speaker: "Gingy",
    roles: office,
    line: "Start with one guest’s story. The filters help you give it the right attention.",
    steps: [
      "Pick a branch and use rating, date, review status, or search filters to find responses.",
      "Select Review on a response. Save the status and any internal follow-up note.",
      "Use Export CSV for the current filtered results.",
    ],
    target: "feedback",
    verified: true,
  },
  {
    id: "insights",
    page: "/dashboard/insights",
    screen: "AI insights",
    title: "Turn reviews into a report",
    speaker: "Gingy",
    roles: office,
    line: "Let’s look for patterns across reviews. Read the examples before deciding what to change.",
    steps: [
      "Choose a scope and date range with relevant feedback.",
      "Select Generate new report when it’s available. The plan controls how many new reports you can generate.",
      "Read the themes and examples, then revisit saved reports from history.",
    ],
    target: "insights",
    verified: true,
  },
  {
    id: "staff",
    page: "/dashboard/staff",
    screen: "Staff & service",
    title: "Set up waiters and read performance",
    speaker: "Gingy",
    roles: owners,
    line: "Set each waiter up for their branch, then see the service they’re responsible for.",
    steps: [
      "Select Add waiter and choose the right branch when setting up the account.",
      "Use the restaurant, branch, and date filters to compare orders delivered, waiter ratings, and reviews received or reviewed.",
      "Delivery credit follows the recorded waiter. An unassigned ticket can still receive general feedback.",
    ],
    target: "staff",
    verified: true,
  },
  {
    id: "managers",
    page: "/dashboard/managers",
    screen: "Managers",
    title: "Give a manager branch access",
    speaker: "Gingy",
    roles: owners,
    line: "Give people the branch they run so they can get straight to work.",
    steps: [
      "Add a manager account, then assign the branch they should manage.",
      "Use the workspace directory to review assignments or update access.",
      "Managers use the owner and manager sign-in. The waiter workspace uses a separate account.",
    ],
    target: "managers",
    verified: true,
  },
  {
    id: "billing",
    page: "/dashboard/billing",
    screen: "Subscription",
    title: "Read limits and manage a plan",
    speaker: "Gingy",
    roles: owners,
    line: "Check your allowances before you plan the next location.",
    steps: [
      "Compare the plan’s restaurant, branch, table, and AI report allowances with your workspace usage.",
      "Use the plan and checkout controls to manage your subscription. Test checkout is separate from restaurant bills.",
      "Review payment activity, the grace period, and locked resources. Download the private workspace backup from Subscription when needed.",
    ],
  },
  {
    id: "settings",
    page: "/dashboard/settings",
    screen: "Settings",
    title: "Manage your profile and password",
    speaker: "Gingy",
    roles: office,
    line: "A tidy workspace starts with an account you can get back into.",
    steps: [
      "Open Settings to edit your display name.",
      "Use Change password with your current password, then sign in again when prompted.",
      "Use the sign-out control when you finish on a shared device.",
    ],
  },
  {
    id: "admin-login",
    page: "/admin/login",
    screen: "Platform admin sign-in",
    title: "Use the separate administrator sign-in",
    speaker: "Gingy",
    roles: platform,
    line: "Platform administration is its own workspace for provisioned administrators.",
    steps: [
      "Use Platform admin from the sign-in page or open the administrator sign-in directly.",
      "Sign in with a provisioned platform administrator account.",
      "Use the workspace sign-in for restaurant owner and manager tasks.",
    ],
  },
  {
    id: "admin",
    page: "/admin",
    screen: "Platform admin",
    title: "Navigate platform administration",
    speaker: "Gingy",
    roles: platform,
    line: "Start at Overview when you need a picture of the platform.",
    steps: [
      "Use Overview for platform metrics and integrations or open the directories for owners and locations.",
      "Use Payments to review transactions and reconciliation status.",
      "Check the owner and the impact before using Suspend or Reactivate. Use Settings for your own account.",
    ],
  },
  {
    id: "admin-payments",
    page: "/admin",
    screen: "Platform payments",
    title: "Review and verify a sandbox payment",
    speaker: "Gingy",
    roles: platform,
    target: "admin-payments",
    line: "Start with the payment record and verify the gateway reference when reconciliation needs a closer look.",
    steps: [
      "Open Payments in the administrator workspace.",
      "Inspect the recorded gateway status and reconciliation details.",
      "If offered, use Verify with gateway and the merchant validation ID. The server validates the gateway record before applying access.",
    ],
  },
  {
    id: "admin-settings",
    page: "/admin",
    screen: "Platform settings",
    title: "Review notices, audit activity, and your account",
    speaker: "Gingy",
    roles: platform,
    target: "admin-settings",
    line: "Use renewal notices and the audit log to see what the platform did and when.",
    steps: [
      "Open Renewal notices for delivery activity and Audit log for recorded admin changes.",
      "Use Settings for your display name or password.",
      "Private guest feedback and restaurant service tools belong to the restaurant workspace.",
    ],
  },
];

export function pageLessons(page: string, role?: GuideRole) {
  return lessons.filter(
    (lesson) => lesson.page === page && (!lesson.roles || !role || lesson.roles.includes(role)),
  );
}

export function matchLessons(query: string, candidates: readonly Lesson[] = lessons) {
  const common = new Set(
    "a an and are at can do for from how i in is it me my of on or should the to use what where why with you".split(
      " ",
    ),
  );
  const words = query.toLowerCase().match(/[a-z0-9]+/g) ?? [];
  const terms = [...new Set(words.filter((word) => !common.has(word) && word.length > 1))];
  if (!terms.length) return /[\u0980-\u09ff]/.test(query) ? [] : candidates;
  return candidates
    .map((lesson) => {
      const title = `${lesson.title} ${lesson.screen}`.toLowerCase();
      const description = lesson.steps.join(" ").toLowerCase();
      const hits = terms.filter((term) => title.includes(term) || description.includes(term));
      return {
        lesson,
        hits: hits.length,
        score: hits.reduce((score, term) => score + (title.includes(term) ? 3 : 1), 0),
      };
    })
    .filter(({ hits }) => hits >= Math.min(2, terms.length))
    .sort((a, b) => b.hits - a.hits || b.score - a.score)
    .map(({ lesson }) => lesson);
}
