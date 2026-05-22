import "./setup-env";
import express, { type Express } from "express";
import type { Server } from "http";
import { registerRoutes } from "../../server/routes";

export async function buildTestApp(): Promise<{ app: Express; server: Server }> {
  const app = express();
  app.use(express.json());
  app.use(express.urlencoded({ extended: false }));

  const server = registerRoutes(app);

  app.use((err: any, _req: any, res: any, _next: any) => {
    const status = err.status || err.statusCode || 500;
    res.status(status).json({ message: err.message || "Internal Server Error" });
  });

  return { app, server };
}
