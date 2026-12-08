import {
  ChartNoAxesColumn,
  ClipboardList,
  Film,
  CreditCard,
  LayoutDashboard,
  MessageSquare,
  QrCode,
  ReceiptText,
  Settings,
  Sparkles,
  Store,
  Table2,
  Users,
  Utensils,
  type LucideIcon,
} from "lucide-react";

type Page = {
  label: string;
  path: string;
  Icon: LucideIcon;
  description: string;
  owner?: boolean;
  customHeading?: boolean;
};
type Group = { label: string; pages: Page[] };

export const workspaceNavigation: Group[] = [
  {
    label: "Service",
    pages: [
      {
        label: "Overview",
        path: "/dashboard",
        Icon: LayoutDashboard,
        description: "Guest feedback and activity across your branches.",
      },
      {
        label: "Table service",
        path: "/dashboard/service",
        Icon: Table2,
        description: "Manage table visits, shared checks, and guest requests.",
      },
      {
        label: "Kitchen",
        path: "/dashboard/kitchen",
        Icon: ClipboardList,
        description: "Follow active tickets from arrival to service.",
      },
      {
        label: "Order history",
        path: "/dashboard/orders",
        Icon: ReceiptText,
        description: "Find past orders, timelines, and printable slips.",
      },
      {
        label: "Shift replay",
        path: "/dashboard/replay",
        Icon: Film,
        description: "See when tickets arrived and where they spent time during service.",
      },
      {
        label: "Menu",
        path: "/dashboard/menu",
        Icon: Utensils,
        description: "Manage your catalog, branch prices, and availability.",
        owner: true,
      },
      {
        label: "Tables & QR",
        path: "/dashboard/tables",
        Icon: QrCode,
        description: "Set up tables and print codes for guest ordering.",
      },
    ],
  },
  {
    label: "Guest experience",
    pages: [
      {
        label: "Feedback",
        path: "/dashboard/feedback",
        Icon: MessageSquare,
        description: "Read responses and follow up on guest concerns.",
      },
      {
        label: "Dish performance",
        path: "/dashboard/dishes",
        Icon: ChartNoAxesColumn,
        description: "See what sells, how tickets move, and what guests say about each dish.",
      },
      {
        label: "AI insights",
        path: "/dashboard/insights",
        Icon: Sparkles,
        description: "Find recurring themes in guest feedback.",
      },
    ],
  },
  {
    label: "Workspace",
    pages: [
      {
        label: "Restaurants",
        path: "/dashboard/restaurants",
        Icon: Store,
        description: "Manage restaurants, branches, and guest branding.",
        customHeading: true,
      },
      {
        label: "Staff & service",
        path: "/dashboard/staff",
        Icon: Users,
        description: "Set up waiter accounts and review service activity.",
        owner: true,
      },
      {
        label: "Managers",
        path: "/dashboard/managers",
        Icon: Users,
        description: "Control manager access by branch.",
        owner: true,
      },
      {
        label: "Subscription",
        path: "/dashboard/billing",
        Icon: CreditCard,
        description: "Manage your plan, allowances, and payment activity.",
        owner: true,
      },
      {
        label: "Settings",
        path: "/dashboard/settings",
        Icon: Settings,
        description: "Update your account details and password.",
      },
    ],
  },
];

export function currentWorkspacePage(path: string) {
  return workspaceNavigation.flatMap((group) => group.pages).find((page) => page.path === path);
}
