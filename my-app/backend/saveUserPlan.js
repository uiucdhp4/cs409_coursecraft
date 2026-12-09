
const Plan = require("../models/Plan");

module.exports = async function (req, res) {
  try {
    const uid = req.user.uid;
    const { name, semesters } = req.body;

    if (!Array.isArray(semesters)) {
      return res.status(400).json({
        message: "Invalid academic plan.",
      });
    }

    const plan = await Plan.findOneAndUpdate(
      { uid },
      {
        $set: {
          name: name,
          semesters,
        },
      },
      {
        new: true,
        upsert: true,
        runValidators: true,
      }
    );

    res.status(200).json(plan);
  } catch (err) {
    console.error("Error saving user plan:", err);
    res.status(500).json({
      message: "Could not save academic plan.",
    });
  }
};
