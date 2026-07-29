import express from "express";
import cors from "cors";
import helmet from "helmet";
import mongoSanitize from "express-mongo-sanitize";
import rateLimit from "express-rate-limit";

import userRoutes from "./modules/users/user.routes";
import logRoutes from "./modules/logs/log.routes";
import maskingRoutes from "./modules/masking/masking.routes";
import unmaskingRoutes from "./modules/masking/unmasking.routes";
import { errorHandler } from "./middleware/errorHandler";

const app = express();

// Security Middlewares
app.use(helmet());

// Cross Origin Resource Sharing - allow all origins as per original setup
app.use(
  cors({
    origin: "*",
    credentials: true,
    methods: ["GET", "POST", "PUT", "DELETE", "OPTIONS"],
    allowedHeaders: ["Content-Type", "Authorization", "x-user-email"],
    exposedHeaders: ["X-Mapping-Uuid"],
  })
);

// Body Parsers
app.use(express.json({ limit: "50mb" }));
app.use(express.urlencoded({ extended: true, limit: "50mb" }));

// Prevent NoSQL query injection
app.use(mongoSanitize());

// Rate Limiting
const limiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 1000, // Limit each IP to 1000 requests per window
  message: "Too many requests from this IP, please try again after 15 minutes",
});
app.use(limiter);

// Routes
app.use("/", userRoutes);
app.use("/", logRoutes);
app.use("/masking", maskingRoutes);
app.use("/unmasking", unmaskingRoutes);

// Error Handling
app.use(errorHandler);

export default app;
