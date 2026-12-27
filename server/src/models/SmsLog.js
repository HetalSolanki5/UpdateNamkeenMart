import mongoose from 'mongoose';

const smsLogSchema = new mongoose.Schema(
  {
    sentBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true
    },
    message: {
      type: String,
      required: true,
      trim: true
    },
    recipientCount: {
      type: Number,
      required: true,
      min: 0
    },
    mode: {
      type: String,
      enum: ['test', 'live'],
      default: 'test'
    },
    status: {
      type: String,
      enum: ['simulated (test mode)', 'accepted by gateway', 'partial', 'failed'],
      required: true
    },
    providerResponse: {
      type: mongoose.Schema.Types.Mixed
    }
  },
  { timestamps: true }
);

export default mongoose.model('SmsLog', smsLogSchema);
