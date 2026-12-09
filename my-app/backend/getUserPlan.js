
const Plan = require("../models/Plan");

module.exports = async function (req, res) {
  try {
    const uid = req.user.uid;
    let plan = await Plan.findOne({uid});

    if (!plan) {
      plan = await Plan.create({
        uid,
        name: "My Academic Plan",
        semesters: [],
      });
    }

    res.status(200).json(plan);
  } catch (err) {
    console.error("Error fetching user plan:", err);
    res.status(500).json({message: "Could not fetch academic plan.",});
  }
};
