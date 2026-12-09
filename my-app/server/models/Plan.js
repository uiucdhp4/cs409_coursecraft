import mongoose from "mongoose";

const planCourseSchema = new mongoose.Schema(
  {
    id: { type: String, required: true, trim: true },
    code: { type: String, required: true, trim: true },
    title: { type: String, required: true, trim: true },
    creditHours: { type: String, default: "" },
  },
  { _id: false }
);

const semesterSchema = new mongoose.Schema(
  {
    id: { type: String, required: true, trim: true },
    academicYear: { type: String, required: true, trim: true },
    term: { type: String, required: true, trim: true },
    courses: { type: [planCourseSchema], default: [] },
  },
  { _id: false }
);

const planSchema = new mongoose.Schema(
  {
    firebaseUid: {
      type: String,
      required: true,
      unique: true,
      index: true,
      trim: true,
    },
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      unique: true,
    },
    name: {
      type: String,
      required: true,
      trim: true,
      default: "My Academic Plan",
    },
    semesters: {
      type: [semesterSchema],
      required: true,
    },
  },
  { timestamps: true }
);

export const Plan = mongoose.models.Plan || mongoose.model("Plan", planSchema);
