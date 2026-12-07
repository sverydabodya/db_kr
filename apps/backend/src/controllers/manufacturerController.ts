import { Request, Response } from "express";
import { ManufacturerRepository } from "../repositories/manufacturerRepository";
import { redisClient } from "../config/redis";
import { ElasticService } from "../services/elasticService";

export class ManufacturerController {
  private manufacturerRepo: ManufacturerRepository;
  private elasticService: ElasticService;
  private readonly CACHE_KEY = "manufacturers_all";

  constructor(manufacturerRepo: ManufacturerRepository) {
    this.manufacturerRepo = manufacturerRepo;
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
      await redisClient.del(this.CACHE_KEY);
      await redisClient.flushDb();
    } catch (err: any) {
      console.warn("[Redis fallback CLEAR]:", err.message);
    }
  }

  getAll = async (req: Request, res: Response) => {
    try {
      const cachedData = await this.getFromCache(this.CACHE_KEY);

      if (cachedData) {
        res.status(200).json(cachedData);
        return;
      }

      const data = await this.manufacturerRepo.findAll();

      await this.setToCache(this.CACHE_KEY, data, 3600);

      res.status(200).json(data);
    } catch (error: any) {
      res.status(500).json({ error: error.message });
    }
  };

  getById = async (req: Request, res: Response) => {
    try {
      const id = Number(req.params.id);

      if (!Number.isInteger(id) || id <= 0) {
        res.status(400).json({ error: "Невалідний ID виробника" });
        return;
      }

      const data = await this.manufacturerRepo.findById(id);

      if (!data) {
        res.status(404).json({ error: "Виробника не знайдено" });
        return;
      }

      res.status(200).json(data);
    } catch (error: any) {
      res.status(500).json({ error: error.message });
    }
  };

  create = async (req: Request, res: Response) => {
    try {
      const data = req.body;
      const name = typeof data.name === "string" ? data.name.trim() : "";

      if (!name) {
        res
          .status(400)
          .json({ error: "Назва виробника (name) є обов'язковою" });
        return;
      }

      const newManufacturer = await this.manufacturerRepo.create({
        ...data,
        name,
      });

      await this.clearCache();

      res.status(201).json(newManufacturer);
    } catch (error: any) {
      if (error.code === "23505") {
        res.status(409).json({ error: "Виробник з такою назвою вже існує" });
        return;
      }
      if (error.code === "23514") {
        res.status(400).json({ error: "Некоректні дані виробника" });
        return;
      }
      res.status(500).json({ error: error.message });
    }
  };

  update = async (req: Request, res: Response) => {
    try {
      const id = Number(req.params.id);
      const data = { ...req.body };

      if (!Number.isInteger(id) || id <= 0) {
        res.status(400).json({ error: "Невалідний ID виробника" });
        return;
      }

      if (data.name !== undefined) {
        const trimmedName =
          typeof data.name === "string" ? data.name.trim() : "";
        if (!trimmedName) {
          res
            .status(400)
            .json({ error: "Назва виробника не може бути порожньою" });
          return;
        }
        data.name = trimmedName;
      }

      const existingManufacturer = await this.manufacturerRepo.findById(id);

      if (!existingManufacturer) {
        res.status(404).json({ error: "Виробника не знайдено" });
        return;
      }

      const updatedManufacturer = await this.manufacturerRepo.update(id, data);

      if (data.name && updatedManufacturer) {
        await this.elasticService.updateVendorInElastic(
          id,
          updatedManufacturer.name,
        );
      }

      await this.clearCache();

      res.status(200).json(updatedManufacturer);
    } catch (error: any) {
      if (error.code === "23505") {
        res.status(409).json({ error: "Виробник з такою назвою вже існує" });
        return;
      }
      if (error.code === "23514") {
        res.status(400).json({ error: "Некоректні дані виробника" });
        return;
      }
      res.status(500).json({ error: error.message });
    }
  };

  delete = async (req: Request, res: Response) => {
    try {
      const id = Number(req.params.id);

      if (!Number.isInteger(id) || id <= 0) {
        res.status(400).json({ error: "Невалідний ID виробника" });
        return;
      }

      const existingManufacturer = await this.manufacturerRepo.findById(id);

      if (!existingManufacturer) {
        res.status(404).json({ error: "Виробника не знайдено" });
        return;
      }

      const success = await this.manufacturerRepo.delete(id);

      if (success) {
        await this.elasticService.deleteByManufacturerId(id);
        await this.clearCache();
      }

      res.status(200).json({ success });
    } catch (error: any) {
      if (error.code === "23503") {
        res.status(409).json({
          error:
            "Неможливо видалити виробника, оскільки до нього прив'язані моделі ОЗП у каталозі.",
        });
        return;
      }
      res.status(500).json({ error: error.message });
    }
  };
}