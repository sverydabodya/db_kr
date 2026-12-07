import fs from "fs";
import path from "path";
import { Request, Response } from "express";
import { RamRepository } from "../repositories/ramRepository";
import { redisClient } from "../config/redis";
import { ElasticService } from "../services/elasticService";
import { sanitizeExtraFeatures } from "../utils/featureValidator";
import { pool } from "../config/db";

export class RamController {
  private ramRepo: RamRepository;
  private readonly CACHE_PREFIX = "rams_page";
  private elasticService: ElasticService;

  constructor(ramRepo: RamRepository) {
    this.ramRepo = ramRepo;
    this.elasticService = new ElasticService();
  }

  private async getFromCache<T>(key: string): Promise<T | null> {
    if (!redisClient.isReady) return null;
    try {
      const cached = await redisClient.get(key);
      return cached ? (JSON.parse(cached) as T) : null;
    } catch (err: any) {
      console.warn(`[Redis fallback GET] ${key}:`, err.message);
      return null;
    }
  }

  private async setToCache(
    key: string,
    value: unknown,
    ttlSeconds = 3600,
  ): Promise<void> {
    if (!redisClient.isReady) return;
    try {
      await redisClient.setEx(key, ttlSeconds, JSON.stringify(value));
    } catch (err: any) {
      console.warn(`[Redis fallback SET] ${key}:`, err.message);
    }
  }

  private async clearCache(): Promise<void> {
    if (!redisClient.isReady) return;
    try {
      await redisClient.flushDb();
    } catch (err: any) {
      console.warn("[Redis fallback FLUSH]:", err.message);
    }
  }

  getAll = async (req: Request, res: Response): Promise<void> => {
    try {
      const page = Math.max(1, Number(req.query.page) || 1);
      const limit = Math.min(1000, Math.max(1, Number(req.query.limit) || 12));

      const hasFilters = Object.keys(req.query).some(
        (key) =>
          key !== "page" &&
          key !== "limit" &&
          req.query[key] !== undefined &&
          req.query[key] !== "",
      );

      if (hasFilters) {
        const models = await this.elasticService.searchWithFilters({
          ...req.query,
          page,
          limit,
        });
        res.status(200).json(models);
        return;
      }

      const cacheKey = `${this.CACHE_PREFIX}_${page}_limit_${limit}`;

      const cachedData = await this.getFromCache(cacheKey);
      if (cachedData) {
        res.status(200).json(cachedData);
        return;
      }

      const data = await this.ramRepo.findPaginated(page, limit);

      await this.setToCache(cacheKey, data, 3600);

      res.status(200).json(data);
    } catch (error: any) {
      res.status(500).json({ error: error.message });
    }
  };

  getById = async (req: Request, res: Response) => {
    try {
      const id = Number(req.params.id);

      if (!Number.isInteger(id) || id <= 0) {
        res.status(400).json({ error: "Невалідний ID моделі" });
        return;
      }

      const data = await this.ramRepo.findById(id);

      if (!data) {
        res.status(404).json({ error: "Модель ОЗП не знайдено" });
        return;
      }

      res.status(200).json(data);
    } catch (error: any) {
      res.status(500).json({ error: error.message });
    }
  };

  getKeys = async (req: Request, res: Response) => {
    try {
      const keys = await this.ramRepo.getExtraFeatureKeys();
      res.status(200).json(keys);
    } catch (error: any) {
      res.status(500).json({ error: error.message });
    }
  };

  create = async (req: Request, res: Response) => {
    try {
      const data = req.body;
      const modelName =
        typeof data.model_name === "string" ? data.model_name.trim() : "";

      if (
        !data.manufacturer_id ||
        !data.type_id ||
        !data.form_factor_id ||
        !modelName ||
        data.capacity_gb === undefined ||
        data.frequency_mhz === undefined
      ) {
        res
          .status(400)
          .json({ error: "Бракує обов'язкових технічних характеристик" });
        return;
      }

      const capacity = Number(data.capacity_gb);
      const frequency = Number(data.frequency_mhz);
      const casLatency =
        data.cas_latency !== undefined &&
        data.cas_latency !== null &&
        data.cas_latency !== ""
          ? Number(data.cas_latency)
          : null;

      if (isNaN(capacity) || capacity <= 0 || capacity > 4096) {
        res
          .status(400)
          .json({ error: "Об'єм пам'яті має бути в межах від 1 до 4096 ГБ" });
        return;
      }

      if (isNaN(frequency) || frequency < 100 || frequency > 20000) {
        res.status(400).json({
          error: "Тактова частота має бути в межах від 100 до 20000 МГц",
        });
        return;
      }

      if (
        casLatency !== null &&
        (isNaN(casLatency) || casLatency <= 0 || casLatency > 200)
      ) {
        res
          .status(400)
          .json({ error: "CAS Latency (CL) має бути числом від 1 до 200" });
        return;
      }

      data.model_name = modelName;
      data.capacity_gb = capacity;
      data.frequency_mhz = frequency;
      data.cas_latency = casLatency;
      data.extra_features = await sanitizeExtraFeatures(data.extra_features);

      const newRam = await this.ramRepo.create(data);

      await this.clearCache();

      const fullRam = await this.ramRepo.findById(newRam.ram_id);
      if (fullRam) {
        await this.elasticService.addOrUpdateDocument(fullRam);
      }

      res.status(201).json(newRam);
    } catch (error: any) {
      if (error.code === "23503") {
        res.status(400).json({
          error:
            "Вказано неіснуючий виробник, тип пам'яті або форм-фактор",
        });
        return;
      }
      if (error.code === "23514" || error.code === "22003") {
        res.status(400).json({
          error: "Некоректні числові або текстові параметри моделі ОЗП",
        });
        return;
      }
      res.status(500).json({ error: error.message });
    }
  };

  update = async (req: Request, res: Response) => {
    try {
      const id = Number(req.params.id);
      const data = req.body;

      if (!Number.isInteger(id) || id <= 0) {
        res.status(400).json({ error: "Невалідний ID моделі" });
        return;
      }

      const existingRam = await this.ramRepo.findById(id);

      if (!existingRam) {
        res.status(404).json({ error: "Модель ОЗП не знайдено" });
        return;
      }

      if (data.model_name !== undefined) {
        const trimmedName =
          typeof data.model_name === "string" ? data.model_name.trim() : "";
        if (!trimmedName) {
          res.status(400).json({ error: "Назва моделі не може бути порожньою" });
          return;
        }
        data.model_name = trimmedName;
      }

      if (data.capacity_gb !== undefined) {
        const capacity = Number(data.capacity_gb);
        if (isNaN(capacity) || capacity <= 0 || capacity > 4096) {
          res.status(400).json({
            error: "Об'єм пам'яті має бути в межах від 1 до 4096 ГБ",
          });
          return;
        }
        data.capacity_gb = capacity;
      }

      if (data.frequency_mhz !== undefined) {
        const frequency = Number(data.frequency_mhz);
        if (isNaN(frequency) || frequency < 100 || frequency > 20000) {
          res.status(400).json({
            error: "Тактова частота має бути в межах від 100 до 20000 МГц",
          });
          return;
        }
        data.frequency_mhz = frequency;
      }

      if (data.cas_latency !== undefined) {
              if (data.cas_latency === null || data.cas_latency === "") {
                data.cas_latency = null;
              } else {
                const casLatency = Number(data.cas_latency);
                if (isNaN(casLatency) || casLatency <= 0 || casLatency > 200) {
                  res
                    .status(400)
                    .json({ error: "CAS Latency (CL) має бути числом від 1 до 200" });
                  return;
                }
                data.cas_latency = casLatency;
              }
            }

      data.extra_features = await sanitizeExtraFeatures(data.extra_features);

      const updatedRam = await this.ramRepo.update(id, data);

      await this.clearCache();

      const fullRam = await this.ramRepo.findById(id);
      if (fullRam) {
        await this.elasticService.addOrUpdateDocument(fullRam);
      }

      res.status(200).json(updatedRam);
    } catch (error: any) {
      if (error.code === "23503") {
        res.status(400).json({
          error:
            "Вказано неіснуючий виробник, тип пам'яті або форм-фактор",
        });
        return;
      }
      if (error.code === "23514" || error.code === "22003") {
        res.status(400).json({
          error: "Некоректні числові або текстові параметри моделі ОЗП",
        });
        return;
      }
      res.status(500).json({ error: error.message });
    }
  };

  delete = async (req: Request, res: Response) => {
    try {
      const id = Number(req.params.id);

      if (!Number.isInteger(id) || id <= 0) {
        res.status(400).json({ error: "Невалідний ID моделі" });
        return;
      }

      const existingRam = await this.ramRepo.findById(id);

      if (!existingRam) {
        res.status(404).json({ error: "Модель ОЗП не знайдено" });
        return;
      }

      const success = await this.ramRepo.delete(id);

      await this.clearCache();

      if (success) {
        await this.elasticService.deleteDocument(id);

        if (existingRam.image_url) {
          try {
            const relativeFilePath = existingRam.image_url.replace(
              "/uploads/",
              "",
            );

            const uploadDir =
              process.env.UPLOAD_DIR || path.join(__dirname, "../uploads");

            const fullPath = path.join(uploadDir, relativeFilePath);

            if (fs.existsSync(fullPath)) {
              fs.unlinkSync(fullPath);
              console.log(`Файл ${fullPath} успішно видалено.`);
            }
          } catch (fileErr) {
            console.error("Помилка при фізичному видаленні фото:", fileErr);
          }
        }
      }

      res
        .status(200)
        .json({ success: true, message: "Модель та її фото успішно видалено" });
    } catch (error: any) {
      res.status(500).json({ error: error.message });
    }
  };

  getFeatureDefinitions = async (req: Request, res: Response) => {
    try {
      const result = await pool.query(
        "SELECT * FROM feature_definitions ORDER BY feature_name",
      );
      res.json(result.rows);
    } catch (error: any) {
      res.status(500).json({ error: error.message });
    }
  };
}
