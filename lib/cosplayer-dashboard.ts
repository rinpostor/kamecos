export type CosplayerDashboardProfile = {
  id: string;
  email: string;
  full_name: string;
  handle: string | null;
  avatar_url: string | null;
  city: string | null;
  bio: string | null;
};

export type CosplayerDashboardBooking = {
  id: string;
  kameko_id: string;
  kameko_name: string;
  kameko_handle: string | null;
  package_name: string;
  slot_date: string;
  start_time: string | null;
  end_time: string | null;
  total_amount: number;
  status: string;
  created_at: string;
};

export type CosplayerDashboardPayment = {
  id: string;
  booking_id: string;
  payment_type: string;
  amount: number;
  status: string;
  gateway: string | null;
  gateway_ref: string | null;
  created_at: string;
};

export type CosplayerDashboardReview = {
  id: string;
  booking_id: string;
  kameko_id: string;
  kameko_name: string;
  kameko_handle: string | null;
  slot_date: string | null;
  rating: number;
  comment: string | null;
  created_at: string;
  reply: string | null;
  replied_at: string | null;
};

export type CosplayerDashboardGalleryItem = {
  id: string;
  booking_id: string;
  image_url: string;
  signed_url?: string | null;
  is_edited: boolean;
  created_at: string;
  expired?: boolean;
};

export type CosplayerDashboardBookingProgress = {
  booking_id: string;
  progress_note: string | null;
};

export type CosplayerDashboardPortfolioItem = {
  id: string;
  title: string;
  image_url: string;
  character_name: string | null;
  created_at: string;
  is_pinned?: boolean;
};

export type DashboardActionState = {
  status: "idle" | "success" | "error";
  message: string | null;
};

export const initialDashboardActionState: DashboardActionState = {
  status: "idle",
  message: null,
};
