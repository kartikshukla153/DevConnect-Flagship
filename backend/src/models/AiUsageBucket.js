import mongoose from "mongoose";

const aiUsageBucketSchema = new mongoose.Schema(
  {
    key: {
      type: String,
      required: true,
      unique: true,
      maxlength: 120,
    },
    count: {
      type: Number,
      required: true,
      default: 0,
      min: 0,
    },
    expiresAt: {
      type: Date,
      required: true,
    },
  },
  {
    versionKey: false,
    timestamps: false,
  }
);

aiUsageBucketSchema.index(
  { expiresAt: 1 },
  { expireAfterSeconds: 0, name: "ttl_ai_usage_buckets" }
);

export default mongoose.model("AiUsageBucket", aiUsageBucketSchema);
