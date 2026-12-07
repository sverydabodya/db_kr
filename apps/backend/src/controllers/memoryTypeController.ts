import { Request, Response } from "express";
import { MemoryTypeRepository } from "../repositories/memoryTypeRepository";
import { redisClient } from "../config/redis";
import { ElasticService } from "../services/elasticService";

export class MemoryTypeController {
  private memoryTypeRepo: MemoryTypeRepository;
  private elasticService: ElasticService;
  private readonly CACHE_KEY = "memoryTypes_all";

  constructor(memoryTypeRepo: MemoryTypeRepository) {
    this.memoryTypeRepo = memoryTypeRepo;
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

      const data = await this.memoryTypeRepo.findAll();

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
        res.status(400).json({ error: "Невалідний ID типу пам'яті" });
        return;
      }

      const data = await this.memoryTypeRepo.findById(id);

      if (!data) {
        res.status(404).json({ error: "Тип пам'яті не знайдено" });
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
      const typeName =
        typeof data.type_name === "string" ? data.type_name.trim() : "";

      if (
        !typeName ||
        data.default_voltage === undefined ||
        data.default_voltage === ""
      ) {
        res.status(400).json({
          error:
            "Назва типу (type_name) та базова напруга (default_voltage) є обов'язковими",
        });
        return;
      }

      const voltage = Number(data.default_voltage);
      if (isNaN(voltage) || voltage <= 0 || voltage > 9.99) {
        res.status(400).json({
          error:
            "Базова напруга (default_voltage) має бути числом у межах від 0.01 до 9.99 В",
        });
        return;
      }

      const newType = await this.memoryTypeRepo.create({
        ...data,
        type_name: typeName,
        default_voltage: voltage,
      });

      await this.clearCache();

      res.status(201).json(newType);
    } catch (error: any) {
      if (error.code === "23505") {
        res.status(409).json({ error: "Такий тип пам'яті вже існує" });
        return;
      }
      if (error.code === "22003" || error.code === "23514") {
        res.status(400).json({
          error:
            "Переповнення або некоректне значення: напруга повинна бути в межах від 0.01 до 9.99 В",
        });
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
        res.status(400).json({ error: "Невалідний ID типу пам'яті" });
        return;
      }

      if (data.type_name !== undefined) {
        const trimmedName =
          typeof data.type_name === "string" ? data.type_name.trim() : "";
        if (!trimmedName) {
          res
            .status(400)
            .json({ error: "Назва типу пам'яті не може бути порожньою" });
          return;
        }
        data.type_name = trimmedName;
      }

      if (data.default_voltage !== undefined && data.default_voltage !== "") {
        const voltage = Number(data.default_voltage);
        if (isNaN(voltage) || voltage <= 0 || voltage > 9.99) {
          res.status(400).json({
            error:
              "Базова напруга (default_voltage) має бути числом у межах від 0.01 до 9.99 В",
          });
          return;
        }
        data.default_voltage = voltage;
      }

      const existingType = await this.memoryTypeRepo.findById(id);

      if (!existingType) {
        res.status(404).json({ error: "Тип пам'яті не знайдено" });
        return;
      }

      const updatedType = await this.memoryTypeRepo.update(id, data);

      if (data.type_name && updatedType) {
        await this.elasticService.updateMemoryTypeInElastic(
          id,
          updatedType.type_name,
        );
      }

      await this.clearCache();

      res.status(200).json(updatedType);
    } catch (error: any) {
      if (error.code === "23505") {
        res.status(409).json({ error: "Такий тип пам'яті вже існує" });
        return;
      }
      if (error.code === "22003" || error.code === "23514") {
        res.status(400).json({
          error:
            "Переповнення або некоректне значення: напруга повинна бути в межах від 0.01 до 9.99 В",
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
        res.status(400).json({ error: "Невалідний ID типу пам'яті" });
        return;
      }

      const existingType = await this.memoryTypeRepo.findById(id);

      if (!existingType) {
        res.status(404).json({ error: "Тип пам'яті не знайдено" });
        return;
      }

      const success = await this.memoryTypeRepo.delete(id);

      if (success) {
        await this.elasticService.deleteByTypeId(id);
        await this.clearCache();
      }

      res.status(200).json({ success });
    } catch (error: any) {
      if (error.code === "23503") {
        res.status(409).json({
          error:
            "Неможливо видалити цей тип, оскільки до нього прив'язані моделі ОЗП у каталозі.",
        });
        return;
      }
      res.status(500).json({ error: error.message });
    }
  };
}