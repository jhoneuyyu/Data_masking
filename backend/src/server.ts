import app from "./app";
import { connectDB } from "./config/db";
import logger from "./utils/logger";
import { User, UserStats } from "./modules/users/user.model";
import { v4 as uuidv4 } from "uuid";
import { hashPassword } from "./modules/users/user.service";

const PORT = process.env.PORT || 8000;

const seedDatabase = async () => {
  try {
    const userCount = await User.countDocuments();
    if (userCount === 0) {
      logger.info("Seeding database with mock user report data...");

      // John
      const johnId = uuidv4();
      await User.create({
        id: johnId,
        full_name: "John",
        email: "john@abc.com",
        password: hashPassword("password"),
        company_name: "ABC & Co",
        role: "User",
        is_active: true,
        created_at: new Date(),
      });
      await UserStats.create({
        user_id: johnId,
        login_count: 0,
        upload_count: 0,
        mask_count: 0,
        unmask_count: 0,
        download_count: 0,
      });

      // Priya
      const priyaId = uuidv4();
      await User.create({
        id: priyaId,
        full_name: "Priya",
        email: "priya@xyz.com",
        password: hashPassword("password"),
        company_name: "XYZ LLP",
        role: "User",
        is_active: true,
        created_at: new Date(),
      });
      await UserStats.create({
        user_id: priyaId,
        login_count: 0,
        upload_count: 0,
        mask_count: 0,
        unmask_count: 0,
        download_count: 0,
      });

      // Admin
      const adminId = uuidv4();
      await User.create({
        id: adminId,
        full_name: "Admin",
        email: "admin@admin.com",
        password: hashPassword("admin"),
        company_name: "SaaS Org",
        role: "Admin",
        is_active: true,
        created_at: new Date(),
      });
      await UserStats.create({
        user_id: adminId,
        login_count: 0,
        upload_count: 0,
        mask_count: 0,
        unmask_count: 0,
        download_count: 0,
      });

      logger.info("Database seeding complete.");
    }
  } catch (err) {
    logger.error(`Database seeding failed: ${err}`);
  }
};

const startServer = async () => {
  // Connect to DB
  await connectDB();

  // Seed DB
  await seedDatabase();

  // Start Listener
  const server = app.listen(PORT, () => {
    logger.info(`Server is running in ${process.env.NODE_ENV || "development"} mode on port ${PORT}`);
  });

  server.on("error", (err: any) => {
    if (err.code === "EADDRINUSE") {
      logger.error(`Port ${PORT} is already in use. Another server is likely running. Please check your active terminals or use a different PORT.`);
      process.exit(1);
    } else {
      logger.error(`Server error: ${err}`);
      process.exit(1);
    }
  });
};

startServer().catch((err) => {
  logger.error(`Failed to start server: ${err}`);
});
