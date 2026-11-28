import mongoose from 'mongoose';

// Sprint 42: one browser/device that agreed to receive Web Push for an
// admin. The endpoint is the unique identity of a subscription (Chrome,
// Firefox and Safari each mint their own), so subscribing twice on the same
// device updates the row instead of piling duplicates up.
//
// The keys are the client's public encryption material (p256dh + auth) -
// they are meant to be stored server-side; the private half never leaves
// the browser. Nothing here is a credential for our own API.
const pushSubscriptionSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    endpoint: { type: String, required: true, unique: true },
    keys: {
      p256dh: { type: String, required: true },
      auth: { type: String, required: true },
    },
    userAgent: { type: String, maxlength: 300 },
    lastSeenAt: { type: Date, default: Date.now },
  },
  { timestamps: true }
);

pushSubscriptionSchema.index({ user: 1 });

export default mongoose.model('PushSubscription', pushSubscriptionSchema);
