export const statuses = {
  NEW: "New",
  IN_REVIEW: "In review",
  IN_PROGRESS: "In progress",
  RESOLVED: "Resolved",
} as const;
export type FeedbackRow = {
  id: string;
  rating: number;
  comment: string | null;
  customer_name: string | null;
  phone: string | null;
  language: string;
  created_at: string;
  table_label: string;
  review_status: keyof typeof statuses;
  internal_note: string;
  version: number;
  branch_id: string;
  branch_name: string;
  restaurant_name: string;
  food_rating: number | null;
  environment_rating: number | null;
  staff_rating: number | null;
  overall_rating: number | null;
  waiter_rating: number | null;
  waiter_name: string | null;
};
export type FeedbackPage = {
  content: FeedbackRow[];
  page: number;
  size: number;
  totalElements: number;
  totalPages: number;
};
