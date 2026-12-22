import express, { type Request, type Response, type NextFunction } from "express";
import { registerRoutes } from "../server/routes.js";

// Timestamped logger so function invocations are readable in Vercel runtime logs.
function log(message: string) {
  const time = new Date().toLocaleTimeString("en-US", {
    hour: "numeric",
    minute: "2-digit",
    second: "2-digit",
    hour12: true,
  });
  console.log(`${time} [express] ${message}`);
}

let appPromise: Promise<express.Express> | null = null;

async function buildApp(): Promise<express.Express> {
  const app = express();

  app.use(express.json());
  app.use(express.urlencoded({ extended: false }));

  app.use((req, res, next) => {
    const start = Date.now();
    const path = req.path;
    res.on("finish", () => {
      if (path.startsWith("/api")) {
        log(`${req.method} ${path} ${res.statusCode} in ${Date.now() - start}ms`);
      }
    });
    next();
  });

  await registerRoutes(app);

  // Unmatched API routes return JSON instead of falling through to HTML.
  app.use("/api", (_req: Request, res: Response) => {
    res.status(404).json({ error: "API endpoint not found" });
  });

  app.use((err: any, _req: Request, res: Response, _next: NextFunction) => {
    const status = err.status || err.statusCode || 500;
    res.status(status).json({ message: err.message || "Internal Server Error" });
  });

  return app;
}

/**
 * Vercel serverless entry.
 *
 * Outside Next.js, Vercel compiles `api/[...slug].ts` to a single-segment
 * route, so nested paths like `/api/search/topics` never reach the function.
 * Instead we expose one function at `/api` and let a `vercel.json` rewrite
 * (`/api/(.*)` -> `/api`) forward every API path here. Vercel preserves the
 * original request URL, so the Express router (which registers full `/api/...`
 * paths) matches as it does in development.
 */
export default async function handler(req: any, res: any) {
  if (!appPromise) {
    appPromise = buildApp();
  }
  const app = await appPromise;
  return app(req, res);
}
