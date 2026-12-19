// Entry point: connect to the database, then start listening.
import { env } from "./config/env.js";
import { connectDatabase } from "./config/db.js";
import app from "./app.js";

try {
  await connectDatabase();
  app.listen(env.PORT, () => {
    console.log(`API running on http://localhost:${env.PORT}`);
  });
} catch (error) {
  console.error("Could not start the server:", error);
  process.exit(1);
}
