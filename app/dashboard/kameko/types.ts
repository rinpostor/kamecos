export type DashboardTab =
  | "booking"
  | "jadwal"
  | "portofolio"
  | "paket"
  | "wallet"
  | "profil"
  | "ulasan"
  | "galeri"
  | "promosi";

export type DashboardProfile = {
  id: string;
  email: string;
  full_name: string;
  handle: string | null;
  city: string | null;
  bio: string | null;
  styles: string[];
  avatar_url: string | null;
  bank_name: string | null;
  bank_account_number: string | null;
  bank_account_name: string | null;
  is_verified: boolean;
  rating: number;
  review_count: number;
};

export type DashboardBooking = {
  id: string;
  status: string;
  payment_status: string | null;
  slot_date: string;
  start_time: string | null;
  end_time: string | null;
  brief: string | null;
  total_amount: number;
  kameko_payout: number | null;
  created_at: string;
  cosplayer_name: string;
  cosplayer_handle: string | null;
  package_name: string;
  progress_note: string | null;
  package_revisions: number | null;
};

export type DashboardReview = {
  id: string;
  booking_id: string;
  kameko_id: string;
  reviewer_id: string;
  rating: number;
  comment: string | null;
  reply: string | null;
  replied_at: string | null;
  created_at: string;
  cosplayer_name: string;
  cosplayer_handle: string | null;
};

export type DashboardGallery = {
  id: string;
  booking_id: string;
  kameko_id: string;
  cosplayer_id: string;
  image_url: string;
  is_edited: boolean;
  created_at: string;
};

export type DashboardReviewType = {
  id: string;
  booking_id: string;
  kameko_id: string;
  reviewer_id: string;
  rating: number;
  comment: string | null;
  reply: string | null;
  replied_at: string | null;
  created_at: string;
  cosplayer_name: string;
  cosplayer_handle: string | null;
};

export type DashboardGalleryType = {
  id: string;
  booking_id: string;
  kameko_id: string;
  cosplayer_id: string;
  image_url: string;
  signed_url?: string | null;
  is_edited: boolean;
  created_at: string;
};

export type DashboardAvailability = {
  id: string;
  slot_date: string;
  start_time: string;
  end_time: string;
  is_booked: boolean;
  note: string | null;
};

export type DashboardPortfolio = {
  id: string;
  title: string;
  image_url: string;
  genre: string;
  created_at: string;
};

export type DashboardPackage = {
  id: string;
  name: string;
  price: number | null;
  description: string | null;
  features: string[];
  duration_label: string | null;
  photo_count: number | null;
  edited_count: number | null;
  revisions: number | null;
};

export type DashboardWallet = {
  id: string;
  booking_id: string | null;
  amount: number;
  txn_type: string;
  status: string;
  description: string | null;
  created_at: string;
};

export type KamekoActionState = {
  status: "idle" | "success" | "error";
  message: string | null;
};

export const initialKamekoActionState: KamekoActionState = {
  status: "idle",
  message: null,
};

export type DashboardErrors = Partial<
  Record<
    | "profile"
    | "bookings"
    | "availability"
    | "portfolio"
    | "packages"
    | "wallet"
    | "ulasan"
    | "galeri",
    string
  >
>;

export type DashboardPromotion = {
  impressions: number;
  profileClicks: number;
  bookingsStarted: number;
  bookingsPaid: number;
  days: number;
  activeUntil: string | null;
  /**
   * Dihitung di server (waktu request). Client tidak boleh memanggil
   * Date.now() saat render karena nilai SSR dan hidrasi bisa berbeda ->
   * hydration mismatch pada badge status.
   */
  active: boolean;
};

export type DashboardData = {
  profile: DashboardProfile;
  bookings: DashboardBooking[];
  availability: DashboardAvailability[];
  portfolio: DashboardPortfolio[];
  packages: DashboardPackage[];
  wallet: DashboardWallet[];
  ulasan: DashboardReview[];
  galeri: DashboardGallery[];
  promosi: DashboardPromotion;
  errors: DashboardErrors;
};
