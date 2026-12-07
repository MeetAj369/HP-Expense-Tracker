import 'dotenv/config';
import { connectDB, disconnectDB } from '../config/db.js';
import { runSeedIfNeeded } from './seedData.js';

async function main() {
  try {
    await connectDB();
    const { demoUser, meetUser } = await runSeedIfNeeded();
    console.log(`[HP Seed] Seed completed cleanly for ${demoUser.email} & ${meetUser.email}`);
    await disconnectDB();
    process.exit(0);
  } catch (err) {
    console.error('[HP Seed] Error:', err);
    process.exit(1);
  }
}

main();
