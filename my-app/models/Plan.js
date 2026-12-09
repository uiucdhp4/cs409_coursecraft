
const mongoose = require("mongoose");

// what a course looks like
const courseSchema = new mongoose.Schema(
  {
    id: { 
        type: String, 
        required: true 
    },
    code: {
        type: String,
        required: true 
    },
    title: { 
        type: String, 
        required: true 
    },
    creditHours: {
        type: String, 
        default: "" 
    },
  },
  { 
    _id: false
  }
);

// what a semester looks like
const semesterSchema = new mongoose.Schema(
  {
    id: { 
        type: String, 
        required: true 
    },
    academicYear: {
        type: String,
        required: true
    },
    term: {
        type: String,
        required: true
    },
    courses: {
      type: [courseSchema],
      default: [],
    },
  },
  { 
    _id: false
  }
);

// what a overall plan looks like
const planSchema = new mongoose.Schema(
  {
    uid: {
      type: String,
      required: true,
      unique: true,
    },
    name: {
      type: String,
      default: "CourseCraft Plan!",
    },
    semesters: {
      type: [semesterSchema],
      default: [],
    },
  },
  {
    timestamps: true
  }
);

module.exports = mongoose.model("Plan", planSchema);
