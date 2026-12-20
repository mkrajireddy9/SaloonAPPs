export const salonActions = {
  withdraw: {
    label: "Withdraw registration",
    description: "Permanently delete your unapproved application, login and pending salon. This cannot be undone.",
    button: "Delete registration",
  },
  transfer: {
    label: "Transfer salon and delete my account",
    description: "The new owner will receive a 24-hour invitation. Once accepted, your login and personal profile will be deleted. Salon bookings, staff and business records stay with the salon.",
    button: "Invite new owner",
  },
  "cancel-transfer": {
    label: "Cancel a transfer invitation",
    description: "Invalidate any outstanding invitation and keep your login and ownership.",
    button: "Keep my account",
  },
};
export type SalonAction = keyof typeof salonActions;
export const actionKeys = Object.keys(salonActions) as SalonAction[];
