export const PROVINCES = [
  ["AB", "Alberta"],
  ["BC", "British Columbia"],
  ["MB", "Manitoba"],
  ["NB", "New Brunswick"],
  ["NL", "Newfoundland and Labrador"],
  ["NS", "Nova Scotia"],
  ["NT", "Northwest Territories"],
  ["NU", "Nunavut"],
  ["ON", "Ontario"],
  ["PE", "Prince Edward Island"],
  ["QC", "Quebec"],
  ["SK", "Saskatchewan"],
  ["YT", "Yukon"],
] as const;

export const COMPANY_TYPES = [
  ["logistics", "Logistics"],
  ["trucking", "Trucking"],
  ["utilities", "Utilities"],
  ["car_dealer", "Car dealer"],
  ["private", "Private (one-off move)"],
  ["other", "Other"],
] as const;

export const VEHICLE_TIERS = [
  [3, "Tier 3 – Light (cars, pickups, vans)"],
  [2, "Tier 2 – Medium/Heavy (cube vans, small trucks)"],
  [1, "Tier 1 – Heavy (diesel trucks, tractors, line trucks)"],
] as const;

export const LICENCE_CLASSES = ["G", "G2", "D", "DZ", "AZ", "A", "B", "C", "E", "F", "M", "Other"];

/** Same checklist the drivers fill in today (from the Inspections table). */
export const INSPECTION_CHECKLIST = [
  "Brake System",
  "Seat Belt & Drivers Seat",
  "Horn",
  "Dashboard Lights & Gauges",
  "Wipers & Washer Fluid",
  "Heater / Defroster Vents",
  "Frame & Cargo Body All Around",
  "Exhaust System",
  "Glass & Mirrors",
  "Wheel Hubs & Fasteners",
  "Tires & Rims",
  "Front & Rear Lights & 4 Way Flashers",
  "Steering System",
  "Windshield & Windows",
];

export const FUEL_LEVELS = ["Empty", "1/4", "1/2", "3/4", "Full"];

/** Every text message the app can send. Admin turns each on or off. */
export const SMS_EVENTS = {
  new_job_posted: { label: "New job posted (to approved drivers in the pickup province)", default: true },
  new_bid: { label: "New bid on a job (to the customer)", default: true },
  bid_accepted: { label: "Your bid was accepted (to the driver)", default: true },
  bid_not_selected: { label: "Another bid was chosen (to other bidders)", default: false },
  job_paid: { label: "Payment received, job is confirmed (to driver and customer)", default: true },
  pickup_completed: { label: "Vehicle picked up (to the customer)", default: true },
  dropoff_completed: { label: "Vehicle delivered (to the customer and admin)", default: true },
  delivery_confirmed: { label: "Delivery confirmed and payout sent (to driver and customer)", default: true },
  job_cancelled: { label: "Job cancelled (to the customer and assigned driver)", default: true },
  dispute_opened: { label: "Dispute opened (to admin)", default: true },
  dispute_resolved: { label: "Dispute resolved (to customer and driver)", default: true },
  driver_registration_submitted: { label: "Driver finished registration (to admin)", default: true },
  driver_approved: { label: "Driver approved (to the driver)", default: true },
} as const;

export type SmsEvent = keyof typeof SMS_EVENTS;

export const JOB_STATUS_LABELS: Record<string, string> = {
  open: "Open for bids",
  awaiting_payment: "Awaiting payment",
  assigned: "Driver assigned",
  in_transit: "In transit",
  delivered: "Delivered – awaiting confirmation",
  completed: "Completed",
  disputed: "Disputed",
  cancelled: "Cancelled",
};

export const DRIVER_STATUS_LABELS: Record<string, string> = {
  pending_registration: "Registration not finished",
  pending_review: "Waiting for approval",
  approved: "Approved",
  rejected: "Rejected",
  suspended: "Suspended",
};
