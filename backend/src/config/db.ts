import mongoose from "mongoose";
import logger from "../utils/logger";
import dotenv from "dotenv";

dotenv.config();

const MONGODB_URI = process.env.MONGODB_URI || "mongodb://localhost:27017/data_masking";

export const connectDB = async (): Promise<void> => {
  try {
    mongoose.connection.on("connected", () => {
      logger.info("MongoDB connected successfully.");
    });

    mongoose.connection.on("error", (err) => {
      logger.error(`MongoDB connection error: ${err}`);
    });

    mongoose.connection.on("disconnected", () => {
      logger.warn("MongoDB disconnected.");
    });

    await mongoose.connect(MONGODB_URI);
  } catch (error) {
    logger.error(`Failed to connect to MongoDB: ${error}`);
    process.exit(1);
  }
};

export const disconnectDB = async (): Promise<void> => {
  await mongoose.disconnect();
};
