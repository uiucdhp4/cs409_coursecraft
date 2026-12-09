import "dotenv/config";
import mongoose from "mongoose";
import { createApp } from "./server/createApp.js";
import { initializeFirebaseAdmin } from "./server/firebaseAdmin.js";

const port = Number(process.env.PORT) || 3000;

async function start() {
  if (!process.env.MONGODB_URI) {
    throw new Error("Missing MONGODB_URI environment variable.");
  }

  initializeFirebaseAdmin();

  await mongoose.connect(process.env.MONGODB_URI);

  const app = createApp();
  app.listen(port, () => {
    console.log(`Server running on port ${port}`);
  });
}

start().catch((err) => {
  console.error("Failed to start server:", err.message);
  process.exit(1);
});
