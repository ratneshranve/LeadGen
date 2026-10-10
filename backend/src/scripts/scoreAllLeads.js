require("dotenv").config({ path: require("path").join(__dirname, "../../.env") });
const connectDB = require("../../config/db");
const Lead = require("../models/Lead.model");
const mlScoringService = require("../services/mlScoring.service");
const logger = require("../utils/logger");

async function scoreAll() {
  try {
    await connectDB();
    const leads = await Lead.find({ isDeleted: false });
    console.log(`Found ${leads.length} leads in database. Starting ML scoring...`);

    let scoredCount = 0;
    for (const lead of leads) {
      const res = await mlScoringService.scoreLead(lead._id);
      if (res) {
        console.log(`✅ [${lead.name}] scored: ${res.score}/100 (${res.priority} priority)`);
        scoredCount++;
      } else {
        console.log(`⚠️ [${lead.name}] scoring returned null (check ML service)`);
      }
    }

    console.log(`\n🎉 Successfully scored ${scoredCount}/${leads.length} leads!`);
    process.exit(0);
  } catch (err) {
    console.error("Error scoring leads:", err);
    process.exit(1);
  }
}

scoreAll();
